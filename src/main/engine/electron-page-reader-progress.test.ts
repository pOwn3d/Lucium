// How far the reader of a page was scrolled goes from the title of its cover to the events of the page: a real ElectronPage and its real
// ReaderMode, over fakes (electron-page.test-support.ts).

import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import { MIN_ARTICLE_CHARS } from '@shared/reader'
import { makePage } from './electron-page.test-support'

const covers = vi.hoisted(() => [] as Array<{ webContents: import('node:events').EventEmitter; html: string }>)

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('./page-cover', () => ({
  PageCover: class {
    readonly webContents = Object.assign(new EventEmitter(), { setWindowOpenHandler: () => undefined, isDestroyed: () => false })
    html = ''
    constructor() {
      covers.push(this)
    }
    load(html: string): Promise<void> {
      this.html = html
      return Promise.resolve()
    }
    place(): void {}
    focus(): void {}
    dispose(): void {}
  }
}))

describe('the progress of the reader of a page', () => {
  it('reaches the events of the page, from a reader opened by « Lire »', async () => {
    const readProgress = vi.fn()
    const { page, wc } = await makePage({ events: { readProgress } })
    wc.executeJavaScriptInIsolatedWorld.mockResolvedValue({ title: 'Un article', content: `<p>${'mot '.repeat(MIN_ARTICLE_CHARS)}</p>`, textLength: MIN_ARTICLE_CHARS * 4 })
    expect(await page.openReader()).toBe('opened')
    const cover = covers.at(-1)!
    cover.webContents.emit('page-title-updated', {}, `${/'nonce-([^']+)'/.exec(cover.html)![1]}:read:0.5`)
    expect(readProgress.mock.calls).toEqual([[0.5]])
  })
})
