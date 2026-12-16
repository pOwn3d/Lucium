// The view of the notice of a window (§ 4.9): laid at the foot of the page area while a notice shows, as big as its stack says, kept off a page in full screen,
// and taken off when the notice goes. The methods of the shell run on a stand-in (browser-fake.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import { MESSAGES_FIRST_SIZE } from '@shared/message-view'
import { EMPTY_CARD_RING } from '@shared/notice-cards'
import { fakeBrowser } from './browser-fake.test-support'
import { methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({} as Record<string | symbol, unknown>, { get: (target, prop) => (prop in target ? target[prop] : {}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const STAGE = { x: 330, y: 8, width: 900, height: 700 }

/** A window with a view of the notice: what it was asked, and whether it is on the window. */
function window(own: Record<string, unknown> = {}) {
  const view = { setBounds: vi.fn<(bounds: unknown) => void>(), id: 'the view' }
  const children: unknown[] = []
  const wanted: boolean[] = []
  const messagesView = { want: (on: boolean) => void wanted.push(on), ensure: () => view, current: () => view }
  const win = { contentView: { children, removeChildView: (child: unknown) => void children.splice(children.indexOf(child), 1) } }
  const fake = fakeBrowser({ messagesView, messagesSize: null, toast: { id: 1 }, win, ...own })
  const onTop: unknown[] = []
  const lay = (fullscreen = false, k = 1) => shell['layoutMessages']!.call(fake.self, onTop, STAGE, k, !fullscreen)
  return { fake, view, children, wanted, onTop, lay }
}

describe('the view of the notice, laid over the page', () => {
  it('goes above the pages while a notice shows, at the foot of the page area, as big as the first frame needs until the stack says its size', () => {
    const w = window()
    w.lay()
    expect(w.wanted).toEqual([true])
    expect(w.onTop).toEqual([w.view])
    expect(w.view.setBounds).toHaveBeenCalledWith({ x: STAGE.x, y: STAGE.y + STAGE.height - Math.min(MESSAGES_FIRST_SIZE.height, STAGE.height), width: Math.min(MESSAGES_FIRST_SIZE.width, STAGE.width), height: Math.min(MESSAGES_FIRST_SIZE.height, STAGE.height) })
  })

  it('shrinks to the size its stack reported, which keeps the page clickable around it', () => {
    const w = window({ messagesSize: { width: 292, height: 72 } })
    w.lay()
    expect(w.view.setBounds).toHaveBeenCalledWith({ x: STAGE.x + Math.round((STAGE.width - 292) / 2), y: STAGE.y + STAGE.height - 72, width: 292, height: 72 })
  })

  it('lays a card in the middle of the page area, not at its foot (board B15)', () => {
    const w = window({ messagesSize: { width: 292, height: 72 }, toast: { id: 1, detail: 'Détail', action: 'Voir' } })
    w.lay()
    const [bounds] = w.view.setBounds.mock.calls[0] as [{ y: number }]
    expect(bounds.y).toBeLessThan(STAGE.y + STAGE.height - 72)
  })

  it('is kept off a page in full screen, which has its own notice, and off the window when no notice shows', () => {
    const full = window()
    full.children.push(full.view)
    full.lay(true)
    expect(full.onTop).toEqual([])
    expect(full.children).toEqual([])
    const none = window({ toast: null })
    none.children.push(none.view)
    none.lay()
    expect(none.wanted).toEqual([false])
    expect(none.onTop).toEqual([])
    expect(none.children).toEqual([])
  })

  it('does nothing in a window that has no such view (a test, a stand-in)', () => {
    const w = window({ messagesView: null })
    expect(() => w.lay()).not.toThrow()
    expect(w.onTop).toEqual([])
  })
})

describe('the size the stack reports', () => {
  it('is kept, and lays the view out again, while a notice shows', () => {
    const layout = vi.fn()
    const fake = fakeBrowser({ messagesSize: null, toast: { id: 1 }, layout })
    shell['setMessagesSize']!.call(fake.self, { width: 300, height: 72 })
    expect(fake.self['messagesSize']).toEqual({ width: 300, height: 72 })
    expect(layout).toHaveBeenCalledTimes(1)
    shell['setMessagesSize']!.call(fake.self, { width: 300, height: 72 })
    expect(layout).toHaveBeenCalledTimes(1)
  })

  it('ignores a size that is not plausible: the view keeps the last one', () => {
    const layout = vi.fn()
    const fake = fakeBrowser({ messagesSize: { width: 300, height: 72 }, toast: { id: 1 }, layout })
    for (const bad of [null, 'x', { width: -5, height: 10 }, { width: 99999, height: 10 }, { width: 10.5, height: 10 }]) shell['setMessagesSize']!.call(fake.self, bad)
    expect(fake.self['messagesSize']).toEqual({ width: 300, height: 72 })
    expect(layout).not.toHaveBeenCalled()
  })
})

describe('a notice that comes and goes', () => {
  it('lays the window out again when it shows and when it ends, and forgets the size of the stack when it ends', () => {
    const layout = vi.fn()
    const fake = fakeBrowser({ presentToast: shell['presentToast'], cardRing: EMPTY_CARD_RING, laterCards: [], toast: null, toastCounter: 0, toastClock: { start: vi.fn() }, noticeLog: { record: vi.fn() }, options: {}, messagesSize: { width: 300, height: 72 }, layout, guestWords: (words: string) => words, publish: vi.fn() })
    shell['showToast']!.call(fake.self, 'Onglet archivé')
    expect(layout).toHaveBeenCalledTimes(1)
    shell['dismissToast']!.call(fake.self)
    expect(layout).toHaveBeenCalledTimes(2)
    expect(fake.self['messagesSize']).toBeNull()
  })
})

describe('the snapshot the view of the notice is sent', () => {
  /** A window that publishes: the web contents that were sent a snapshot, by name. */
  function publishing(toast: unknown, own: Record<string, unknown> = {}) {
    const sent: string[] = []
    const contents = (name: string) => ({ isDestroyed: () => false, send: () => void sent.push(name) })
    const fake = fakeBrowser({
      publishListeners: [],
      snapshot: () => ({ toast, state: { settings: {} }, extensions: [], platform: 'darwin' }),
      win: { webContents: contents('window') },
      surfaces: new Map(),
      floating: { current: () => null },
      overlayRequest: null,
      messagesShown: false,
      messagesView: { current: () => ({ webContents: contents('messages') }) },
      internalPages: { publish: vi.fn() },
      ...own
    })
    return { fake, sent }
  }

  it('comes with each publication while a notice shows, once more when it ends, and not otherwise', () => {
    const shown = publishing({ id: 3, message: 'Copié', durationMs: 5000 })
    shell['publishHere']!.call(shown.fake.self)
    expect(shown.sent).toEqual(['window', 'messages'])
    expect(shown.fake.self['messagesShown']).toBe(true)
    // The notice has ended: the view hears it once, to draw nothing, and then rests.
    shown.fake.self['snapshot'] = () => ({ toast: null, state: { settings: {} }, extensions: [], platform: 'darwin' })
    shown.sent.length = 0
    shell['publishHere']!.call(shown.fake.self)
    expect(shown.sent).toEqual(['window', 'messages'])
    shown.sent.length = 0
    shell['publishHere']!.call(shown.fake.self)
    expect(shown.sent).toEqual(['window'])
  })
})

describe('a notice that ends after its window was closed', () => {
  it('lays nothing out: asking a destroyed window for its bounds throws in the main process', () => {
    const gone = () => {
      throw new TypeError('Object has been destroyed')
    }
    const fake = fakeBrowser({ win: { isDestroyed: () => true, getContentBounds: gone } })
    expect(() => shell['layout']!.call(fake.self)).not.toThrow()
  })
})
