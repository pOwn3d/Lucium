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
    engine: { createPage: () => ({ loadURL, restoreHistory: () => false, watchKeys: () => undefined }) },
    littleOpener: null,
    opening: null,
    posting: null,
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
    ensurePage: shell['ensurePage']
  })
  const events = shell['pageEvents']!.call(fake.self, opener, () => true) as PageEvents
  return { events, loadURL, state: () => state }
}

describe('the tab of a form sent to a new tab', () => {
  it.each(['foreground', 'background', 'peek'] as const)('is made and loaded with the form (%s)', (disposition) => {
    const r = rig()
    r.events.openWindow('https://banque.example/releve', disposition, true, 'foreground-tab', '', post)
    expect(r.state().tabs.at(-1)!.url).toBe('https://banque.example/releve')
    expect(r.loadURL).toHaveBeenCalledExactlyOnceWith('https://banque.example/releve', post)
  })
})
