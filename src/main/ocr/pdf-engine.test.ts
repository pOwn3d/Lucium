import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { PDF_OCR_LIMITS } from '@shared/pdf-ocr'
import { OCR_TIMEOUT_MS, type SpawnOcr } from './engines'
import { linuxPdfEngine, macPdfEngine, PDF_PAGE_TIMEOUT_MS, parsePdfCheck, parsePdfCopy, parsePdfPage, popplerProgram, windowsPdfEngine } from './pdf-engine'

const b64 = (text: string): string => Buffer.from(text, 'utf8').toString('base64')
const native = (name: string): string => readFileSync(new URL(`../../../native/ocr-vision/${name}`, import.meta.url), 'utf8')

/** The helper played by a Node program, so that the pipes are real ones. */
const playing = (program: string): SpawnOcr => (_file, _args, options) => spawn(process.execPath, ['-e', program], { stdio: options.stdio })
const ECHO = "let i='';process.stdin.on('data',d=>i+=d).on('end',()=>{const [r,p]=i.split('\\n');console.log('page 80 fr '+Buffer.from(r+':'+Buffer.from(p,'base64').length).toString('base64'))})"

describe('the requests about a PDF', () => {
  it('sends the request and the document on the standard input', async () => {
    await expect(macPdfEngine('/x', playing(ECHO), () => true).page(Buffer.from('%PDF-1'), 2, 'es')).resolves.toEqual({ confidence: 80, language: 'fr', text: 'pdf-page 2 es:6' })
  })

  it('never starts a helper that is not the expected one, nor one for a document over the bound', async () => {
    let started = 0
    const counting: SpawnOcr = (...args) => (started++, playing(ECHO)(...args))
    await expect(macPdfEngine('/x', counting, () => false).check(Buffer.from('%PDF-1'))).rejects.toMatchObject({ kind: 'untrusted' })
    await expect(macPdfEngine('/x', counting, () => true).check(Buffer.alloc(PDF_OCR_LIMITS.bytes + 1))).rejects.toMatchObject({ kind: 'too-large' })
    expect(started).toBe(0)
  })

  it('kills the helper when the reading is stopped', async () => {
    const stop = new AbortController()
    const run = macPdfEngine('/x', playing('setTimeout(()=>{},20000)'), () => true).page(Buffer.from('%PDF-1'), 0, 'fr', stop.signal)
    stop.abort()
    await expect(run).rejects.toMatchObject({ kind: 'failed' })
  }, 5000)

  it('gives a page longer than an image: the first reading loads the models of the system', async () => {
    vi.useFakeTimers()
    try {
      let failed = false
      const run = macPdfEngine('/x', playing('setTimeout(()=>{},20000)'), () => true).page(Buffer.from('%PDF-1'), 0, 'fr')
      const ended = expect(run).rejects.toMatchObject({ kind: 'timeout' })
      void run.catch(() => (failed = true))
      await vi.advanceTimersByTimeAsync(OCR_TIMEOUT_MS + 1)
      expect(failed).toBe(false)
      await vi.advanceTimersByTimeAsync(PDF_PAGE_TIMEOUT_MS)
      await ended
    } finally {
      vi.useRealTimers()
    }
  })

  it('reads the three answers, and nothing else', () => {
    expect(parsePdfCheck('pdf 4 0\n')).toEqual({ pages: 4, hasText: false })
    expect(parsePdfPage(`page 100 - ${b64('Été')}\n`)).toEqual({ confidence: 100, language: '', text: 'Été' })
    expect(parsePdfPage('page 100 -\n').text).toBe('')
    expect(parsePdfCopy(`copy ${b64('%PDF-1.7')}`).toString()).toBe('%PDF-1.7')
    for (const bad of [() => parsePdfCheck('error caller'), () => parsePdfCheck('pdf 0 0'), () => parsePdfPage('text aGk='), () => parsePdfCopy(`copy ${b64('<html>')}`)]) {
      expect(bad).toThrow(expect.objectContaining({ kind: 'failed' }))
    }
  })

  it('tells why a document cannot be read, and leaves the bound on pages to its reader', () => {
    for (const reason of ['locked', 'invalid', 'too-large']) expect(() => parsePdfCheck(`error ${reason}\n`)).toThrow(expect.objectContaining({ reason }))
    expect(parsePdfCheck(`pdf ${PDF_OCR_LIMITS.pages + 1} 1`)).toEqual({ pages: PDF_OCR_LIMITS.pages + 1, hasText: true })
    expect(native('main.swift')).toContain('pageLimit: words == ["pdf-check"] ? Int.max : pdfPageLimit')
  })

  it('keeps the bounds of the helper equal to these', () => {
    const swift = native('pdf.swift')
    expect(swift).toContain(`let pdfByteLimit = ${PDF_OCR_LIMITS.bytes / 1024 / 1024} * 1024 * 1024`)
    expect(swift).toContain(`let pdfPageLimit = ${PDF_OCR_LIMITS.pages}`)
    expect(native('build.sh')).toContain('"$here/pdf.swift"')
  })
})

