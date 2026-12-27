// « Aperçu mobile » in the window (shared/phone-preview.ts has the geometry): the real methods of the class Browser on a stand-in
// (browser-fake.test-support.ts) over the real reducer. What matters: one tab only is narrowed, the choice ends with the tab, and it leaves
// with a second press.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { activeTab, createInitialState, reduce, type Action } from '@shared/sidebar'
import type { RuntimeState } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const STAGE = { x: 300, y: 50, width: 1200, height: 900 }
// Under the 48 points of the bar, which leave 852 for the page.
const PHONE = { x: 705, y: 102, width: 390, height: 844 }

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

/** A window with two tabs, `other` behind and `phone` on screen. */
function twoTabs() {
  const ctx = { now: 1, newId: (() => { let next = 0; return () => `id${++next}` })() }
  let state = createInitialState(ctx)
  const run = (action: Action) => {
    ctx.now += 1
    state = reduce(state, action, ctx)
  }
  const open = (url: string): string => {
    run({ type: 'tab/open', url })
    return activeTab(state)!.id
  }
  const other = open('https://other.example/')
  const phone = open('https://phone.example/')
  const pages = new Map([other, phone].map((id) => [id, { show: vi.fn(), raise: vi.fn(), hide: vi.fn(), capture: vi.fn(async () => Buffer.alloc(0)), focus: vi.fn() }]))
  const store = { get: () => state, root: () => ({ get: () => state }) }
  const zoom = { of: 1 }
  const own: Record<string, unknown> = {
    store,
    pages,
    phoneTabs: new Set<string>(),
    phoneChoices: new Map<string, unknown>(),
    runtime: { tabs: {} },
    frame: () => ({ stage: STAGE, panel: null }),
    k: () => 1,
    pageZoomOf: () => zoom.of,
    activePage: () => pages.get(activeTab(state)!.id),
    fullscreenTab: null,
    fullscreenNotice: { follow: () => null },
    floatVisible: false,
    overlayRequest: null,
    peek: null,
    sidePanel: null,
    webPanel: null,
    floating: { want: () => undefined, current: () => undefined },
    win: { isDestroyed: () => false, getContentBounds: () => ({ x: 0, y: 0, width: 1600, height: 1000 }), contentView: { children: [] } },
    stackOnTop: () => undefined,
    visible: new Set<string>(),
    usedAt: new Map<string, number>(),
    summaryTabs: new Set<string>(),
    cycleWatching: false,
    roundedRooms: [],
    publish: vi.fn()
  }
  const fake = fakeBrowser(own)
  own['leader'] = fake.self
  own['group'] = new Set([fake.self])
  // The methods under test are the real ones; the stand-in records any other.
  for (const name of ['layout', 'pageStage', 'stageRect', 'phoneRoom', 'paneRoom', 'togglePhonePreview', 'setPhonePreview', 'phoneRadius', 'splitPanes', 'toCss', 'fromCss', 'withPhoneMarks', 'regionUnder', 'roundedPage']) own[name] = shell[name]
  const call = <T = unknown>(name: string, ...args: unknown[]): T => shell[name]!.call(fake.self, ...args) as T
  const shownAt = (id: string) => pages.get(id)!.show.mock.lastCall?.[0]
  const select = (id: string) => run({ type: 'tab/select', id })
  return { other, phone, pages, call, shownAt, select, run, zoom, own, self: fake.self, state: () => state }
}

