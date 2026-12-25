// The engines of text recognition: the helper of macOS (native/ocr-vision/), Windows PowerShell running Windows.Media.Ocr (windows-script.ts),
// and on Linux the Tesseract the person installed (never shipped by Lucium). One run for one image, started only when asked and killed past its
// time: nothing stays running. The image goes through the standard input, never as an argument nor through a file.

import { spawn, type ChildProcessByStdio, type SpawnOptionsWithStdioTuple, type StdioNull, type StdioPipe } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, win32 } from 'node:path'
import type { Readable, Writable } from 'node:stream'
import { isTrustedHelper } from '../helper-signature'
import type { Language } from '@shared/i18n'
import { OCR_LIMITS, OcrError, linesOfAnswer, type OcrEngine, type OcrLine, type OcrLineEngine } from './recognize'
import { WINDOWS_OCR_SCRIPT } from './windows-script'

export const OCR_HELPER_BUNDLE = 'LuciumOcr.app'
export const OCR_HELPER_EXECUTABLE = 'lucium-ocr'
/** The identifier its bundle is signed under (native/ocr-vision/Info.plist). */
export const OCR_HELPER_IDENTIFIER = 'app.lucium.browser.ocr'
/** The time to read one image; the helper of macOS starts within it. */
export const OCR_TIMEOUT_MS = 30_000
/** What Windows PowerShell gets on top, to start and load the classes of Windows: a first read from cold took 77 to 82 s on a GitHub runner, and once more than 90 s in all (19.6 s for the next one). */
export const OCR_WINDOWS_START_MS = 120_000
/** The line of the answer: the text in base64, after a word. */
const OUTPUT_LIMIT = Math.ceil(OCR_LIMITS.textBytes / 3) * 4 + 64

export type SpawnOcr = (file: string, args: readonly string[], options: SpawnOptionsWithStdioTuple<StdioPipe, StdioPipe, StdioNull> & { windowsHide: boolean }) => ChildProcessByStdio<Writable, Readable, null>

/** The one place an engine is started (listed in zero-cost-inventory.test.ts: a click in the menu of an image, or a local PDF). */
export const startEngine: SpawnOcr = (file, args, options) => spawn(file, [...args], options)

/** The few variables a program of the system may need, and nothing else (no DYLD_*, no NODE_*). */
function environment(names: readonly string[]): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const name of names) if (process.env[name] !== undefined) env[name] = process.env[name]
  return env
}

/** The lines in the line an engine answered when asked for their places (`<language> boxes`). */
export function linesOfOutput(output: string): OcrLine[] {
  const line = output.trim()
  const boxes = /^boxes ([A-Za-z0-9+/]*={0,2})$/.exec(line)
  if (!boxes) {
    textOfAnswer(line)
    // A text where lines were asked for: an engine that does not know the request.
    throw new OcrError('failed')
  }
  let raw: unknown
  try {
    raw = JSON.parse(Buffer.from(boxes[1]!, 'base64').toString('utf8'))
  } catch (error) {
    console.warn('[ocr] the lines of the text recognition could not be read:', error instanceof Error ? error.name : typeof error)
    throw new OcrError('failed')
  }
  return linesOfAnswer(raw)
}

/** The text in the line an engine answered; throws for an error it names and for anything that is not an answer. */
export function textOfAnswer(output: string): string {
  const line = output.trim()
  const text = /^text(?: ([A-Za-z0-9+/]*={0,2}))?$/.exec(line)
  if (text) return Buffer.from(text[1] ?? '', 'base64').toString('utf8')
  if (line === 'error no-language') throw new OcrError('no-language')
  throw new OcrError('failed')
}

export interface Program {
  file: string
  args: readonly string[]
  env: readonly string[]
}

