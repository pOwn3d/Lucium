import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { linesOfOutput, linuxOcrEngine, linuxOcrLineEngine, macOcrEngine, macOcrLineEngine, ocrHelperPath, OCR_HELPER_BUNDLE, OCR_HELPER_EXECUTABLE, OCR_HELPER_IDENTIFIER, OCR_TIMEOUT_MS, OCR_WINDOWS_START_MS, textOfAnswer, windowsOcrEngine, type SpawnOcr } from './engines'
import { OCR_LIMITS } from './recognize'
import { WINDOWS_OCR_SCRIPT } from './windows-script'

const png = readFileSync(new URL('../../../tests/fixtures/ocr/fr.png', import.meta.url))
const b64 = (text: string): string => Buffer.from(text, 'utf8').toString('base64')

/** An engine played by a Node program, so that the pipes are real ones. */
function playing(program: string): { spawnEngine: SpawnOcr; calls: Array<{ file: string; args: readonly string[]; env: unknown; windowsHide: boolean }> } {
  const calls: Array<{ file: string; args: readonly string[]; env: unknown; windowsHide: boolean }> = []
  return {
    calls,
    spawnEngine: (file, args, options) => {
      calls.push({ file, args, env: options.env, windowsHide: options.windowsHide })
      return spawn(process.execPath, ['-e', program], { stdio: options.stdio })
    }
  }
}
/** Answers one line of boxes when the first line asks for them, the text otherwise. */
const BOXES = "let i='';process.stdin.on('data',d=>i+=d).on('end',()=>{const l=i.split('\\n')[0];console.log(l.endsWith(' boxes')?'boxes '+Buffer.from(JSON.stringify([[l,0.1,0.2,0.3,0.4]])).toString('base64'):'text ')})"
const ECHO = "let i='';process.stdin.on('data',d=>i+=d).on('end',()=>{const [l,p]=i.split('\\n');console.log('text '+Buffer.from(l+':'+Buffer.from(p,'base64').length).toString('base64'))})"