const SCANNED = Buffer.from('%PDF-1.7 /Subtype /Image')
const WITH_TEXT = Buffer.from('%PDF-1.7 /Type /Font')

/** A program that answers what `script` writes, and notes what was asked to be started. */
function noting(script: (file: string) => string) {
  const started: Array<{ file: string; args: readonly string[] }> = []
  const spawnEngine: SpawnOcr = (file, args, options) => {
    started.push({ file, args })
    return playing(script(file))(file, args, options)
  }
  return { started, spawnEngine }
}
const says = (line: string): string => `process.stdin.resume().on('end',()=>console.log(${JSON.stringify(line)}))`
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 0xff, 0x80])])
const poppler = noting.bind(null, (file: string) =>
  file.endsWith('pdfinfo') ? says('Title: x\nPages:          3\nEncrypted:      no') : `process.stdin.resume().on('end',()=>process.stdout.write(Buffer.from('${PNG.toString('base64')}','base64')))`
)
const found = (name: string): string => `/usr/bin/${name}`

describe('the scanned PDFs under Windows', () => {
  it('runs PowerShell by its own path in the system folder, with the document on the standard input', async () => {
    const { started, spawnEngine } = noting(() => says(`page 100 - ${b64('Bonjour')}`))
    await expect(windowsPdfEngine(spawnEngine, 'D:\\Win').page(SCANNED, 1, 'fr')).resolves.toEqual({ confidence: 100, language: '', text: 'Bonjour' })
    expect(started[0]!.file).toBe('D:\\Win\\System32\\WindowsPowerShell\\v1.0\\powershell.exe')
    const script = Buffer.from(started[0]!.args.at(-1)!, 'base64').toString('utf16le')
    expect(script).toContain('Windows.Data.Pdf.PdfDocument')
    expect(script).toContain('Windows.Media.Ocr.OcrEngine')
  })

  it('starts nothing for a document that has its text', async () => {
    const { started, spawnEngine } = noting(() => says('pdf 2 0'))
    await expect(windowsPdfEngine(spawnEngine).check(WITH_TEXT)).resolves.toMatchObject({ hasText: true })
    expect(started).toEqual([])
    await expect(windowsPdfEngine(spawnEngine).check(SCANNED)).resolves.toEqual({ pages: 2, hasText: false })
  })

  it('tells a locked document, a missing language and a missing PowerShell apart', async () => {
    await expect(windowsPdfEngine(noting(() => says('error locked')).spawnEngine).check(SCANNED)).rejects.toMatchObject({ reason: 'locked' })
    await expect(windowsPdfEngine(noting(() => says('error no-language')).spawnEngine).page(SCANNED, 0, 'fr')).rejects.toMatchObject({ kind: 'no-language' })
    const absent: SpawnOcr = () => {
      throw new Error('ENOENT')
    }
    await expect(windowsPdfEngine(absent).check(SCANNED)).rejects.toMatchObject({ reason: 'no-windows-ocr' })
  })

  it('offers no copy with text', () => {
    expect(windowsPdfEngine().copy).toBeUndefined()
    expect(linuxPdfEngine(null).copy).toBeUndefined()
  })
})

