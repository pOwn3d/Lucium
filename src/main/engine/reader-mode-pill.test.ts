// The pill of the reader lives in the cover of the page: it is there while the reader is open and goes with the cover when the reader is left.
// The document and the script are tested in src/shared/reader-pill.test.ts; here ReaderMode (reader-mode.ts) runs on a page without Electron: the
// web contents is an event emitter that answers the extraction with an article, and the cover laid over the page is a fake.

import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MIN_ARTICLE_CHARS } from '@shared/reader'

class FakeCoverContents extends EventEmitter {
  zoom = 1
  setWindowOpenHandler(): void {}
  isDestroyed(): boolean {
    return false
  }
  setZoomFactor(factor: number): void {
    this.zoom = factor
  }
}

class FakeCover {
  static made: FakeCover[] = []
  readonly webContents = new FakeCoverContents()
  readonly loaded: string[] = []
  disposed = false
  constructor() {
    FakeCover.made.push(this)
  }
  load(html: string): Promise<void> {
    this.loaded.push(html)
    return Promise.resolve()
  }
  place(): void {}
  focus(): void {}
  raise(): void {}
  dispose(): void {
    this.disposed = true
  }
  /** The nonce the document of this cover runs its one script under (written into its policy). */
  nonce(): string {
    return /'nonce-([^']+)'/.exec(this.loaded.at(-1) ?? '')![1]!
  }
}

vi.mock('./page-cover', () => ({ PageCover: FakeCover }))

const { ReaderMode } = await import('./reader-mode')

class FakePage extends EventEmitter {
  readonly session = {}
  focused = 0
  getURL(): string {
    return 'https://journal.example/article'
  }
  isDestroyed(): boolean {
    return false
  }
  focus(): void {
    this.focused++
  }
  executeJavaScriptInIsolatedWorld(): Promise<unknown> {
    return Promise.resolve({ title: 'Un article', content: `<p>${'mot '.repeat(MIN_ARTICLE_CHARS)}</p>`, textLength: MIN_ARTICLE_CHARS * 4 })
  }
}

async function opened() {
  const wc = new FakePage()
  const reader = new ReaderMode(wc as never, { win: {} as never, radius: 8, navigate: () => undefined })
  expect(await reader.open()).toBe('opened')
  return { wc, reader, cover: FakeCover.made.at(-1)! }
}

beforeEach(() => {
  FakeCover.made = []
})

describe('the pill of the reader', () => {
  it('is made with the cover of the reader, with the choices it opens with, and under the nonce of that document', async () => {
    const first = await opened()
    const nonce = first.cover.nonce()
    expect(first.cover.loaded[0]).toContain(`const NONCE = ${JSON.stringify(nonce)}`)
    expect(first.cover.loaded[0]).toContain('data-font="serif"')

    // A choice of the pill (its title, under the nonce of the document) is kept for the next article; a title without it is the article's own.
    first.cover.webContents.emit('page-title-updated', {}, `${nonce}:${JSON.stringify({ font: 'sans', size: 2, width: 'wide', theme: 'sepia', lineHeight: 'wide', letters: 'normal', words: 'normal', focus: 3 })}`)
    first.cover.webContents.emit('page-title-updated', {}, `autre:${JSON.stringify({ font: 'serif', size: 0, width: 'narrow', theme: 'night', lineHeight: 'normal', letters: 'normal', words: 'normal', focus: 0 })}`)
    first.reader.close()

    const second = await opened()
    expect(second.cover.nonce()).not.toBe(nonce)
    expect(second.cover.loaded[0]).toContain('data-font="sans" data-width="wide" data-theme="sepia" data-lh="wide" data-ls="normal" data-ws="normal" data-focus="3" style="--step:2"')
    second.reader.close()
  })

  it('tells how far the article was scrolled, under its nonce alone', async () => {
    const progress = vi.fn()
    const reader = new ReaderMode(new FakePage() as never, { win: {} as never, radius: 8, navigate: () => undefined, progress })
    await reader.open()
    const cover = FakeCover.made.at(-1)!
    cover.webContents.emit('page-title-updated', {}, 'autre:read:0.9')
    cover.webContents.emit('page-title-updated', {}, `${cover.nonce()}:read:0.5`)
    expect(progress.mock.calls).toEqual([[0.5]])
  })

  it('stays open, and answers the same, when it is asked again to open', async () => {
    const reader = new ReaderMode(new FakePage() as never, { win: {} as never, radius: 8, navigate: () => undefined })
    // Asked twice while the article is still being extracted, then once more over the open reader.
    expect(await Promise.all([reader.toggle(), reader.open()])).toEqual(['opened', 'opened'])
    expect(await reader.open()).toBe('opened')
    expect(reader.isOpen()).toBe(true)
    expect(FakeCover.made).toHaveLength(1)
  })

  it('goes with the cover: leaving the reader disposes of the cover and forgets it', async () => {
    const { wc, reader, cover } = await opened()
    expect(reader.isOpen()).toBe(true)
    reader.close()
    expect(cover.disposed).toBe(true)
    expect(reader.isOpen()).toBe(false)
    expect(wc.focused).toBe(1)
    // The next request opens a new cover, not the one that went.
    expect(await reader.toggle()).toBe('opened')
    expect(FakeCover.made).toHaveLength(2)
  })

  it('is left by Escape, by its quit button (the title with the nonce), and by any navigation of the page', async () => {
    const escape = await opened()
    const preventDefault = vi.fn()
    escape.cover.webContents.emit('before-input-event', { preventDefault }, { type: 'keyDown', key: 'a' })
    expect(escape.reader.isOpen()).toBe(true)
    escape.cover.webContents.emit('before-input-event', { preventDefault }, { type: 'keyDown', key: 'Escape' })
    expect(preventDefault).toHaveBeenCalledTimes(1)
    expect(escape.reader.isOpen()).toBe(false)

    const quit = await opened()
    quit.cover.webContents.emit('page-title-updated', {}, 'quit')
    expect(quit.reader.isOpen()).toBe(true)
    quit.cover.webContents.emit('page-title-updated', {}, `${quit.cover.nonce()}:quit`)
    expect(quit.reader.isOpen()).toBe(false)

    const navigation = await opened()
    navigation.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: true })
    navigation.wc.emit('did-start-navigation', { isMainFrame: false, isSameDocument: false })
    expect(navigation.reader.isOpen()).toBe(true)
    navigation.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false })
    expect(navigation.reader.isOpen()).toBe(false)
    expect(navigation.cover.disposed).toBe(true)
  })
})

