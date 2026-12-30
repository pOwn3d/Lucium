// A mini window opens on the screen of the window the link comes from: every way to ask for one from a window of the browser says where that window
// is (`from`). The real methods of the class Browser on a stand-in; where the window ends up: shared/little-window.test.ts and little.test.ts.

import { describe, expect, it, vi } from 'vitest'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { createInitialState, reduce } from '@shared/sidebar'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  return new Proxy({} as Record<string, unknown>, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

/** A window on a second screen. */
const FROM = { x: 2000, y: 100, width: 800, height: 600 }

function windowOnASecondScreen(tabs: Array<{ id: string; spaceId: string }> = []) {
  const ctx = { now: 1, newId: () => 'tab-1' }
  const base = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://a.example/' }, ctx)
  const state = { ...base, tabs: [...base.tabs, ...tabs.map((tab) => ({ ...base.tabs[0]!, ...tab }))] }
  const littleOpener = vi.fn()
  const littleBarOpener = vi.fn()
  const fake = fakeBrowser({
    store: { get: () => state },
    pages: new Map(),
    activePage: () => undefined,
    littleOpener,
    littleBarOpener,
    zapping: false,
    overlayRequest: null,
    dispatch: vi.fn(),
    isPrivate: () => false,
    windowBounds: () => FROM,
    searchTemplateFor: shell['searchTemplateFor'],
    submitUrl: shell['submitUrl'],
    destinationOf: shell['destinationOf'],
    pageEvents: shell['pageEvents']
  })
  return { call: (name: string, ...args: unknown[]) => shell[name]!.call(fake.self, ...args), littleOpener, littleBarOpener, spaceId: state.activeSpaceId, self: fake.self as Record<string, unknown> }
}

describe('where the capsule of a control is placed', () => {
  it('is in points of the screen: the pointer and the top of the control are multiplied by the zoom of the interface', () => {
    const { call, self } = windowOnASecondScreen()
    const show = vi.fn(async () => undefined)
    Object.assign(self, { k: () => 1.5, tooltipWindow: { show, hide: vi.fn() } })
    call('showTooltip', { text: 'Retour', x: 100, y: 40, side: 'under', top: 20 })
    expect(show).toHaveBeenCalledExactlyOnceWith({ text: 'Retour', x: 150, y: 60, side: 'under', top: 30 }, undefined)
  })
})

describe('« Signaler un problème… » from the page of a crashed tab', () => {
  it('opens the sheet in the window that holds the tab, and is not offered by a private one', () => {
    const { call, self } = windowOnASecondScreen()
    const openOverlay = vi.fn()
    const elsewhere = { isPrivate: () => false, openOverlay: vi.fn() }
    Object.assign(self, { openOverlay, ownerOf: (pageId: string) => (pageId === 'far' ? elsewhere : pageId === 'here' ? self : undefined) })
    ;(call('problemReporter', 'here') as () => void)()
    expect(openOverlay).toHaveBeenCalledExactlyOnceWith({ panel: 'problemreport' })
    ;(call('problemReporter', 'far') as () => void)()
    expect(elsewhere.openOverlay).toHaveBeenCalledExactlyOnceWith({ panel: 'problemreport' })
    elsewhere.isPrivate = () => true
    expect(call('problemReporter', 'far')).toBeUndefined()
  })

  it('is not offered for a page no window of the browser holds (a mini window, a web app)', () => {
    const { call, self } = windowOnASecondScreen()
    Object.assign(self, { openOverlay: vi.fn(), ownerOf: () => undefined })
    expect(call('problemReporter', 'little-page')).toBeUndefined()
  })
})

describe('the screen a mini window is opened from', () => {
  it('is the screen of this window for a link of a tab that asks for one', () => {
    const w = windowOnASecondScreen()
    const tab = { id: 'tab-9', spaceId: 'elsewhere', url: 'https://a.example/', title: 'A', pinned: false, createdAt: 1, lastActiveAt: 1 }
    const events = w.call('pageEvents', tab, () => true) as { openWindow: (url: string, disposition: string) => void }
    events.openWindow('https://other.example/', 'little')
    expect(w.littleOpener).toHaveBeenCalledWith('https://other.example/', { spaceId: 'elsewhere', from: FROM })
  })

  it('is the screen of this window for the command bar in the mode of a mini window', () => {
    const w = windowOnASecondScreen()
    w.call('submitUrl', 'https://b.example/', 'little')
    expect(w.littleOpener).toHaveBeenCalledWith('https://b.example/', { spaceId: w.spaceId, from: FROM })
  })

  it('is the screen of this window for "Open in a mini window" of a favorite or of an error page', () => {
    const w = windowOnASecondScreen()
    w.call('openLittle', 'https://c.example/')
    expect(w.littleOpener).toHaveBeenCalledWith('https://c.example/', { spaceId: w.spaceId, from: FROM })
  })

  // The error page's button is given to the browser of the first window: the window the page is in takes the request.
  it.each([
    ['opens from the window the error page is in, with the space of its tab', vi.fn(), true],
    ['stays with the first window for a page whose window opens no mini window (a private one)', null, false]
  ])('%s', (_what, opener, handedOver) => {
    const w = windowOnASecondScreen()
    const other = { littleOpener: opener, openLittle: vi.fn() }
    w.self['ownerOf'] = (pageId: string) => (pageId === 'tab-7' ? other : undefined)
    w.call('openLittle', 'https://d.example/', 'tab-7')
    expect(other.openLittle.mock.calls).toEqual(handedOver ? [['https://d.example/', 'tab-7']] : [])
    expect(w.littleOpener).toHaveBeenCalledTimes(handedOver ? 0 : 1)
  })

  it('takes the space of the tab of the error page, not the one on screen', () => {
    const w = windowOnASecondScreen([{ id: 'tab-7', spaceId: 'elsewhere' }])
    w.self['ownerOf'] = () => w.self
    w.call('openLittle', 'https://d.example/', 'tab-7')
    expect(w.littleOpener).toHaveBeenCalledWith('https://d.example/', { spaceId: 'elsewhere', from: FROM })
  })

  it('is the screen of this window for "New Mini Window": the command bar alone', () => {
    const w = windowOnASecondScreen()
    w.call('openOverlay', { panel: 'commandbar', mode: 'little' })
    expect(w.littleBarOpener).toHaveBeenCalledWith(FROM)
  })
})