describe('the engines of text recognition', () => {
  it('ask for the places of the lines on the first line, and read them back checked and kept inside the picture', async () => {
    const { spawnEngine } = playing(BOXES)
    await expect(macOcrLineEngine('/x/lucium-ocr', spawnEngine, () => true)(png, 'es')).resolves.toEqual([{ text: 'es boxes', x: 0.1, y: 0.2, width: 0.3, height: 0.4 }])
    await expect(macOcrLineEngine('/x/lucium-ocr', spawnEngine, () => false)(png, 'es')).rejects.toMatchObject({ kind: 'untrusted' })
    const answer = (value: unknown): string => `boxes ${Buffer.from(JSON.stringify(value)).toString('base64')}`
    expect(linesOfOutput(answer([['a', -1, 0.5, 3, 2], ['  ', 0, 0, 1, 1]]))).toEqual([{ text: 'a', x: 0, y: 0.5, width: 1, height: 0.5 }])
    for (const bad of [answer({}), answer([['a', 0, 0, 1]]), answer([[1, 0, 0, 1, 1]]), answer([['a', null, 0, 1, 1]]), 'boxes eA==', `text ${b64('x')}`, 'nonsense']) expect(() => linesOfOutput(bad), bad).toThrow()
    expect(() => linesOfOutput('error no-language')).toThrowError(expect.objectContaining({ kind: 'no-language' }))
  })

  it('give the language and the image on the standard input, never as an argument, and read the text back', async () => {
    const { spawnEngine, calls } = playing(ECHO)
    await expect(macOcrEngine('/x/lucium-ocr', spawnEngine, () => true)(png, 'es')).resolves.toBe(`es:${png.length}`)
    expect(calls[0]).toMatchObject({ file: '/x/lucium-ocr', args: [] })
  })

  it('never start a macOS helper whose signature is not the expected one', async () => {
    const { spawnEngine, calls } = playing(ECHO)
    await expect(macOcrEngine('/x/lucium-ocr', spawnEngine, () => false)(png, 'fr')).rejects.toMatchObject({ kind: 'untrusted' })
    expect(calls).toEqual([])
  })

  it('run Windows PowerShell from the system folder, hidden, with the script alone as argument', async () => {
    const { spawnEngine, calls } = playing(ECHO)
    await expect(windowsOcrEngine(spawnEngine, 'D:\\Win')(png, 'en')).resolves.toBe(`en:${png.length}`)
    const call = calls[0]!
    expect(call.file).toBe('D:\\Win\\System32\\WindowsPowerShell\\v1.0\\powershell.exe')
    expect(call.windowsHide).toBe(true)
    expect(call.args.slice(0, -1)).toEqual(['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand'])
    expect(Buffer.from(call.args.at(-1)!, 'base64').toString('utf16le')).toBe(WINDOWS_OCR_SCRIPT)
  })

  it('reads accents and an image without text, and nothing else as an answer', () => {
    expect(textOfAnswer(`text ${b64('Été œuf ¿Dónde?')}\r\n`)).toBe('Été œuf ¿Dónde?')
    expect(textOfAnswer('text \n')).toBe('')
    expect(() => textOfAnswer('error no-language')).toThrow(expect.objectContaining({ kind: 'no-language' }))
    for (const output of ['', 'error failed', 'a warning\ntext aGk=', 'text !!']) expect(() => textOfAnswer(output)).toThrow(expect.objectContaining({ kind: 'failed' }))
  })

  it('stop an engine that takes too long or says too much, and report one that cannot run or that dies', async () => {
    const engine = (program: string, timeoutMs?: number) => macOcrEngine('/x', playing(program).spawnEngine, () => true, timeoutMs)(png, 'fr')
    await expect(engine('setTimeout(()=>{},20000)', 200)).rejects.toMatchObject({ kind: 'timeout' })
    await expect(engine(`process.stdout.write('a'.repeat(${OCR_LIMITS.textBytes * 2}));setTimeout(()=>{},20000)`)).rejects.toMatchObject({ kind: 'failed' })
    await expect(engine("console.log('text aGk=');process.exit(3)")).rejects.toMatchObject({ kind: 'failed' })
    await expect(macOcrEngine('/nowhere/lucium-ocr', (file, args, options) => spawn(file, [...args], options), () => true)(png, 'fr')).rejects.toMatchObject({ kind: 'unavailable' })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await expect(windowsOcrEngine(() => { throw new Error('no') })(png, 'fr')).rejects.toMatchObject({ kind: 'unavailable' })
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('gives Windows PowerShell the time of a cold start on top of the time to read, then stops it', async () => {
    vi.useFakeTimers()
    try {
      const run = windowsOcrEngine(playing('setTimeout(()=>{},20000)').spawnEngine)(png, 'fr')
      const stopped = vi.fn()
      run.catch(stopped)
      await vi.advanceTimersByTimeAsync(OCR_TIMEOUT_MS + 1)
      expect(stopped).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(OCR_WINDOWS_START_MS)
      await expect(run).rejects.toMatchObject({ kind: 'timeout' })
    } finally {
      vi.useRealTimers()
    }
  })

  // A child that answers when the fake clock says so: a real process could not be held to 100 s of it.
  it('reads the answer of a Windows PowerShell that needed 100 s from a cold start', async () => {
    vi.useFakeTimers()
    try {
      const late: SpawnOcr = () => {
        const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), kill: () => true })
        setTimeout(() => {
          child.stdout.emit('data', Buffer.from(`text ${b64('lu')}\n`))
          child.emit('close', 0)
        }, 100_000)
        return child as unknown as ReturnType<SpawnOcr>
      }
      const read = expect(windowsOcrEngine(late)(png, 'fr')).resolves.toBe('lu')
      await vi.advanceTimersByTimeAsync(100_000)
      await read
    } finally {
      vi.useRealTimers()
    }
  })

  it('keep the names the native helper and the packaging use', () => {
    const native = (name: string): string => readFileSync(new URL(`../../../native/ocr-vision/${name}`, import.meta.url), 'utf8')
    expect(native('Info.plist')).toContain(`<string>${OCR_HELPER_IDENTIFIER}</string>`)
    expect(native('Info.plist')).toContain(`<string>${OCR_HELPER_EXECUTABLE}</string>`)
    expect(native('build.sh')).toContain(`app="$out/${OCR_HELPER_BUNDLE}"`)
    expect(native('main.swift')).toContain('verifiedCaller(adHoc: .carrierApplication)')
    expect(ocrHelperPath({ built: true, resourcesPath: '/A.app/Contents/Resources', appPath: '' }).replaceAll('\\', '/')).toBe('/A.app/Contents/Helpers/LuciumOcr.app/Contents/MacOS/lucium-ocr')
    expect(ocrHelperPath({ built: false, resourcesPath: '', appPath: '/src' }).replaceAll('\\', '/')).toBe('/src/out-native/LuciumOcr.app/Contents/MacOS/lucium-ocr')
  })

  it('lays the image over white before Windows reads it', () => {
    const white = WINDOWS_OCR_SCRIPT.indexOf('$graphics.Clear([System.Drawing.Color]::White)')
    expect(white).toBeGreaterThan(0)
    expect(WINDOWS_OCR_SCRIPT.indexOf('$graphics.DrawImage($source')).toBeGreaterThan(white)
    expect(WINDOWS_OCR_SCRIPT).toContain('AsRandomAccessStream($flat)')
  })

  // These two read with the real engine, and guard what it reads, not how fast: the cold start of the first one took 77 to 82 s on the runner of
  // windows.yml, and once passed the 90 s the product gave then (25 December 2026). The limit of the product is held by the test with fake timers above.
  const REAL_ENGINE_MS = 180_000

  it.runIf(process.platform === 'win32')('reads black letters on a transparent ground', async () => {
    const clear = readFileSync(new URL('../../../tests/fixtures/ocr/transparent.png', import.meta.url))
    expect(await windowsOcrEngine(undefined, undefined, REAL_ENGINE_MS)(clear, 'en')).toContain('2048')
  }, REAL_ENGINE_MS + 30_000)

  // The real engine of Windows: runs only there (the "Unit tests (Windows)" job of windows.yml).
  it.runIf(process.platform === 'win32')('reads the French fixture with Windows.Media.Ocr', async () => {
    const text = await windowsOcrEngine(undefined, undefined, REAL_ENGINE_MS)(png, 'fr')
    expect(text).toContain('42')
    expect(text.toLowerCase()).toContain('gar')
  }, REAL_ENGINE_MS + 30_000)
})

