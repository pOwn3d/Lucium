// The events of tabs, windows and webNavigation the library never sends (emitSilentEvents, windowFocusOf). The REAL electron-chrome-extensions runs on windows and
// tabs that are plain objects: there is no Electron process. Not checked here: that a real Electron emits the events of a page and of a window these listen to.

import { EventEmitter } from 'node:events'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ElectronChromeExtensions } from 'electron-chrome-extensions'
import { ActiveTabGrants } from '@shared/extension-access'
import { BOUNDS_SETTLED_MS, emitSilentEvents, keepWindowDetailsFresh, restrictLibraryApis, windowFocusOf, type EceRouter, type NavigationFrame } from './ece-router'

const held = vi.hoisted(() => ({ library: undefined as unknown }))
vi.mock('electron', async () => (await import('../profile-made.test-support')).profileElectron())

const ME = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'

class FakeWindow extends EventEmitter {
  bounds = { x: 0, y: 0, width: 900, height: 700 }
  constructor(readonly id: number) {
    super()
  }
  isDestroyed(): boolean {
    return false
  }
  isFocused(): boolean {
    return false
  }
  getBounds() {
    return { ...this.bounds }
  }
  getPosition(): number[] {
    return [this.bounds.x, this.bounds.y]
  }
  getSize(): number[] {
    return [this.bounds.width, this.bounds.height]
  }
  isMaximized(): boolean {
    return false
  }
  isMinimized(): boolean {
    return false
  }
  isFullScreen(): boolean {
    return false
  }
  isAlwaysOnTop(): boolean {
    return false
  }
}

class FakeTab extends EventEmitter {
  zoom = 1
  favicon: string | undefined
  /** What the page shows now; absent: the address and title every tab starts with. */
  address: string | undefined
  heading: string | undefined
  constructor(
    readonly id: number,
    readonly session: unknown
  ) {
    super()
  }
  isDestroyed(): boolean {
    return false
  }
  isCurrentlyAudible(): boolean {
    return false
  }
  isLoadingMainFrame(): boolean {
    return false
  }
  getTitle(): string {
    return this.heading ?? `Tab ${this.id}`
  }
  getURL(): string {
    return this.address ?? `https://site-${this.id}.example/`
  }
  getType(): string {
    return 'webview'
  }
  getZoomFactor(): number {
    return this.zoom
  }
  setZoomFactor(factor: number): void {
    this.zoom = factor
  }
  get audioMuted(): boolean {
    return false
  }
}

let Library: new (options: Record<string, unknown>) => ElectronChromeExtensions
const tabsById = new Map<number, FakeTab>()

beforeAll(async () => {
  const support = await import('../profile-made.test-support')
  Library = support.realLibrary()
  for (const [routingId, frame] of Object.entries(FRAMES)) support.libraryFrames.set(Number(routingId), frame)
  held.library = Library
})
afterAll(() => {
  delete (process.versions as Record<string, unknown>)['electron']
})
beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const main: NavigationFrame = { frameTreeNodeId: 1, top: null, parent: null }
main.top = main
const child: NavigationFrame = { frameTreeNodeId: 5, top: main, parent: main }
/** By the routing id of the events below. */
const FRAMES: Record<number, NavigationFrame> = { 1: main, 5: child }

async function profile(manifest: unknown = { permissions: ['tabs', 'webNavigation'] }) {
  const { libraryContents } = await import('../profile-made.test-support')
  const session = Object.assign(new EventEmitter(), {
    serviceWorkers: new EventEmitter(),
    protocol: { isProtocolHandled: () => false, handle() {} },
    getPreloads: () => [],
    setPreloads() {},
    getExtension: () => undefined,
    getAllExtensions: () => [],
    isPersistent: () => true,
    cookies: new EventEmitter()
  })
  const extensions = new Library({ license: 'GPL-3.0', session, createTab: async () => Promise.reject(new Error('unused')) })
  const router = (extensions as unknown as { ctx: { router: EceRouter } }).ctx.router
  const sent: Array<[string, ...unknown[]]> = []
  router.sendEvent = (_id, name, ...args) => void sent.push([name, ...args])
  restrictLibraryApis(router, {
    grants: new ActiveTabGrants(),
    tabUrl: (tab) => tabsById.get(tab)?.getURL(),
    manifestOf: () => manifest,
    extensionIds: () => [ME],
    activated: () => {},
    fromInterface: () => false
  })
  const silent = emitSilentEvents(extensions, router, { frameOf: (_processId, routingId) => FRAMES[routingId] })
  const focus = windowFocusOf(extensions)
  const window = new FakeWindow(11)
  const other = new FakeWindow(12)
  const open = (into: FakeWindow = window): FakeTab => {
    const tab = new FakeTab(101 + tabsById.size, session)
    tabsById.set(tab.id, tab)
    libraryContents.set(tab.id, tab as never)
    extensions.addTab(tab as never, into as never)
    return tab
  }
  const named = (name: string): unknown[] => sent.filter(([event]) => event === name).map(([, first]) => first)
  return { extensions, sent, named, open, window, other, silent, focus }
}