describe('the reading themes in the reader', () => {
  const atelier = { id: 'a1', name: 'Atelier', bg: '#EAF2E6', fg: '#20301C', link: '#2E5E1F', font: 'sans', size: 17, lineHeight: 1.6, width: 'wide' } as const

  const opened = async (chosen: 'u:a1' | 'auto' | 'gray' | undefined) => {
    const changes: unknown[] = []
    const page = new FakePage()
    const reader = new ReaderMode(page as never, { win: {} as never, radius: 8, navigate: () => undefined, themes: () => ({ themes: [atelier], editable: true, ...(chosen ? { chosen } : {}) }), themeChanged: (change) => void changes.push(change) })
    await reader.open()
    const cover = FakeCover.made.at(-1)!
    const say = (body: string) => cover.webContents.emit('page-title-updated', {}, `${cover.nonce()}:${body}`)
    const escape = () => {
      let prevented = false
      cover.webContents.emit('before-input-event', { preventDefault: () => (prevented = true) }, { type: 'keyDown', key: 'Escape' })
      return prevented
    }
    return { reader, cover, say, escape, changes }
  }

  it('opens with the theme the profile chose, its font and width', async () => {
    const { cover } = await opened('u:a1')
    expect(cover.loaded.at(-1)).toContain('data-font="sans" data-width="wide" data-theme="u:a1"')
  })

  it('tells the shell the theme chosen, kept or deleted, and nothing for a theme that could not be read', async () => {
    const { say, changes } = await opened(undefined)
    say(JSON.stringify({ font: 'serif', size: 0, width: 'normal', theme: 'sepia', lineHeight: 'normal', letters: 'normal', words: 'normal', focus: 0 }))
    say(`theme:${JSON.stringify({ save: atelier, use: true, open: false })}`)
    say('theme:{"delete":"a1","open":true}')
    say(`theme:${JSON.stringify({ save: { ...atelier, fg: '#8FA88A' }, use: true, open: false })}`)
    say('theme:{not json')
    // A message that does not say whether a panel is left open is not one of the page's.
    say('theme:{"delete":"a1"}')
    expect(changes).toEqual([{ kind: 'choose', ref: 'sepia' }, { kind: 'save', theme: atelier, use: true }, { kind: 'delete', id: 'a1' }])
  })

  const choices = (theme: string, size = 0) => JSON.stringify({ font: 'serif', size, width: 'normal', theme, lineHeight: 'normal', letters: 'normal', words: 'normal', focus: 0 })

  it('keeps the theme of one tab when another, still on the old one, changes something else', async () => {
    const a = await opened('auto')
    const b = await opened('auto')
    a.say(choices('sepia'))
    b.say(choices('auto', 1))
    expect(a.changes).toEqual([{ kind: 'choose', ref: 'sepia' }])
    expect(b.changes).toEqual([])
  })

  it('records a theme chosen in a tab although another tab, opened after it, already shows it', async () => {
    const a = await opened('auto')
    await opened('gray')
    a.say(choices('gray'))
    expect(a.changes).toEqual([{ kind: 'choose', ref: 'gray' }])
  })

  it('knows the theme its page shows after one is saved or deleted there', async () => {
    const { say, changes } = await opened('auto')
    say(`theme:${JSON.stringify({ save: atelier, use: true, open: false })}`)
    say(choices('u:a1', 1))
    say('theme:{"delete":"a1","open":false}')
    say(choices('auto', 2))
    expect(changes).toEqual([{ kind: 'save', theme: atelier, use: true }, { kind: 'delete', id: 'a1' }])
  })

  it('leaves Escape to the page while a popover or a sheet is open', async () => {
    const { reader, say, escape } = await opened(undefined)
    say('panel:1')
    expect(escape()).toBe(false)
    expect(reader.isOpen()).toBe(true)
    say('panel:0')
    expect(escape()).toBe(true)
    expect(reader.isOpen()).toBe(false)
  })
})
