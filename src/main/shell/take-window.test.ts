// The shell takes the window Chromium made for a link (PageEvents.takeWindow): only where the address becomes a tab of the session of the page.
// The real methods of the shell run over the real state of the sidebar.

import { describe, expect, it, vi } from 'vitest'
import { activeTab, createInitialState, reduce, type Action } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import type { OpenedWindow, PageEvents } from '../engine/types'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const BOUNDS = { x: 0, y: 0, width: 1200, height: 800 }
const request = (url: string, disposition: 'foreground' | 'background' = 'foreground') => ({ url, disposition, chromium: `${disposition}-tab`, features: '' })

function shopTab({ settings = {}, little = false, session = 'profile:default', current = true } = {}) {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  let state: SidebarState = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://boutique.example/' }, ctx)
  state = { ...state, settings: { ...state.settings, ...settings } }
  const opener = state.tabs.at(-1)!
  const window = { taken: false }
  const loadURL = vi.fn()
  const createPage = vi.fn((opts: { id?: string; adopt?: OpenedWindow }) => {
    if (opts.adopt === window) window.taken = true
    // As the extension runtime does: each page it is given is the active one, and the shell selects its tab.
    if (fake.self['quietPages'] !== true) state = reduce(state, { type: 'tab/select', id: opts.id! }, ctx)
    return { loadURL, restoreHistory: () => false, watchKeys: () => undefined }
  })
  const littleOpener = vi.fn()
  const activatePage = vi.fn()
  const fake = fakeBrowser({
    store: { get: () => state },
    dispatch: (action: Action) => void (state = reduce(state, action, ctx)),
    isPrivate: () => false,
    options: { windowId: 'main' },
    engine: { createPage, activatePage },
    quietPages: false,
    containerContext: () => ({ createPage }),
    opening: null,
    creating: new Set(),
    pages: new Map(),
    pageSession: new Map([[opener.id, session]]),
    pageAutoplay: new Map(),
    privatePages: new Set(),
    pageContainer: new Map(),
    idleSince: new Map(),
    carriedHistory: new Map(),
    runtime: { tabs: {} },
    reopened: { take: () => undefined },
    leader: { slept: { take: () => undefined } },
    internalPages: { reconcile: () => undefined },
    blankTabs: { applyFromTab: (_id: string, _url: string, _byPage: boolean, open: () => void) => open() },
    littleOpener: little ? littleOpener : null,
    openedBy: (_who: string, open: () => void) => open(),
    treeParent: () => ({}),
    containerKeyOf: (tab: { container?: string } | undefined) => tab?.container ?? '',
    guardPage: () => undefined,
    noteProfileUsed: () => undefined,
    pageEvents: shell['pageEvents'],
    tabNow: shell['tabNow'],
    inheritedContainer: shell['inheritedContainer'],
    openTabFromPage: shell['openTabFromPage'],
    openTabOfWindow: shell['openTabOfWindow'],
    ensurePageOf: shell['ensurePageOf'],
    takeWindow: shell['takeWindow'],
    destinationOf: shell['destinationOf'],
    sessionKeyOf: shell['sessionKeyOf'],
    preparesOwnSpace: () => false,
    windowBounds: () => BOUNDS,
    ensurePage: shell['ensurePage']
  })
  const events = shell['pageEvents']!.call(fake.self, opener, () => current) as PageEvents
  return { events, window: window as OpenedWindow, createPage, activatePage, loadURL, fake, littleOpener, state: () => state, opener }
}

