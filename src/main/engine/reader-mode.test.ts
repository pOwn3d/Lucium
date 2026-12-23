// The reader and the page under it (reader-mode.ts): the article shown is always the one of the document the tab shows. A navigation may be
// under way when the reader is asked for (a slow server, a redirect that takes its time): the page of before is still on screen, so it can be
// read, but the reader never outlives the arrival of the next document, whose address the bar would show over the text of the other.
// ReaderMode runs here without Electron: the web contents is an event emitter, the cover laid over the page is a fake.

import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MIN_ARTICLE_CHARS } from '@shared/reader'

class FakeCover {
  static made: FakeCover[] = []
  /** When set, `load` waits for the test to let it go. */
  static hold: Promise<void> | null = null
  readonly webContents = Object.assign(new EventEmitter(), { setWindowOpenHandler: () => undefined, isDestroyed: () => false, setZoomFactor: () => undefined })
  readonly loaded: string[] = []
  disposed = false
  placed = 0
  constructor() {
    FakeCover.made.push(this)
  }
  load(html: string): Promise<void> {
    this.loaded.push(html)
    return FakeCover.hold ?? Promise.resolve()
  }
  place(): void {
    this.placed++
  }
  focus(): void {}
  raise(): void {}
  dispose(): void {
    this.disposed = true
  }
}

vi.mock('./page-cover', () => ({ PageCover: FakeCover }))

const { ReaderMode } = await import('./reader-mode')

const ARTICLE = { title: 'Article de A', content: `<p>${'mot '.repeat(MIN_ARTICLE_CHARS)}</p>`, textLength: MIN_ARTICLE_CHARS * 4 }

class FakePage extends EventEmitter {
  readonly session = {}
  url = 'https://a.example/article'
  /** The extractions asked for, each answered when the test says. */
  readonly extractions: Array<(article: unknown) => void> = []
  getURL(): string {
    return this.url
  }
  isDestroyed(): boolean {
    return false
  }
  focus(): void {}
  executeJavaScriptInIsolatedWorld(): Promise<unknown> {
    return new Promise((resolve) => this.extractions.push(resolve))
  }
  /** A navigation of the main frame to another document starts: the page of before stays on screen. */
  starts(): void {
    this.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false })
  }
  /** The next document arrives: the address of the tab is now its own. */
  arrives(url: string): void {
    this.url = url
    this.emit('did-navigate', {}, url)
  }
}

function page() {
  const wc = new FakePage()
  const reader = new ReaderMode(wc as never, { win: {} as never, radius: 8, navigate: () => undefined })
  return { wc, reader }
}

beforeEach(() => {
  FakeCover.made = []
  FakeCover.hold = null
})

describe('the reader and the document under it', () => {
  it('closes when another document arrives, even when no navigation was seen to start since it opened', async () => {
    const { wc, reader } = page()
    // The navigation started before the reader was asked for: the server has not answered yet.
    wc.starts()
    const outcome = reader.open()
    wc.extractions[0]!(ARTICLE)
    expect(await outcome).toBe('opened')
    const cover = FakeCover.made[0]!
    expect(cover.loaded[0]).toContain('Article de A')
    wc.arrives('https://b.example/')
    expect(reader.isOpen()).toBe(false)
    expect(cover.disposed).toBe(true)
  })

  it('closes when a navigation starts while it is open, as before', async () => {
    const { wc, reader } = page()
    const outcome = reader.open()
    wc.extractions[0]!(ARTICLE)
    expect(await outcome).toBe('opened')
    wc.starts()
    expect(reader.isOpen()).toBe(false)
  })

  it('does not open over a document that arrived while the article of the one before was extracted', async () => {
    const { wc, reader } = page()
    const outcome = reader.open()
    wc.starts()
    wc.arrives('https://b.example/')
    wc.extractions[0]!(ARTICLE)
    expect(await outcome).toBe('unavailable')
    expect(FakeCover.made).toEqual([])
    expect(reader.isOpen()).toBe(false)
  })

  it('does not say it is open when the document arrived while its cover loaded', async () => {
    let release = (): void => undefined
    FakeCover.hold = new Promise<void>((resolve) => (release = resolve))
    const { wc, reader } = page()
    const outcome = reader.open()
    wc.extractions[0]!(ARTICLE)
    await vi.waitFor(() => expect(FakeCover.made).toHaveLength(1))
    wc.arrives('https://b.example/')
    release()
    expect(await outcome).toBe('unavailable')
    expect(FakeCover.made[0]!.disposed).toBe(true)
    expect(FakeCover.made[0]!.placed).toBe(0)
  })

  it('can be opened again on the document that arrived', async () => {
    const { wc, reader } = page()
    const first = reader.open()
    wc.arrives('https://b.example/')
    wc.extractions[0]!(ARTICLE)
    expect(await first).toBe('unavailable')
    const second = reader.open()
    wc.extractions[1]!({ ...ARTICLE, title: 'Article de B' })
    expect(await second).toBe('opened')
    expect(FakeCover.made).toHaveLength(1)
    expect(FakeCover.made[0]!.loaded[0]).toContain('Article de B')
    expect(FakeCover.made[0]!.loaded[0]).toContain('b.example')
  })
})

