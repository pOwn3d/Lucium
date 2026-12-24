import { mkdtemp, rm, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PDF_OCR_LIMITS, type PdfOcrState } from '@shared/pdf-ocr'
import { OcrError } from './recognize'
import type { PdfEngine, PdfPage } from './pdf-engine'
import { PdfOcr } from './pdf-ocr'
import { PdfRefused, readLocalPdf } from './pdf-file'

const URL_A = 'file:///tmp/a.pdf'
const page = (text: string, confidence = 100): PdfPage => ({ text, confidence, language: text ? 'fr' : '' })

function playing(pages: PdfPage[], hasText = false) {
  const states: Array<PdfOcrState | undefined> = []
  const engine: PdfEngine = {
    check: vi.fn(async () => ({ pages: pages.length, hasText })),
    page: vi.fn(async (_pdf, index) => pages[index]!),
    copy: vi.fn(async () => Buffer.from('%PDF-copy'))
  }
  const read = vi.fn(async (): Promise<Buffer | null> => Buffer.from('%PDF-1'))
  const ocr = new PdfOcr({ engine, read, changed: (_id, state) => states.push(state) })
  return { ocr, engine, read, states }
}
const last = (states: Array<PdfOcrState | undefined>) => states.at(-1)

afterEach(() => vi.restoreAllMocks())

describe('a scanned PDF in a tab', () => {
  it('is proposed, and nothing is recognized before it is asked', async () => {
    const { ocr, engine, states } = playing([page('a')])
    await ocr.look('t', URL_A)
    expect(last(states)).toEqual({ step: 'offer', pages: 1 })
    expect(engine.page).not.toHaveBeenCalled()
  })

  it('is left alone when it has text, or when it is not a local file', async () => {
    const withText = playing([page('a')], true)
    await withText.ocr.look('t', URL_A)
    const remote = playing([page('a')])
    await remote.ocr.look('t', 'https://example.com/a.pdf')
    expect([withText.states, remote.states]).toEqual([[], []])
    expect(remote.read).not.toHaveBeenCalled()
  })

  it('reads page by page, names the unclear ones and keeps the text for the tab only', async () => {
    const { ocr, states } = playing([page('un'), page('deux', 20), page('')])
    await ocr.look('t', URL_A)
    await ocr.start('t', 'fr')
    expect(states.map((state) => state?.page).filter(Boolean)).toEqual([1, 1, 2, 3])
    expect(last(states)).toEqual({ step: 'done', pages: 3 })
    expect(ocr.text('t')).toEqual({ pages: ['un', 'deux', ''], unclear: [2], language: 'fr' })
    ocr.forget('t')
    expect(ocr.text('t')).toBeNull()
    expect(last(states)).toBeUndefined()
  })

  it('asks before reading a long document', async () => {
    const { ocr, engine, states } = playing(Array.from({ length: 51 }, () => page('a')))
    await ocr.look('t', URL_A)
    await ocr.start('t', 'fr')
    expect(last(states)).toEqual({ step: 'confirm', pages: 51 })
    expect(engine.page).not.toHaveBeenCalled()
    await ocr.start('t', 'fr')
    expect(last(states)?.step).toBe('done')
  })

  it('stops when asked: no further page, back to the offer', async () => {
    const { ocr, engine, states } = playing([page('a'), page('b')])
    let release!: (value: PdfPage) => void
    vi.mocked(engine.page).mockImplementationOnce(() => new Promise((resolve) => (release = resolve)))
    await ocr.look('t', URL_A)
    const run = ocr.start('t', 'fr')
    await vi.waitFor(() => expect(engine.page).toHaveBeenCalledTimes(1))
    ocr.stop('t')
    release(page('a'))
    await run
    expect(engine.page).toHaveBeenCalledTimes(1)
    expect(last(states)).toEqual({ step: 'offer', pages: 2 })
  })

  it('says why there is no text: none found, or a failure, which is logged', async () => {
    const empty = playing([page('')])
    await empty.ocr.look('t', URL_A)
    await empty.ocr.start('t', 'fr')
    expect(last(empty.states)).toEqual({ step: 'failed', pages: 1, reason: 'empty' })
    const broken = playing([page('a')])
    vi.mocked(broken.engine.page).mockRejectedValue(new OcrError('timeout'))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await broken.ocr.look('t', URL_A)
    await broken.ocr.start('t', 'fr')
    expect(last(broken.states)).toEqual({ step: 'failed', pages: 1, reason: 'failed' })
    expect(warn).toHaveBeenCalled()
  })

  it('shows nothing and logs when the document cannot be looked at', async () => {
    const { ocr, engine, states } = playing([page('a')])
    vi.mocked(engine.check).mockRejectedValue(new OcrError('failed'))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await ocr.look('t', URL_A)
    expect(states).toEqual([])
    expect(warn).toHaveBeenCalled()
  })

  it('does not propose again a document that was dismissed', async () => {
    const { ocr, states } = playing([page('a')])
    await ocr.look('t', URL_A)
    ocr.dismiss('t')
    ocr.forget('t')
    const before = states.length
    await ocr.look('u', URL_A)
    expect(states.length).toBe(before)
  })

  it('makes a copy only of a document that was read', async () => {
    const { ocr } = playing([page('a')])
    await ocr.look('t', URL_A)
    await expect(ocr.copy('t')).resolves.toBeNull()
    await ocr.start('t', 'fr')
    await expect(ocr.copy('t')).resolves.toEqual(Buffer.from('%PDF-copy'))
  })
})