/** `tesseract` played by Node: the languages it lists, and what it answers for an image (its own arguments and the bytes it was given). */
function tesseract(languages: string, answer = "process.stdout.write('Été ' + args.join(' ') + ' ' + input.length + '\\n')") {
  const calls: Array<{ file: string; args: readonly string[] }> = []
  const spawnEngine: SpawnOcr = (file, args, options) => {
    calls.push({ file, args })
    const program = args[0] === '--list-langs' ? `process.stdout.write(${JSON.stringify(`List of available languages in "/x/" (9):\n${languages}\n`)})` : `const args=process.argv.slice(1);const chunks=[];process.stdin.on('data',d=>chunks.push(d)).on('end',()=>{const input=Buffer.concat(chunks);${answer}})`
    return spawn(process.execPath, ['-e', program, '--', ...args], { stdio: options.stdio })
  }
  return { calls, spawnEngine }
}
const installed = (): boolean => true

describe('text recognition on Linux, by the Tesseract of the machine', () => {
  it('says it is not installed when it is in neither fixed place, and never looks on the PATH', async () => {
    const asked: string[] = []
    const { spawnEngine, calls } = tesseract('eng')
    const engine = linuxOcrEngine(spawnEngine, (path) => (asked.push(path), false))
    await expect(engine(png, 'fr')).rejects.toMatchObject({ kind: 'not-installed' })
    expect(asked).toEqual(['/usr/bin/tesseract', '/usr/local/bin/tesseract'])
    expect(calls).toEqual([])
  })

  it('gives the image on the standard input, in the language of the interface then English, and reads UTF-8', async () => {
    const { spawnEngine, calls } = tesseract('eng\nfra\nosd\nspa')
    const engine = linuxOcrEngine(spawnEngine, (path) => path === '/usr/local/bin/tesseract')
    await expect(engine(png, 'es')).resolves.toBe(`Été stdin stdout -l spa+eng+fra ${png.length}\n`)
    expect(calls.map((call) => call.file)).toEqual(['/usr/local/bin/tesseract', '/usr/local/bin/tesseract'])
  })

  it('takes the language set there is, and says when there is none', async () => {
    await expect(linuxOcrEngine(tesseract('deu\nosd').spawnEngine, installed)(png, 'fr')).resolves.toContain('-l deu ')
    await expect(linuxOcrEngine(tesseract('osd').spawnEngine, installed)(png, 'fr')).rejects.toMatchObject({ kind: 'no-language-data' })
  })

  it('reads the lines and their places from the table of Tesseract', async () => {
    const rows = ['level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext', '1\t1\t0\t0\t0\t0\t0\t0\t200\t100\t-1\t', '4\t1\t1\t1\t1\t0\t20\t10\t100\t30\t-1\t', '5\t1\t1\t1\t1\t1\t20\t10\t40\t30\t91\tÉté', '5\t1\t1\t1\t1\t2\t70\t10\t50\t30\t90\tchaud', '4\t1\t1\t1\t2\t0\t20\t50\t40\t20\t-1\t', '5\t1\t1\t1\t2\t1\t20\t50\t40\t20\t90\t ']
    const { spawnEngine } = tesseract('fra', `process.stdout.write(${JSON.stringify(rows.join('\n'))})`)
    await expect(linuxOcrLineEngine(spawnEngine, installed)(png, 'fr')).resolves.toEqual([{ text: 'Été chaud', x: 0.1, y: 0.1, width: 0.5, height: 0.3 }])
  })

  it('reports a Tesseract that fails or takes too long', async () => {
    await expect(linuxOcrEngine(tesseract('fra', 'process.exit(1)').spawnEngine, installed)(png, 'fr')).rejects.toMatchObject({ kind: 'failed' })
    await expect(linuxOcrEngine(tesseract('fra', 'setTimeout(()=>{},20000)').spawnEngine, installed, 1500)(png, 'fr')).rejects.toMatchObject({ kind: 'timeout' })
  })
})