describe('the article read for the offline copy of « Lire plus tard »', () => {
  it('comes with the address it was read at', async () => {
    const { wc, reader } = page()
    const read = reader.article()
    wc.extractions[0]!(ARTICLE)
    expect(await read).toEqual({ url: 'https://a.example/article', article: ARTICLE })
  })

  it('says a page that was read and has no article from one that could not be read', async () => {
    const { wc, reader } = page()
    const read = reader.article()
    wc.extractions[0]!(null)
    expect(await read).toEqual({ url: 'https://a.example/article', article: null })
  })

  it('is nothing when the page was loaded again at the same address while it was read', async () => {
    const { wc, reader } = page()
    const read = reader.article()
    wc.arrives('https://a.example/article')
    wc.extractions[0]!(ARTICLE)
    expect(await read).toBeNull()
  })

  it('is nothing when the page changed its address without a new document', async () => {
    const { wc, reader } = page()
    const read = reader.article()
    wc.url = 'https://a.example/other'
    wc.extractions[0]!(ARTICLE)
    expect(await read).toBeNull()
  })

  it('is nothing when another document arrived while it was read, and no page that is not of the web is read', async () => {
    const { wc, reader } = page()
    const read = reader.article()
    wc.arrives('https://b.example/')
    wc.extractions[0]!(ARTICLE)
    expect(await read).toBeNull()
    wc.url = 'file:///etc/hosts'
    const local = reader.article()
    wc.extractions[1]?.(ARTICLE)
    expect(await local).toBeNull()
    expect(wc.extractions).toHaveLength(1)
  })
})

describe('what the toolbar is told about the reader', () => {
  it('says when the reader is laid over the page and when it is taken off', async () => {
    const wc = new FakePage()
    const shown: boolean[] = []
    const reader = new ReaderMode(wc as never, { win: {} as never, radius: 8, navigate: () => undefined, shown: (open) => void shown.push(open) })
    const outcome = reader.open()
    wc.extractions[0]!(ARTICLE)
    expect(await outcome).toBe('opened')
    wc.arrives('https://b.example/')
    expect(shown).toEqual([true, false])
  })

  it('tells whether a web page looks like it has an article, and nothing of another page or of one that was left meanwhile', async () => {
    const { wc, reader } = page()
    const found = reader.probablyReadable()
    wc.extractions[0]!(false)
    expect(await found).toBe(false)
    const left = reader.probablyReadable()
    wc.arrives('https://b.example/')
    wc.extractions[1]!(true)
    expect(await left).toBeNull()
    wc.url = 'file:///tmp/a.html'
    expect(await reader.probablyReadable()).toBeNull()
    expect(wc.extractions).toHaveLength(2)
  })
})
