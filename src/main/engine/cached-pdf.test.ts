import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import { SHOWS_PDF_SCRIPT, cachedPdfOfAnswer, cachedPdfScript } from './cached-pdf'

class Reader {
  result = ''
  onload: () => void = () => undefined
  onerror: () => void = () => undefined
  readAsDataURL(file: { text: string }): void {
    this.result = `data:application/pdf;base64,${Buffer.from(file.text).toString('base64')}`
    this.onload()
  }
}

async function run(contentType: string, answer: () => unknown, max = 100) {
  const fetch = vi.fn(async () => answer())
  const read: unknown = await runInNewContext(cachedPdfScript(max), { document: { contentType }, location: { href: 'https://example.com/a.pdf' }, fetch, FileReader: Reader })
  return { read, fetch }
}
const kept = (text: string) => () => ({ ok: true, blob: async () => ({ size: text.length, text }) })

describe('the bytes of the PDF a tab shows, taken from the cache of the browser', () => {
  it('asks the cache only, so that no request can leave', async () => {
    const { read, fetch } = await run('application/pdf', kept('%PDF-1'))
    expect(fetch).toHaveBeenCalledWith('https://example.com/a.pdf', { cache: 'only-if-cached', mode: 'same-origin' })
    expect(cachedPdfOfAnswer(read)).toEqual({ kind: 'bytes', bytes: Buffer.from('%PDF-1') })
  })

  it('is told apart from a page without reading a byte', () => {
    const fetch = vi.fn()
    const shows = (contentType: string): unknown => runInNewContext(SHOWS_PDF_SCRIPT, { document: { contentType }, fetch })
    expect([shows('application/pdf'), shows('text/html')]).toEqual([true, false])
    expect(fetch).not.toHaveBeenCalled()
  })

  it('asks nothing of a page that is not a PDF', async () => {
    const { read, fetch } = await run('text/html', kept('%PDF-1'))
    expect(fetch).not.toHaveBeenCalled()
    expect(cachedPdfOfAnswer(read)).toBeNull()
  })

  it('says when the document was not kept, or is too large', async () => {
    const missing = await run('application/pdf', () => {
      throw new TypeError('Failed to fetch')
    })
    const failed = await run('application/pdf', () => ({ ok: false }))
    const large = await run('application/pdf', kept('%PDF-1'), 3)
    expect([missing, failed, large].map((one) => cachedPdfOfAnswer(one.read))).toEqual([{ kind: 'not-kept' }, { kind: 'not-kept' }, { kind: 'too-large' }])
  })

  it('takes nothing else for an answer', () => {
    for (const odd of [undefined, 5, {}, 'pdf <script>', 'other']) expect(cachedPdfOfAnswer(odd)).toBeNull()
  })
})