/** One run of a program of this module: `input` on its standard input, what it wrote when it ends well; killed past its time or its bounds. */
export function runProgram(program: Program, input: string | Buffer, spawnEngine: SpawnOcr, timeoutMs: number, outputLimit: number, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new OcrError('failed'))
    let child: ReturnType<SpawnOcr>
    try {
      child = spawnEngine(program.file, program.args, { stdio: ['pipe', 'pipe', 'ignore'], env: environment(program.env), windowsHide: true })
    } catch (error) {
      console.warn('[ocr] the text recognition could not be started:', error instanceof Error ? error.name : typeof error)
      reject(new OcrError('unavailable'))
      return
    }
    const out: Buffer[] = []
    let size = 0
    let done = false
    const finish = (error: OcrError | null): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', aborted)
      if (error) return reject(error)
      resolve(Buffer.concat(out).toString('latin1'))
    }
    const stop = (error: OcrError): void => {
      child.kill('SIGKILL')
      finish(error)
    }
    const aborted = (): void => stop(new OcrError('failed'))
    signal?.addEventListener('abort', aborted)
    const timer = setTimeout(() => stop(new OcrError('timeout')), timeoutMs)
    timer.unref?.()
    child.stdout.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > outputLimit) stop(new OcrError('failed'))
      else out.push(chunk)
    })
    child.on('error', () => finish(new OcrError('unavailable')))
    child.on('close', (code) => finish(code === 0 ? null : new OcrError('failed')))
    // An engine that exits before reading its input breaks the pipe: that shows as its exit code above, not as a second error.
    child.stdin.on('error', () => undefined)
    child.stdin.end(input)
  })
}

function processEngine<Result>(program: Program, spawnEngine: SpawnOcr, timeoutMs: number, readAnswer: (output: string) => Result, mode = ''): (png: Buffer, language: Language) => Promise<Result> {
  return async (png, language) => readAnswer(await runProgram(program, `${language}${mode}\n${png.toString('base64')}\n`, spawnEngine, timeoutMs, OUTPUT_LIMIT))
}

/** Where the helper of macOS lies: beside the application's resources when built, in out-native/ from the sources. */
export function ocrHelperPath(where: { built: boolean; resourcesPath: string; appPath: string }): string {
  const bundle = where.built ? join(where.resourcesPath, '..', 'Helpers', OCR_HELPER_BUNDLE) : join(where.appPath, 'out-native', OCR_HELPER_BUNDLE)
  return join(bundle, 'Contents', 'MacOS', OCR_HELPER_EXECUTABLE)
}

/** macOS: the helper, started only when its signature is the expected one (helper-signature.ts). */
export function macOcrEngine(
  executable: string,
  spawnEngine: SpawnOcr = startEngine,
  trusted: () => boolean = () => isTrustedHelper({ executable, identifier: OCR_HELPER_IDENTIFIER, adHoc: 'identifier' }),
  timeoutMs = OCR_TIMEOUT_MS
): OcrEngine {
  return trustedOnly(trusted, processEngine(macProgram(executable), spawnEngine, timeoutMs, textOfAnswer))
}

const macProgram = (executable: string): Program => ({ file: executable, args: [], env: ['HOME', 'TMPDIR', 'USER', 'LOGNAME'] })

function trustedOnly<Result>(trusted: () => boolean, run: (png: Buffer, language: Language) => Promise<Result>): (png: Buffer, language: Language) => Promise<Result> {
  return async (png, language) => {
    if (!trusted()) throw new OcrError('untrusted')
    return run(png, language)
  }
}

/** macOS, line by line: the same helper and the same check of its signature. */
export function macOcrLineEngine(
  executable: string,
  spawnEngine: SpawnOcr = startEngine,
  trusted: () => boolean = () => isTrustedHelper({ executable, identifier: OCR_HELPER_IDENTIFIER, adHoc: 'identifier' }),
  timeoutMs = OCR_TIMEOUT_MS
): OcrLineEngine {
  return trustedOnly(trusted, processEngine(macProgram(executable), spawnEngine, timeoutMs, linesOfOutput, ' boxes'))
}

/** Windows: PowerShell by its own path in the system folder, never one found on a PATH, with the script as an encoded command. */
export function windowsOcrEngine(spawnEngine: SpawnOcr = startEngine, systemRoot = process.env['SystemRoot'] ?? 'C:\\Windows', timeoutMs = OCR_WINDOWS_START_MS + OCR_TIMEOUT_MS): OcrEngine {
  return processEngine(windowsProgram(systemRoot), spawnEngine, timeoutMs, textOfAnswer)
}

export function windowsOcrLineEngine(spawnEngine: SpawnOcr = startEngine, systemRoot = process.env['SystemRoot'] ?? 'C:\\Windows', timeoutMs = OCR_WINDOWS_START_MS + OCR_TIMEOUT_MS): OcrLineEngine {
  return processEngine(windowsProgram(systemRoot), spawnEngine, timeoutMs, linesOfOutput, ' boxes')
}