describe('the scanned PDFs under Linux', () => {
  it('counts the pages with pdfinfo, draws one with pdftoppm and gives it to the text engine', async () => {
    const { started, spawnEngine } = poppler()
    const read = vi.fn(async () => ' Bonjour ')
    const engine = linuxPdfEngine(read, found, spawnEngine)
    await expect(engine.check(SCANNED)).resolves.toEqual({ pages: 3, hasText: false })
    await expect(engine.page(SCANNED, 2, 'fr')).resolves.toEqual({ confidence: 100, language: '', text: 'Bonjour' })
    expect(started.map((one) => one.file)).toEqual(['/usr/bin/pdfinfo', '/usr/bin/pdftoppm'])
    expect(started[1]!.args).toEqual(['-f', '3', '-l', '3', '-singlefile', '-scale-to', '3000', '-png', '-'])
    expect(read).toHaveBeenCalledWith(PNG, 'fr')
  })

  it('says so when Tesseract or Poppler is missing, without starting anything', async () => {
    const { started, spawnEngine } = poppler()
    const read = vi.fn(async () => 'x')
    for (const engine of [linuxPdfEngine(null, found, spawnEngine), linuxPdfEngine(read, () => null, spawnEngine)]) {
      await expect(engine.check(SCANNED)).rejects.toMatchObject({ reason: 'no-engine' })
      await expect(engine.check(WITH_TEXT)).resolves.toMatchObject({ hasText: true })
    }
    expect(started).toEqual([])
  })

  it('takes Poppler from the folders of the system only, never from the PATH', () => {
    const present = (path: string): boolean => path === '/usr/local/bin/pdfinfo' || path === '/home/x/bin/pdftoppm'
    expect(popplerProgram('pdfinfo', present)).toBe('/usr/local/bin/pdfinfo')
    expect(popplerProgram('pdftoppm', present)).toBeNull()
    expect(popplerProgram('no-such-program-lucium')).toBeNull()
  })
})

describe('a PDF the person asked about, which the automatic look would leave alone', () => {
  const UNJUDGED = Buffer.from('%PDF-1.7 /Type /ObjStm >>\nstream\nnot flate\nendstream')
  const LOCKED_WITH_TEXT = Buffer.from('%PDF-1.7 /Type /Font /Encrypt 5 0 R')

  it('is recognized when whether it has text cannot be judged', async () => {
    const windows = windowsPdfEngine(noting(() => says('pdf 2 0')).spawnEngine)
    await expect(windows.check(UNJUDGED)).resolves.toMatchObject({ hasText: true })
    await expect(windows.check(UNJUDGED, undefined, true)).resolves.toEqual({ pages: 2, hasText: false })
    const linux = linuxPdfEngine(async () => 'x', found, poppler().spawnEngine)
    await expect(linux.check(UNJUDGED, undefined, true)).resolves.toEqual({ pages: 3, hasText: false })
  })

  it('says that the recognition is missing, not that there is text, when it cannot be judged', async () => {
    await expect(linuxPdfEngine(null, found).check(UNJUDGED, undefined, true)).rejects.toMatchObject({ reason: 'no-engine' })
    await expect(linuxPdfEngine(null, found).check(LOCKED_WITH_TEXT, undefined, true)).rejects.toMatchObject({ reason: 'no-engine' })
    await expect(linuxPdfEngine(null, found).check(WITH_TEXT, undefined, true)).resolves.toMatchObject({ hasText: true })
  })

  it('says that it is locked, even with its fonts in the clear', async () => {
    const windows = noting(() => says('error locked'))
    await expect(windowsPdfEngine(windows.spawnEngine).check(LOCKED_WITH_TEXT, undefined, true)).rejects.toMatchObject({ reason: 'locked' })
    const refusing = noting(() => 'process.stdin.resume().on("end",()=>process.exit(1))')
    await expect(linuxPdfEngine(async () => 'x', found, refusing.spawnEngine).check(LOCKED_WITH_TEXT, undefined, true)).rejects.toMatchObject({ reason: 'locked' })
  })

  it('keeps saying that it has its text once it was opened', async () => {
    const windows = noting(() => says('pdf 2 0'))
    await expect(windowsPdfEngine(windows.spawnEngine).check(WITH_TEXT, undefined, true)).resolves.toMatchObject({ hasText: true })
    expect(windows.started).toHaveLength(1)
  })
})
