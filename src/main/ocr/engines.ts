// The two engines of text recognition: the helper of macOS (native/ocr-vision/) and Windows PowerShell running Windows.Media.Ocr
// (windows-script.ts). One run for one image, started only when asked and killed past its time: nothing stays running. The image goes through the
// standard input, never as an argument nor through a file.

import { spawn, type ChildProcessByStdio, type SpawnOptionsWithStdioTuple, type StdioNull, type StdioPipe } from 'node:child_process'
import { join, win32 } from 'node:path'
import type { Readable, Writable } from 'node:stream'
import { isTrustedHelper } from '../helper-signature'
import { OCR_LIMITS, OcrError, type OcrEngine } from './recognize'
import { WINDOWS_OCR_SCRIPT } from './windows-script'

export const OCR_HELPER_BUNDLE = 'LuciumOcr.app'
export const OCR_HELPER_EXECUTABLE = 'lucium-ocr'
/** The identifier its bundle is signed under (native/ocr-vision/Info.plist). */
export const OCR_HELPER_IDENTIFIER = 'app.lucium.browser.ocr'
/** The time to read one image; the helper of macOS starts within it. */
export const OCR_TIMEOUT_MS = 30_000
/** What Windows PowerShell gets on top, to start and load the classes of Windows: more than 30 s on a cold GitHub runner, 19.6 s the next time. */
export const OCR_WINDOWS_START_MS = 60_000
/** The line of the answer: the text in base64, after a word. */
const OUTPUT_LIMIT = Math.ceil(OCR_LIMITS.textBytes / 3) * 4 + 64

export type SpawnOcr = (file: string, args: readonly string[], options: SpawnOptionsWithStdioTuple<StdioPipe, StdioPipe, StdioNull> & { windowsHide: boolean }) => ChildProcessByStdio<Writable, Readable, null>

/** The one place an engine is started (listed in zero-cost-inventory.test.ts: only on a click in the menu of an image). */
const startEngine: SpawnOcr = (file, args, options) => spawn(file, [...args], options)

/** The few variables a program of the system may need, and nothing else (no DYLD_*, no NODE_*). */
function environment(names: readonly string[]): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {}
  for (const name of names) if (process.env[name] !== undefined) env[name] = process.env[name]
  return env
}

/** The text in the line an engine answered; throws for an error it names and for anything that is not an answer. */
export function textOfAnswer(output: string): string {
  const line = output.trim()
  const text = /^text(?: ([A-Za-z0-9+/]*={0,2}))?$/.exec(line)
  if (text) return Buffer.from(text[1] ?? '', 'base64').toString('utf8')
  if (line === 'error no-language') throw new OcrError('no-language')
  throw new OcrError('failed')
}

interface Program {
  file: string
  args: readonly string[]
  env: readonly string[]
}

function processEngine(program: Program, spawnEngine: SpawnOcr, timeoutMs: number): OcrEngine {
  return (png, language) =>
    new Promise((resolve, reject) => {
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
        if (error) return reject(error)
        try {
          resolve(textOfAnswer(Buffer.concat(out).toString('latin1')))
        } catch (problem) {
          reject(problem as OcrError)
        }
      }
      const stop = (error: OcrError): void => {
        child.kill('SIGKILL')
        finish(error)
      }
      const timer = setTimeout(() => stop(new OcrError('timeout')), timeoutMs)
      timer.unref?.()
      child.stdout.on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size > OUTPUT_LIMIT) stop(new OcrError('failed'))
        else out.push(chunk)
      })
      child.on('error', () => finish(new OcrError('unavailable')))
      child.on('close', (code) => finish(code === 0 ? null : new OcrError('failed')))
      // An engine that exits before reading its input breaks the pipe: that shows as its exit code above, not as a second error.
      child.stdin.on('error', () => undefined)
      child.stdin.end(`${language}\n${png.toString('base64')}\n`)
    })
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
  const run = processEngine({ file: executable, args: [], env: ['HOME', 'TMPDIR', 'USER', 'LOGNAME'] }, spawnEngine, timeoutMs)
  return async (png, language) => {
    if (!trusted()) throw new OcrError('untrusted')
    return run(png, language)
  }
}

/** Windows: PowerShell by its own path in the system folder, never one found on a PATH, with the script as an encoded command. */
export function windowsOcrEngine(spawnEngine: SpawnOcr = startEngine, systemRoot = process.env['SystemRoot'] ?? 'C:\\Windows', timeoutMs = OCR_WINDOWS_START_MS + OCR_TIMEOUT_MS): OcrEngine {
  const file = win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(WINDOWS_OCR_SCRIPT, 'utf16le').toString('base64')]
  return processEngine({ file, args, env: ['SystemRoot', 'windir', 'SystemDrive', 'TEMP', 'TMP', 'USERPROFILE', 'LOCALAPPDATA'] }, spawnEngine, timeoutMs)
}