describe('tabs.onHighlighted', () => {
  it('follows tabs.onActivated with the tab on show and its window', async () => {
    const p = await profile()
    p.open()
    const second = p.open()
    p.sent.length = 0
    p.extensions.selectTab(tabsById.get(second.id - 1) as never)
    expect(p.sent.map(([name]) => name)).toEqual(['tabs.onActivated', 'tabs.onHighlighted'])
    expect(p.named('tabs.onHighlighted')).toEqual([{ windowId: 11, tabIds: [second.id - 1] }])
  })
})

describe('tabs.onZoomChange', () => {
  it('is told when the application sets a zoom, once, with the factor before and after', async () => {
    const p = await profile()
    const tab = p.open()
    tab.setZoomFactor(1.25)
    tab.setZoomFactor(1.25)
    expect(p.named('tabs.onZoomChange')).toEqual([{ tabId: tab.id, oldZoomFactor: 1, newZoomFactor: 1.25, zoomSettings: { mode: 'automatic', scope: 'per-origin', defaultZoomFactor: 1 } }])
  })

  it('is told for a zoom set without the application, when asked to look and after a navigation', async () => {
    const p = await profile()
    const tab = p.open()
    tab.zoom = 2
    p.silent.zoomMayHaveChanged()
    tab.zoom = 0.5
    tab.emit('did-navigate')
    expect(p.named('tabs.onZoomChange').map((told) => (told as { newZoomFactor: number }).newZoomFactor)).toEqual([2, 0.5])
  })
})

describe('windows.onBoundsChanged', () => {
  const widths = (p: Awaited<ReturnType<typeof profile>>): number[] => p.named('windows.onBoundsChanged').map((told) => (told as { width: number }).width)

  it('is told once the window holds still, for a move or a size set by a program', async () => {
    const p = await profile()
    p.open()
    for (const width of [800, 700, 600]) {
      p.window.bounds.width = width
      p.window.emit('resize')
    }
    vi.advanceTimersByTime(BOUNDS_SETTLED_MS - 1)
    expect(widths(p)).toEqual([])
    vi.advanceTimersByTime(1)
    expect(widths(p)).toEqual([600])
    p.window.bounds.x = 40
    p.window.emit('move')
    vi.advanceTimersByTime(BOUNDS_SETTLED_MS)
    expect(widths(p)).toEqual([600, 600])
  })

  it('is not told twice for one place, nor for a window that did not change', async () => {
    const p = await profile()
    p.open()
    p.window.emit('move')
    vi.advanceTimersByTime(BOUNDS_SETTLED_MS)
    expect(widths(p)).toEqual([])
    p.window.bounds.width = 500
    p.window.emit('resize')
    p.window.emit('resized')
    vi.advanceTimersByTime(BOUNDS_SETTLED_MS)
    expect(widths(p)).toEqual([500])
  })
})

describe('windows.onFocusChanged', () => {
  it('says no window when the application is left, and the window again on the way back', async () => {
    const p = await profile()
    p.open()
    p.open(p.other)
    p.sent.length = 0
    p.focus.follow(-1)
    p.focus.follow(-1)
    p.focus.follow(11)
    p.focus.follow(-1)
    p.window.emit('focus')
    p.focus.follow(11)
    p.focus.follow(12)
    expect(p.named('windows.onFocusChanged')).toEqual([-1, 11, -1, 11, 12])
  })

  it('says nothing to a profile that has no window', async () => {
    const p = await profile()
    p.focus.follow(-1)
    expect(p.sent).toEqual([])
  })
})