export function windowsProgram(systemRoot: string, script = WINDOWS_OCR_SCRIPT): Program {
  const file = win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')]
  return { file, args, env: ['SystemRoot', 'windir', 'SystemDrive', 'TEMP', 'TMP', 'USERPROFILE', 'LOCALAPPDATA'] }
}

/** Where a distribution or a local build puts Tesseract. Never one found on the PATH: anything could stand there under that name. */
export const TESSERACT_PATHS = ['/usr/bin/tesseract', '/usr/local/bin/tesseract'] as const
/** What `-l` asks for, by language of the interface, then the other two: the picture may well be written in a language the interface is not in. */
const TESSERACT_LANGUAGES: Readonly<Record<Language, string>> = { fr: 'fra', en: 'eng', es: 'spa' }
/** The table of words is several times the text itself. */
const TABLE_LIMIT = OCR_LIMITS.textBytes * 4

const tesseractProgram = (file: string, args: readonly string[]): Program => ({ file, args, env: ['HOME', 'TMPDIR', 'TESSDATA_PREFIX'] })

/** The Tesseract of the machine, undefined without one. A look at two paths, no process: the menu of an image asks it each time. */
export const tesseractPath = (exists: (path: string) => boolean = existsSync): string | undefined => TESSERACT_PATHS.find((path) => exists(path))

/** One reading of a picture by the Tesseract of the machine: the language sets it has are asked first, none is ever downloaded. */
async function tesseractRead(png: Buffer, language: Language, config: readonly string[], outputLimit: number, spawnEngine: SpawnOcr, exists: (path: string) => boolean, timeoutMs: number): Promise<string> {
  const file = tesseractPath(exists)
  if (!file) throw new OcrError('not-installed')
  // What it writes is UTF-8; runProgram hands back one character for one byte.
  const run = async (args: readonly string[], input: string | Buffer, limit: number): Promise<string> => Buffer.from(await runProgram(tesseractProgram(file, args), input, spawnEngine, timeoutMs, limit), 'latin1').toString('utf8')
  // The first line is a sentence about the folder; « osd » finds the writing direction, it reads no text.
  const sets = (await run(['--list-langs'], '', OCR_LIMITS.textBytes))
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.trim())
    .filter((name) => /^[A-Za-z0-9_/]+$/.test(name) && name !== 'osd' && name !== 'equ')
  const wanted = [...new Set([TESSERACT_LANGUAGES[language], 'eng', 'fra', 'spa'])].filter((name) => sets.includes(name))
  const chosen = wanted.length > 0 ? wanted : sets.slice(0, 1)
  if (chosen.length === 0) throw new OcrError('no-language-data')
  return run(['stdin', 'stdout', '-l', chosen.join('+'), ...config], png, outputLimit)
}

/** The lines of a `tsv` answer: a row of level 4 is the box of a line, the rows of level 5 are its words, level 1 is the picture. */
function linesOfTable(table: string): OcrLine[] {
  const rows = table.split(/\r?\n/).map((line) => line.split('\t'))
  const page = rows.find((row) => row[0] === '1')
  const [width, height] = [Number(page?.[8]), Number(page?.[9])]
  if (!(width > 0) || !(height > 0)) throw new OcrError('failed')
  const lines = new Map<string, { box: number[]; words: string[] }>()
  for (const row of rows) {
    const key = row.slice(1, 5).join('.')
    if (row[0] === '4') lines.set(key, { box: row.slice(6, 10).map(Number), words: [] })
    else if (row[0] === '5' && row[11]?.trim()) lines.get(key)?.words.push(row[11].trim())
  }
  return linesOfAnswer([...lines.values()].map(({ box: [x, y, w, h], words }) => [words.join(' '), x! / width, y! / height, w! / width, h! / height]))
}

/** Linux: the text of a picture by the Tesseract of the machine. */
export function linuxOcrEngine(spawnEngine: SpawnOcr = startEngine, exists: (path: string) => boolean = existsSync, timeoutMs = OCR_TIMEOUT_MS): OcrEngine {
  return (png, language) => tesseractRead(png, language, [], OCR_LIMITS.textBytes, spawnEngine, exists, timeoutMs)
}

export function linuxOcrLineEngine(spawnEngine: SpawnOcr = startEngine, exists: (path: string) => boolean = existsSync, timeoutMs = OCR_TIMEOUT_MS): OcrLineEngine {
  return async (png, language) => linesOfTable(await tesseractRead(png, language, ['tsv'], TABLE_LIMIT, spawnEngine, exists, timeoutMs))
}
