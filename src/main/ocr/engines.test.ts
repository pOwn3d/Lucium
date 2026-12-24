import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { linesOfOutput, macOcrEngine, macOcrLineEngine, ocrHelperPath, OCR_HELPER_BUNDLE, OCR_HELPER_EXECUTABLE, OCR_HELPER_IDENTIFIER, OCR_TIMEOUT_MS, OCR_WINDOWS_START_MS, textOfAnswer, windowsOcrEngine, type SpawnOcr } from './engines'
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

  it.runIf(process.platform === 'win32')('reads black letters on a transparent ground', async () => {
    const clear = readFileSync(new URL('../../../tests/fixtures/ocr/transparent.png', import.meta.url))
    expect(await windowsOcrEngine()(clear, 'en')).toContain('2048')
  }, 120_000)

  // The real engine of Windows: runs only there (the "Unit tests (Windows)" job of windows.yml).
  it.runIf(process.platform === 'win32')('reads the French fixture with Windows.Media.Ocr', async () => {
    const text = await windowsOcrEngine()(png, 'fr')
    expect(text).toContain('42')
    expect(text.toLowerCase()).toContain('gar')
  }, 120_000)
})
