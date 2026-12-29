// The tab of an empty window a page opened and holds (PageEvents.openScriptWindow): the page of that tab is made of the window itself, nothing is
// loaded into it, and it is not taken for an abandoned empty tab. The real methods of the shell run over the real state of the sidebar.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import type { OpenedWindow, PageEvents } from '../engine/types'
import { fakeBrowser, methodsOf, type FakeBrowser } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

/**
 * The shell on a page at a shop, with an engine that takes (or not) the window it is handed. `current` tells whether the page the events come
 * from is still the tab's page; `onDispatch` runs after each change of the state, as the windows of the shell do.
 */
function shopTab(takes = true, { current = () => true, onDispatch }: { current?: () => boolean; onDispatch?: (fake: FakeBrowser) => void } = {}) {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  let state: SidebarState = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://boutique.example/' }, ctx)
  const opener = state.tabs.at(-1)!
  const window: { taken: boolean } = { taken: false }
  const loadURL = vi.fn()
  const createPage = vi.fn((opts: { adopt?: OpenedWindow }) => {
    if (opts.adopt === window && takes) window.taken = true
    return { loadURL, restoreHistory: () => false, watchKeys: () => undefined }
  })
  const applyFromTab = vi.fn((_id: string, _url: string, _byPage: boolean, open: () => void) => open())
  const fake = fakeBrowser({
    store: { get: () => state },
    dispatch: (action: Action) => {
      state = reduce(state, action, ctx)
      onDispatch?.(fake)
    },
    isPrivate: () => false,
    options: { windowId: 'main' },
    engine: { createPage, activatePage: () => undefined },
    opening: null,
    creating: new Set(),
    pages: new Map(),
    pageSession: new Map(),
    pageAutoplay: new Map(),
    privatePages: new Set(),
    pageContainer: new Map(),
    idleSince: new Map(),
    carriedHistory: new Map(),
    runtime: { tabs: {} },
    reopened: { take: () => undefined },
    leader: { slept: { take: () => undefined } },
    internalPages: { reconcile: () => undefined },
    blankTabs: { applyFromTab },
    openedBy: (_who: string, open: () => void) => open(),
    treeParent: () => ({}),
    containerKeyOf: () => '',
    sessionKeyOf: () => 'default',
    guardPage: () => undefined,
    noteProfileUsed: () => undefined,
    pageEvents: shell['pageEvents'],
    tabNow: shell['tabNow'],
    inheritedContainer: shell['inheritedContainer'],
    openTabFromPage: shell['openTabFromPage'],
    openScriptWindow: shell['openScriptWindow'],
    openTabOfWindow: shell['openTabOfWindow'],
    ensurePageOf: shell['ensurePageOf'],
    ensurePage: shell['ensurePage']
  })
  const events = shell['pageEvents']!.call(fake.self, opener, current) as PageEvents
  return { events, window: window as OpenedWindow, createPage, loadURL, applyFromTab, fake, state: () => state, opener }
}

describe('the tab of an empty window a page holds', () => {
  it('is made at once of that window, behind too, and nothing is loaded into it', () => {
    for (const disposition of ['foreground', 'background'] as const) {
      const w = shopTab()
      w.events.openScriptWindow!(w.window, disposition)
      expect(w.state().tabs.at(-1)).toMatchObject({ url: 'about:blank', spaceId: w.opener.spaceId })
      expect(w.createPage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: w.state().tabs.at(-1)!.id, adopt: w.window }), expect.anything())
      expect(w.loadURL).not.toHaveBeenCalled()
      expect((w.fake.self['runtime'] as { tabs: Record<string, { loading: boolean }> }).tabs[w.state().tabs.at(-1)!.id]!.loading).toBe(false)
    }
  })

  it('is not handed to the watch of abandoned empty tabs, which would close it before the page writes its address', () => {
    const w = shopTab()
    w.events.openScriptWindow!(w.window, 'foreground')
    expect(w.applyFromTab).not.toHaveBeenCalled()
  })

  it('loads its address when the engine did not take the window, and leaves nothing waiting for the next tab', () => {
    const w = shopTab(false)
    w.events.openScriptWindow!(w.window, 'foreground')
    expect(w.loadURL).toHaveBeenCalledExactlyOnceWith('about:blank')
    expect(w.fake.self['opening']).toBeNull()
  })

  it('is not made for a page that is no longer the one of its tab', () => {
    const w = shopTab(true, { current: () => false })
    const tabs = w.state().tabs.length
    w.events.openScriptWindow!(w.window, 'foreground')
    expect(w.state().tabs).toHaveLength(tabs)
    expect(w.createPage).not.toHaveBeenCalled()
  })

  it('does not hand the window to a tab that was already there and gets its page while the new one is made', () => {
    let woken = false
    const w = shopTab(true, {
      onDispatch: (fake) => {
        if (woken) return
        woken = true
        shell['ensurePage']!.call(fake.self, w.opener)
      }
    })
    w.events.openScriptWindow!(w.window, 'foreground')
    expect(w.createPage).toHaveBeenCalledTimes(2)
    expect(w.createPage.mock.calls[0]![0]).toMatchObject({ id: w.opener.id })
    expect(w.createPage.mock.calls[0]![0]).not.toHaveProperty('adopt')
    expect(w.createPage.mock.calls[1]![0]).toMatchObject({ id: w.state().tabs.at(-1)!.id, adopt: w.window })
  })

  it('leaves nothing waiting for the next tab when the tab cannot be made', () => {
    const w = shopTab(true, {
      onDispatch: () => {
        throw new Error('no room')
      }
    })
    expect(() => w.events.openScriptWindow!(w.window, 'foreground')).toThrow('no room')
    expect(w.fake.self['opening']).toBeNull()
  })
})
