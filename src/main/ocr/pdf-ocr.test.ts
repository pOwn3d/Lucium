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
  const shows = vi.fn(async () => true)
  const ocr = new PdfOcr({ engine, read, shows, changed: (_id, state) => states.push(state) })
  return { ocr, engine, read, shows, states }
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

  it('is left alone when it has text, or when its address is neither a file nor a site', async () => {
    const withText = playing([page('a')], true)
    await withText.ocr.look('t', URL_A)
    const internal = playing([page('a')])
    await internal.ocr.look('t', 'data:application/pdf;base64,JVBERi0=')
    expect([withText.states, internal.states]).toEqual([[], []])
    expect(internal.read).not.toHaveBeenCalled()
  })

  const SITE = 'https://example.com/a.pdf'

  it('of a site is offered without a byte of it being read', async () => {
    const { ocr, engine, read, shows, states } = playing([page('a')])
    await ocr.look('t', SITE)
    expect(last(states)).toEqual({ step: 'offer', pages: 0 })
    expect(shows).toHaveBeenCalledWith(SITE, 't')
    expect(read).not.toHaveBeenCalled()
    expect(engine.check).not.toHaveBeenCalled()
  })

  it('offers nothing on a web page, and looks again when the address answers with a PDF', async () => {
    const { ocr, shows, states } = playing([page('a')])
    shows.mockResolvedValueOnce(false)
    await ocr.look('t', SITE)
    expect(states).toEqual([])
    await ocr.look('t', SITE)
    expect(last(states)).toEqual({ step: 'offer', pages: 0 })
  })

  it('of a site is read at the click: its bytes, what it is, then its pages', async () => {
    const { ocr, engine, read, states } = playing([page('un'), page('deux')])
    await ocr.look('t', SITE)
    await ocr.start('t', 'fr')
    expect(read).toHaveBeenCalledWith(SITE, 't')
    expect(engine.check).toHaveBeenCalledTimes(1)
    // Asked by the person: the engine must not keep quiet about a document it cannot judge.
    expect(engine.check).toHaveBeenCalledWith(expect.any(Buffer), expect.any(AbortSignal), true)
    expect(states.slice(1)).toEqual([{ step: 'reading', pages: 0 }, { step: 'reading', pages: 2, page: 1 }, { step: 'reading', pages: 2, page: 1 }, { step: 'reading', pages: 2, page: 2 }, { step: 'done', pages: 2 }])
  })

  it('says at the click why a PDF of a site is not read', async () => {
    const clicked = async (prepare: (played: ReturnType<typeof playing>) => void, pages = [page('a')], hasText = false) => {
      const played = playing(pages, hasText)
      prepare(played)
      await played.ocr.look('t', SITE)
      await played.ocr.start('t', 'fr')
      expect(played.engine.page).not.toHaveBeenCalled()
      return last(played.states)
    }
    expect(await clicked(({ read }) => read.mockRejectedValueOnce(new PdfRefused('not-kept')))).toEqual({ step: 'impossible', pages: 0, reason: 'not-kept' })
    expect(await clicked(() => undefined, [page('a')], true)).toEqual({ step: 'impossible', pages: 0, reason: 'has-text' })
    expect(await clicked(() => undefined, Array.from({ length: PDF_OCR_LIMITS.pages + 1 }, () => page('a')))).toEqual({ step: 'impossible', pages: 0, reason: 'too-large' })
    expect(await clicked(() => undefined, Array.from({ length: 51 }, () => page('a')))).toEqual({ step: 'confirm', pages: 51 })
  })

  it('stopped while a PDF of a site is being looked at goes back to the offer', async () => {
    const { ocr, engine, states } = playing([page('a')])
    let release!: (value: { pages: number; hasText: boolean }) => void
    vi.mocked(engine.check).mockImplementationOnce(() => new Promise((resolve) => (release = resolve)))
    await ocr.look('t', SITE)
    const run = ocr.start('t', 'fr')
    await vi.waitFor(() => expect(engine.check).toHaveBeenCalled())
    ocr.stop('t')
    release({ pages: 1, hasText: false })
    await run
    expect(engine.page).not.toHaveBeenCalled()
    expect(last(states)).toEqual({ step: 'offer', pages: 0 })
  })

  it('of a site offers again on a reload, and gives a document already read back without reading its pages', async () => {
    const { ocr, engine, read, states } = playing([page('un')])
    await ocr.look('t', SITE)
    await ocr.start('t', 'fr')
    ocr.dismiss('t')
    read.mockClear()
    await ocr.look('t', SITE)
    expect(last(states)).toEqual({ step: 'offer', pages: 0 })
    expect(read).not.toHaveBeenCalled()
    await ocr.start('t', 'fr')
    expect(last(states)).toEqual({ step: 'done', pages: 1 })
    expect(engine.page).toHaveBeenCalledTimes(1)
  })

  it('takes the offer away when a reload of a site no longer shows a PDF', async () => {
    const { ocr, shows, states } = playing([page('a')])
    await ocr.look('t', SITE)
    shows.mockResolvedValueOnce(false)
    await ocr.look('t', SITE)
    expect(last(states)).toBeUndefined()
  })

  it('of a site comes back to the offer on a reload, whatever was shown: the address may answer with another document', async () => {
    const { ocr, engine, read, states } = playing([page('un')])
    await ocr.look('t', SITE)
    await ocr.start('t', 'fr')
    await ocr.look('t', SITE)
    expect(last(states)).toEqual({ step: 'offer', pages: 0 })
    expect(ocr.text('t')).toBeNull()
    read.mockResolvedValue(Buffer.from('%PDF-other'))
    vi.mocked(engine.page).mockResolvedValueOnce(page('nouveau'))
    await ocr.start('t', 'fr')
    expect(ocr.text('t')?.pages).toEqual(['nouveau'])

    const long = playing(Array.from({ length: 51 }, () => page('a')))
    await long.ocr.look('t', SITE)
    await long.ocr.start('t', 'fr')
    await long.ocr.look('t', SITE)
    expect(last(long.states)).toEqual({ step: 'offer', pages: 0 })
  })

  it('makes no copy of a document that is no longer the one that was read', async () => {
    const { ocr, engine, read } = playing([page('un')])
    await ocr.look('t', URL_A)
    await ocr.start('t', 'fr')
    read.mockResolvedValueOnce(Buffer.from('%PDF-other'))
    await expect(ocr.copy('t')).resolves.toBeNull()
    expect(engine.copy).not.toHaveBeenCalled()
  })

  it('says when no recognition language is installed', async () => {
    const mute = playing([page('a')])
    vi.mocked(mute.engine.page).mockRejectedValueOnce(new OcrError('no-language'))
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await mute.ocr.look('t', URL_A)
    await mute.ocr.start('t', 'fr')
    expect(last(mute.states)).toEqual({ step: 'failed', pages: 1, reason: 'no-language' })
  })

  it('says that no copy can be made where the system makes none', async () => {
    const { ocr, engine, states } = playing([page('un')])
    delete engine.copy
    await ocr.look('t', URL_A)
    await ocr.start('t', 'fr')
    expect(last(states)).toEqual({ step: 'done', pages: 1, noCopy: true })
    await expect(ocr.copy('t')).resolves.toBeNull()
  })

  it('keeps nothing of the text of a private tab once the tab is left', async () => {
    const states: Array<PdfOcrState | undefined> = []
    const engine = playing([page('un')]).engine
    const ocr = new PdfOcr({ engine, read: async () => Buffer.from('%PDF-1'), shows: async () => true, changed: (_id, state) => states.push(state), ephemeral: () => true })
    await ocr.look('t', URL_A)
    await ocr.start('t', 'fr')
    ocr.forget('t')
    await ocr.look('u', URL_A)
    expect(last(states)).toEqual({ step: 'offer', pages: 1 })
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

describe('what the banner of a pane says of itself', () => {
  it('keeps the measured height and the view from one page to the next, and refuses a silly one', async () => {
    const { ocr, states } = playing([page('a'), page('b')])
    await ocr.look('t', URL_A)
    ocr.room('t', 110)
    expect(last(states)).toEqual({ step: 'offer', pages: 2, height: 110 })
    for (const height of [-1, 1.5, PDF_OCR_LIMITS.bannerHeight + 1, Number.NaN]) ocr.room('t', height)
    ocr.view('t', 'pdf')
    expect(last(states)).toEqual({ step: 'offer', pages: 2, height: 110 })
    await ocr.start('t', 'fr')
    ocr.view('t', 'pdf')
    ocr.room('t', 46)
    expect(last(states)).toEqual({ step: 'done', pages: 2, view: 'pdf', height: 46 })
    ocr.view('t', 'text')
    expect(last(states)).toEqual({ step: 'done', pages: 2, height: 46 })
  })

  it('does not propose a site again, for any of its addresses, once told so', async () => {
    const { ocr, states } = playing([page('a')])
    await ocr.look('t', 'https://example.com/a.pdf')
    ocr.dismissSite('t')
    expect(last(states)).toBeUndefined()
    const count = states.length
    await ocr.look('u', 'https://example.com/b.pdf')
    expect(states).toHaveLength(count)
    await ocr.look('u', 'https://example.org/b.pdf')
    expect(last(states)).toEqual({ step: 'offer', pages: 0 })
  })
})

describe('what the log says of a failure', () => {
  it('never holds the path of the document', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { ocr, read } = playing([page('a')])
    read.mockRejectedValueOnce(Object.assign(new Error("EACCES: permission denied, open '/Users/someone/secret.pdf'"), { code: 'EACCES' }))
    await ocr.look('t', URL_A)
    expect(warn).toHaveBeenCalledWith('[pdf-ocr] a PDF could not be looked at:', 'EACCES')
    await ocr.look('u', URL_A)
    read.mockRejectedValueOnce(new Error('/Users/someone/secret.pdf is gone'))
    await ocr.start('u', 'fr')
    expect(warn).toHaveBeenLastCalledWith('[pdf-ocr] the text of a PDF was not read:', 'Error')
  })
})