describe('webNavigation.onReferenceFragmentUpdated', () => {
  const committed = (tab: FakeTab, url: string, routingId = 1): void => void tab.emit('did-frame-navigate', {}, url, 200, 'OK', routingId === 1, 9, routingId)
  const inPage = (tab: FakeTab, url: string, routingId = 1): void => void tab.emit('did-navigate-in-page', {}, url, routingId === 1, 9, routingId)
  const names = (p: Awaited<ReturnType<typeof profile>>): string[] => p.sent.map(([name]) => name).filter((name) => /History|Fragment/.test(name))

  it('replaces onHistoryStateUpdated when only the fragment changed, frame by frame', async () => {
    const p = await profile()
    const tab = p.open()
    committed(tab, 'https://a.example/page')
    committed(tab, 'https://a.example/inner', 5)
    inPage(tab, 'https://a.example/page#one')
    inPage(tab, 'https://a.example/page#two')
    inPage(tab, 'https://a.example/other')
    inPage(tab, 'https://a.example/other')
    inPage(tab, 'https://a.example/inner#x', 5)
    expect(names(p)).toEqual(['webNavigation.onReferenceFragmentUpdated', 'webNavigation.onReferenceFragmentUpdated', 'webNavigation.onHistoryStateUpdated', 'webNavigation.onHistoryStateUpdated', 'webNavigation.onReferenceFragmentUpdated'])
    expect(p.named('webNavigation.onReferenceFragmentUpdated')[0]).toMatchObject({ tabId: tab.id, url: 'https://a.example/page#one', frameId: 0 })
  })
})

describe('webNavigation.onErrorOccurred', () => {
  const URL_ = 'https://gone.example/'
  const provisional = (tab: FakeTab, code: number, description: string, routingId = 1): void => void tab.emit('did-fail-provisional-load', {}, code, description, URL_, routingId === 1, 9, routingId)
  const plain = (tab: FakeTab, code: number, description: string, routingId = 1): void => void tab.emit('did-fail-load', {}, code, description, URL_, routingId === 1, 9, routingId)

  it('is told once for an error page, with the name of the error', async () => {
    const p = await profile()
    const tab = p.open()
    provisional(tab, -105, 'ERR_NAME_NOT_RESOLVED')
    plain(tab, -105, 'ERR_NAME_NOT_RESOLVED')
    expect(p.named('webNavigation.onErrorOccurred')).toEqual([expect.objectContaining({ tabId: tab.id, url: URL_, frameId: 0, parentFrameId: -1, error: 'net::ERR_NAME_NOT_RESOLVED' })])
  })

  it('is told for a document that fails after it was committed, and for a frame inside the page', async () => {
    const p = await profile()
    const tab = p.open()
    plain(tab, -3, '')
    provisional(tab, -102, 'ERR_CONNECTION_REFUSED', 5)
    expect(p.named('webNavigation.onErrorOccurred')).toMatchObject([
      { frameId: 0, error: 'net::ERR_ABORTED' },
      { frameId: 5, parentFrameId: 0, frameType: 'sub_frame', error: 'net::ERR_CONNECTION_REFUSED' }
    ])
  })

  it('is not told to an extension without webNavigation', async () => {
    const p = await profile({ permissions: ['tabs'] })
    const tab = p.open()
    provisional(tab, -105, 'ERR_NAME_NOT_RESOLVED')
    expect(p.named('webNavigation.onErrorOccurred')).toEqual([])
  })
})

describe('windows.getAll', () => {
  type Library = { api: { tabs: { onUpdated(tabId: number): void }; windows: { getAll(event: unknown): Array<{ tabs: Array<{ url?: string; title?: string }> }>; onBoundsChanged(windowId: number): void } } }

  it('tells the address and title a tab has now, not those it had when the window was last measured', async () => {
    const p = await profile()
    keepWindowDetailsFresh(p.extensions)
    const library = p.extensions as unknown as Library
    const tab = p.open()
    // A tab just opened, before its first page, and a window measured at that moment.
    tab.address = ''
    tab.heading = ''
    library.api.tabs.onUpdated(tab.id)
    library.api.windows.onBoundsChanged(p.window.id)
    // The page arrives.
    tab.address = 'https://arrived.example/'
    tab.heading = 'Arrived'
    library.api.tabs.onUpdated(tab.id)
    const [window] = library.api.windows.getAll({})
    expect(window!.tabs.map(({ url, title }) => ({ url, title }))).toEqual([{ url: 'https://arrived.example/', title: 'Arrived' }])
  })
})
