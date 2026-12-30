// The tab of a form sent to a new tab: its page is loaded with what the form sent. The real methods of the shell over the real state of the sidebar.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import type { PageEvents } from '../engine/types'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const post = { data: [], headers: 'content-type: application/x-www-form-urlencoded', referrer: { url: 'https://banque.example/', policy: 'default' } }

function rig() {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  let state: SidebarState = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://banque.example/' }, ctx)
  const opener = state.tabs.at(-1)!
  const loadURL = vi.fn()
  const fake = fakeBrowser({
    store: { get: () => state },
    dispatch: (action: Action) => {
      state = reduce(state, action, ctx)
    },
    isPrivate: () => false,
    options: { windowId: 'main' },
    engine: { createPage: () => ({ loadURL, restoreHistory: () => false, watchKeys: () => undefined }), activatePage: () => undefined },
    littleOpener: null,
    opening: null,
    posting: null,
    laterLoads: new Map(),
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
    blankTabs: { applyFromTab: (_id: string, _url: string, _byPage: boolean, open: () => void) => open() },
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
    ensurePageOf: shell['ensurePageOf'],
    ensurePage: shell['ensurePage']
  })
  const events = shell['pageEvents']!.call(fake.self, opener, () => true) as PageEvents
  const show = () => void shell['ensurePage']!.call(fake.self, state.tabs.at(-1)!)
  return { events, loadURL, show, state: () => state }
}

describe('the tab of a form sent to a new tab', () => {
  it.each(['foreground', 'background', 'peek'] as const)('is made and loaded with the form (%s)', (disposition) => {
    const r = rig()
    r.events.openWindow('https://banque.example/releve', disposition, true, 'foreground-tab', '', post)
    expect(r.state().tabs.at(-1)!.url).toBe('https://banque.example/releve')
    expect(r.loadURL).toHaveBeenCalledExactlyOnceWith('https://banque.example/releve', post)
  })
})

// ⌘-click and the middle click: ten links behind are ten tabs, not ten pages loading.
describe('the tab of a link opened behind', () => {
  const from = { referrer: post.referrer }

  it('loads nothing until it is shown, and then says where it comes from', () => {
    const r = rig()
    r.events.openWindow('https://site.example/article', 'background', true, 'background-tab', '', from)
    expect(r.loadURL).not.toHaveBeenCalled()
    r.show()
    expect(r.loadURL).toHaveBeenCalledExactlyOnceWith('https://site.example/article', from)
  })

  it('is loaded at once in front, with where it comes from', () => {
    const r = rig()
    r.events.openWindow('https://site.example/article', 'foreground', true, 'foreground-tab', '', from)
    expect(r.loadURL).toHaveBeenCalledExactlyOnceWith('https://site.example/article', from)
  })
})