describe('a PDF that cannot be read', () => {
  it('says why: protected, damaged, too large, and cannot be started', async () => {
    for (const reason of ['locked', 'invalid', 'too-large'] as const) {
      const { ocr, engine, states } = playing([page('a')])
      vi.mocked(engine.check).mockRejectedValue(new PdfRefused(reason))
      await ocr.look('t', URL_A)
      await ocr.start('t', 'fr')
      expect(states).toEqual([{ step: 'impossible', pages: 0, reason }])
      expect(engine.page).not.toHaveBeenCalled()
    }
  })

  it('says it of a scanned document over the bound of pages, not of one with text', async () => {
    const long = Array.from({ length: PDF_OCR_LIMITS.pages + 1 }, () => page('a'))
    const scanned = playing(long)
    await scanned.ocr.look('t', URL_A)
    expect(last(scanned.states)).toEqual({ step: 'impossible', pages: 0, reason: 'too-large' })
    const withText = playing(long, true)
    await withText.ocr.look('t', URL_A)
    expect(withText.states).toEqual([])
  })
})

describe('a document that was read', () => {
  it('comes back with its text, without the banner nor a second look', async () => {
    const { ocr, engine, states } = playing([page('un')])
    await ocr.look('t', URL_A)
    await ocr.start('t', 'fr')
    await ocr.look('t', 'https://example.com/')
    await ocr.look('t', URL_A)
    expect(last(states)).toEqual({ step: 'done', pages: 1 })
    expect(ocr.text('t')?.pages).toEqual(['un'])
    expect(engine.check).toHaveBeenCalledTimes(1)
  })

  it('is proposed again when the file holds something else', async () => {
    const { ocr, read, states } = playing([page('un')])
    await ocr.look('t', URL_A)
    await ocr.start('t', 'fr')
    ocr.forget('t')
    read.mockResolvedValue(Buffer.from('%PDF-2'))
    await ocr.look('t', URL_A)
    expect(last(states)).toEqual({ step: 'offer', pages: 1 })
  })

  it('has its panel closed, and a reload brings it back', async () => {
    const { ocr, states } = playing([page('un')])
    await ocr.look('t', URL_A)
    await ocr.start('t', 'fr')
    ocr.dismiss('t')
    expect(last(states)).toBeUndefined()
    await ocr.look('t', URL_A)
    expect(last(states)).toEqual({ step: 'done', pages: 1 })
  })

  it('keeps its text when a second reading is stopped', async () => {
    const { ocr, engine, states } = playing([page('un')])
    await ocr.look('t', URL_A)
    await ocr.start('t', 'fr')
    let release!: (value: PdfPage) => void
    vi.mocked(engine.page).mockImplementationOnce(() => new Promise((resolve) => (release = resolve)))
    const run = ocr.start('t', 'en')
    await vi.waitFor(() => expect(engine.page).toHaveBeenCalledTimes(2))
    ocr.stop('t')
    release(page('one'))
    await run
    expect(last(states)).toEqual({ step: 'done', pages: 1 })
    expect(ocr.text('t')?.pages).toEqual(['un'])
  })
})

describe('the local file of a PDF', () => {
  it('refuses a PDF over 64 MB, and says nothing of another large file', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'pdf-ocr-'))
    try {
      for (const [name, head] of [['big.pdf', '%PDF-1.7'], ['big.html', '<html>']] as const) {
        await writeFile(join(folder, name), head)
        await truncate(join(folder, name), PDF_OCR_LIMITS.bytes + 1)
      }
      await expect(readLocalPdf(pathToFileURL(join(folder, 'big.pdf')).href)).rejects.toMatchObject({ reason: 'too-large' })
      await expect(readLocalPdf(pathToFileURL(join(folder, 'big.html')).href)).resolves.toBeNull()
    } finally {
      await rm(folder, { recursive: true })
    }
  })

  it('is read only for a file address that starts like a PDF', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'pdf-ocr-'))
    try {
      await writeFile(join(folder, 'a b.pdf'), '%PDF-1.7 body')
      await writeFile(join(folder, 'page.pdf'), '<html>')
      const url = (name: string) => pathToFileURL(join(folder, name)).href
      expect((await readLocalPdf(`${url('a b.pdf')}#page=2`))?.toString()).toBe('%PDF-1.7 body')
      expect(await readLocalPdf(url('page.pdf'))).toBeNull()
      expect(await readLocalPdf('https://example.com/a.pdf')).toBeNull()
    } finally {
      await rm(folder, { recursive: true })
    }
  })
})