describe('the tab of a window taken for a link', () => {
  it('is at the address of the link, made of that window at once, and nothing is loaded into it', () => {
    for (const disposition of ['foreground', 'background'] as const) {
      const w = shopTab()
      w.events.takeWindow!(request('https://boutique.example/releve', disposition))!.take(w.window)
      const made = w.state().tabs.at(-1)!
      expect(made).toMatchObject({ url: 'https://boutique.example/releve', spaceId: w.opener.spaceId })
      expect(w.createPage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: made.id, adopt: w.window }), expect.anything())
      expect(w.loadURL).not.toHaveBeenCalled()
      // Chromium is loading it: the row shows it, where an empty window held by a script shows nothing to load.
      expect((w.fake.self['runtime'] as { tabs: Record<string, { loading: boolean }> }).tabs[made.id]!.loading).toBe(true)
    }
  })

  it('stays behind when the links that open a tab do (Settings › Liens), though its page is made at once', () => {
    const behind = shopTab({ settings: { blankLinkBackground: true } })
    behind.events.takeWindow!(request('https://boutique.example/releve'))!.take(behind.window)
    expect(behind.createPage).toHaveBeenCalledOnce()
    expect(activeTab(behind.state())?.id).toBe(behind.opener.id)
    // The runtime took the new page for the active one: it is told which one is.
    expect(behind.activatePage).toHaveBeenCalledExactlyOnceWith(behind.opener.id)
    const front = shopTab()
    front.events.takeWindow!(request('https://boutique.example/releve'))!.take(front.window)
    expect(activeTab(front.state())?.url).toBe('https://boutique.example/releve')
  })

  it('goes to the mini window a link to another site opens, which is made of that very window', () => {
    const w = shopTab({ little: true })
    const taker = w.events.takeWindow!(request('https://banque.example/payer'))!
    expect(taker).toMatchObject({ ownSpace: false })
    const tabs = w.state().tabs.length
    taker.take(w.window)
    expect(w.littleOpener).toHaveBeenCalledExactlyOnceWith('https://banque.example/payer', { spaceId: w.opener.spaceId, from: BOUNDS }, w.window)
    expect(w.state().tabs).toHaveLength(tabs)
    expect(w.createPage).not.toHaveBeenCalled()
    // The same site still becomes a tab, and so does another site with the mini window of links switched off.
    expect(w.events.takeWindow!(request('https://boutique.example/a'))).not.toBeNull()
    const off = shopTab({ little: true, settings: { littleArcNewTabLinks: false } })
    off.events.takeWindow!(request('https://banque.example/'))!.take(off.window)
    expect(off.littleOpener).not.toHaveBeenCalled()
  })

  it('does not go to a mini window when the page is not in the profile the mini window would use', () => {
    for (const session of ['container:bank', 'private:default', 'profile:travail']) {
      expect(shopTab({ little: true, session }).events.takeWindow!(request('https://banque.example/')), session).toBeNull()
    }
  })

  it('is not taken when the address goes to a Glance', () => {
    expect(shopTab({ settings: { peekOnExternalLinks: true } }).events.takeWindow!(request('https://banque.example/'))).toBeNull()
  })

  it('is not taken when a rule sends the address to a container: its session is another one, the address is loaded there', () => {
    const rules = { tabContainers: true, containers: [{ id: 'bank', name: 'Banque', color: 'blue' }], containerRules: [{ host: 'banque.example', containerId: 'bank' }] }
    expect(shopTab({ settings: rules }).events.takeWindow!(request('https://banque.example/'))).toBeNull()
    expect(shopTab({ settings: rules }).events.takeWindow!(request('https://boutique.example/a'))).not.toBeNull()
  })

  it('is not taken when the page was made in another session than a new tab would have', () => {
    expect(shopTab({ session: 'profile:travail' }).events.takeWindow!(request('https://boutique.example/a'))).toBeNull()
  })

  it('is not taken for a page that is no longer the one of its tab', () => {
    expect(shopTab({ current: false }).events.takeWindow!(request('https://boutique.example/a'))).toBeNull()
  })

  it('is made with the autoplay rule of the site it goes to', () => {
    const w = shopTab({ settings: { autoplayPolicy: 'allow', siteAutoplay: { 'video.example': 'block' } } })
    expect(w.events.takeWindow!(request('https://video.example/'))!.autoplay).toBe('block')
  })
})
