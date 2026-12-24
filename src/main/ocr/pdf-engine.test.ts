import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { PDF_OCR_LIMITS } from '@shared/pdf-ocr'
import { OCR_TIMEOUT_MS, type SpawnOcr } from './engines'
import { macPdfEngine, PDF_PAGE_TIMEOUT_MS, parsePdfCheck, parsePdfCopy, parsePdfPage } from './pdf-engine'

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