describe('« Aperçu mobile » in the window', () => {
  it('gives the page of the tab on screen the room of a phone, and a second press gives it the whole card back', () => {
    const w = twoTabs()
    w.call('togglePhonePreview')
    expect(w.shownAt(w.phone)).toEqual(PHONE)
    w.call('togglePhonePreview')
    expect(w.shownAt(w.phone)).toEqual(STAGE)
  })

  it('takes the phone chosen in the bar, turns it and rounds its corners, for a tab in preview only', () => {
    const w = twoTabs()
    w.call('setPhonePreview', w.phone, { device: 'iphone-se', landscape: false })
    w.call('togglePhonePreview', w.phone)
    expect(w.shownAt(w.phone)).toEqual(PHONE)
    w.call('setPhonePreview', w.phone, { device: 'iphone-se', landscape: true })
    expect(w.shownAt(w.phone)).toMatchObject({ width: 667, height: 375 })
    expect(w.pages.get(w.phone)!.show.mock.lastCall?.[1]).toBe(40)
  })

  it('narrows no other tab', () => {
    const w = twoTabs()
    w.call('togglePhonePreview', w.phone)
    w.select(w.other)
    w.call('layout')
    expect(w.shownAt(w.other)).toEqual(STAGE)
    w.select(w.phone)
    w.call('layout')
    expect(w.shownAt(w.phone)).toEqual(PHONE)
  })

  // ⌘W on a pinned tab keeps the tab in the state and drops its page only: the purge of the closed tabs does not see it.
  it('ends with a pinned tab that is closed: opened again, it is at full size', () => {
    const w = twoTabs()
    w.run({ type: 'tab/pin', id: w.phone })
    w.select(w.phone)
    w.call('togglePhonePreview', w.phone)
    expect(w.shownAt(w.phone)).toEqual(PHONE)
    Object.assign(w.own['store'] as object, { dispatch: w.run })
    w.own['destroyPage'] = (id: string) => void w.pages.delete(id)
    w.call('dispatch', { type: 'tab/close', id: w.phone })
    expect(w.state().tabs.some((t) => t.id === w.phone)).toBe(true)
    const again = { show: vi.fn(), raise: vi.fn(), hide: vi.fn(), capture: vi.fn(async () => Buffer.alloc(0)), focus: vi.fn() }
    w.pages.set(w.phone, again)
    w.select(w.phone)
    w.call('layout')
    expect(again.show.mock.lastCall?.[0]).toEqual(STAGE)
  })

  // The mention « Aperçu mobile » and its way out are drawn from the snapshot: the toggle publishes one, and the snapshot carries the mark.
  it('publishes a snapshot that says which tab is in the preview', () => {
    const w = twoTabs()
    w.call('togglePhonePreview', w.phone)
    expect(w.own['publish']).toHaveBeenCalled()
    const info = { loading: false, audible: false, muted: false, awake: true }
    Object.assign(w.own, { mediaPlayers: [], toast: null, find: null, runtimeOfGroup: () => ({ tabs: { [w.phone]: info } }), isWindowLocked: () => false, isPrivate: () => true })
    for (const name of ['withBackCloses', 'withReloadAt', 'withReloadMarks']) w.own[name] = (runtime: unknown) => runtime
    expect(w.call<{ runtime: RuntimeState }>('snapshot').runtime.tabs[w.phone]).toEqual({ ...info, phonePreview: { zoom: 1 } })
  })

  it('refuses a tab that does not exist: nothing is kept for it', () => {
    const w = twoTabs()
    w.call('togglePhonePreview', 'no-such-tab')
    expect((w.own['phoneTabs'] as Set<string>).size).toBe(0)
    expect(w.pages.get(w.phone)!.show).not.toHaveBeenCalled()
  })

  it('narrows its own pane only in a split view, and a capture is measured in that pane', async () => {
    const w = twoTabs()
    w.run({ type: 'split/create', tabId: w.phone, withTabId: w.other })
    w.run({ type: 'tab/select', id: w.phone })
    w.call('layout')
    const whole = { phone: w.shownAt(w.phone)!, other: w.shownAt(w.other)! }
    w.call('togglePhonePreview', w.phone)
    expect(w.shownAt(w.phone)!.width).toBe(390)
    expect(w.shownAt(w.other)).toEqual(whole.other)
    const at = w.shownAt(w.phone)!
    await w.call<Promise<unknown>>('captureRegion', { x: at.x + 10, y: at.y + 20, width: 100, height: 50 })
    expect(w.pages.get(w.phone)!.capture).toHaveBeenCalledWith(false, { x: 10, y: 20, width: 100, height: 50 })
  })

  it('keeps the width a zoomed page asks for', () => {
    const w = twoTabs()
    w.zoom.of = 1.5
    w.call('togglePhonePreview')
    expect(w.shownAt(w.phone)).toMatchObject({ width: 585, height: 852 })
  })

  // A page with no host keeps its zoom in memory: no change of the state lays the window out again, so the command does.
  it('places the phone again when a tab with no site to keep the zoom for is zoomed', async () => {
    const w = twoTabs()
    w.run({ type: 'tab/open', url: 'about:blank' })
    const blank = activeTab(w.state())!.id
    w.pages.set(blank, { show: vi.fn(), raise: vi.fn(), hide: vi.fn(), capture: vi.fn(async () => Buffer.alloc(0)), focus: vi.fn(), viewerZoom: vi.fn(async () => false) } as never)
    w.own['volatileZoom'] = new Map<string, number>()
    w.own['applyBoost'] = () => void (w.zoom.of = 1.5)
    for (const name of ['zoom', 'zoomPage']) w.own[name] = methodsOf(Browser.prototype)[name]
    w.call('togglePhonePreview', blank)
    const publish = w.own['publish'] as ReturnType<typeof vi.fn>
    publish.mockClear()
    w.call('zoom', 1)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(w.shownAt(blank)).toMatchObject({ width: 585 })
    // The note beside the phone is told the new width.
    expect(publish).toHaveBeenCalledOnce()
  })

  // « Fenêtre à taille arrondie »: the pages are laid at a rounded size, which follows their zoom.
  it('lays the page of the window at a rounded size', () => {
    const w = twoTabs()
    w.run({ type: 'settings/update', patch: { roundedWindow: true } })
    w.zoom.of = 1.25
    w.call('layout')
    expect(w.shownAt(w.phone)).toEqual({ x: 400, y: 62, width: 1000, height: 875 })
  })

  it('places a rounded page again when a tab with no site to keep the zoom for is zoomed', async () => {
    const w = twoTabs()
    w.run({ type: 'settings/update', patch: { roundedWindow: true } })
    w.run({ type: 'tab/open', url: 'about:blank' })
    const blank = activeTab(w.state())!.id
    w.pages.set(blank, { show: vi.fn(), raise: vi.fn(), hide: vi.fn(), capture: vi.fn(async () => Buffer.alloc(0)), focus: vi.fn(), viewerZoom: vi.fn(async () => false) } as never)
    w.own['volatileZoom'] = new Map<string, number>()
    w.own['applyBoost'] = () => void (w.zoom.of = 1.25)
    for (const name of ['zoom', 'zoomPage', 'roundedPage']) w.own[name] = methodsOf(Browser.prototype)[name]
    w.call('zoom', 1)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(w.shownAt(blank)).toMatchObject({ width: 1000, height: 875 })
  })

  it('rounds each pane of a split view', () => {
    const w = twoTabs()
    w.run({ type: 'settings/update', patch: { roundedWindow: true } })
    w.run({ type: 'split/create', tabId: w.phone, withTabId: w.other })
    w.run({ type: 'tab/select', id: w.phone })
    w.call('layout')
    for (const id of [w.phone, w.other]) expect(w.shownAt(id)).toMatchObject({ width: 400, height: 800 })
  })

  // The bands are drawn by the interface: it is told when they appear, and when they go.
  it('publishes the rooms of the rounded pages once the window is laid out', async () => {
    const w = twoTabs()
    const publish = w.own['publish'] as ReturnType<typeof vi.fn>
    w.run({ type: 'settings/update', patch: { roundedWindow: true } })
    w.zoom.of = 1.25
    w.call('layout')
    await Promise.resolve()
    expect((w.self as unknown as { roundedRooms: unknown }).roundedRooms).toEqual([{ room: STAGE, page: { x: 400, y: 62, width: 1000, height: 875 } }])
    expect(publish).toHaveBeenCalledOnce()
    w.call('layout')
    await Promise.resolve()
    expect(publish).toHaveBeenCalledOnce()
    w.run({ type: 'settings/update', patch: { roundedWindow: false } })
    w.call('layout')
    await Promise.resolve()
    expect((w.self as unknown as { roundedRooms: unknown }).roundedRooms).toEqual([])
    expect(publish).toHaveBeenCalledTimes(2)
  })

  it('checks the entry of the View menu for the tab on screen only', () => {
    const w = twoTabs()
    w.own['runtime'] = { tabs: {} }
    w.own['syncedSplits'] = new Set<string>()
    w.own['find'] = null
    for (const name of ['sidebarFact', 'translateFact', 'callsFact', 'backCloses']) w.own[name] = () => (name === 'backCloses' ? false : {})
    w.call('togglePhonePreview', w.phone)
    expect(w.call<{ phonePreview?: true }>('menuFacts').phonePreview).toBe(true)
    w.select(w.other)
    expect(w.call<{ phonePreview?: true }>('menuFacts').phonePreview).toBeUndefined()
  })

  it('marks the tab in what the interface is given, with the zoom of its page, and only that one', () => {
    const w = twoTabs()
    w.zoom.of = 1.5
    w.call('togglePhonePreview', w.phone)
    const info = { loading: false, audible: false, muted: false, awake: true }
    const marked = w.call<RuntimeState>('withPhoneMarks', { canGoBack: false, canGoForward: false, tabs: { [w.phone]: info, [w.other]: info } })
    expect(marked.tabs[w.phone]).toEqual({ ...info, phonePreview: { zoom: 1.5 } })
    expect(marked.tabs[w.other]).toEqual(info)
  })

  it('forgets a closed tab: one brought back under the same id is at full size', () => {
    const w = twoTabs()
    w.call('togglePhonePreview', w.phone)
    w.run({ type: 'tab/archive', id: w.phone })
    w.call('sync')
    expect((w.own['phoneTabs'] as Set<string>).has(w.phone)).toBe(false)
  })
})
