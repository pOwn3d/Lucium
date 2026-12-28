// Where the shell writes the Back / Forward lists kept across a relaunch, where it gives them back and where it forgets them. The real methods of
// the class Browser on a stand-in (browser-fake.test-support.ts); the store itself is tested in ../tab-history-store.test.ts.

import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { initTabHistory, tabHistory } from '../tab-history-store'
import { SleptHistory } from './slept-history'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { syncHost } from './sync-host.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  return new Proxy({} as Record<string, unknown>, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const A = 'https://a.example/'
const C = 'https://c.example/'
const pages = { entries: [{ url: A, title: 'A' }, { url: C, title: 'C' }], index: 1 }

let dir: string
let path: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lucium-tab-history-wiring-'))
  path = join(dir, 'tab-history.json')
  initTabHistory(path)
})
afterEach(() => {
  vi.restoreAllMocks()
  initTabHistory(null)
  rmSync(dir, { recursive: true, force: true })
})

const ctx = { now: 1, newId: (() => { let n = 0; return () => `mine${++n}` })() }
const base = reduce(createInitialState(ctx), { type: 'tab/open', url: C }, ctx)
const tab = base.tabs.find((t) => t.url === C)!

function windowWith(options: { state?: SidebarState; isPrivate?: boolean; isGuest?: boolean; page?: boolean; own?: Record<string, unknown> } = {}) {
  const state = options.state ?? base
  const made: Array<Record<string, unknown>> = []
  const live = { destroy: vi.fn(), navigationEntries: () => pages, showsError: () => false }
  const newPage = () => {
    const fresh = { loadURL: vi.fn(), restoreHistory: vi.fn(() => false), restoreClosedHistory: vi.fn(() => Promise.resolve()), watchKeys: vi.fn(), navigationEntries: () => ({ entries: [], index: -1 }) }
    made.push(fresh)
    return fresh
  }
  const fake = fakeBrowser({
    slept: new SleptHistory(),
    pages: new Map(options.page === false ? [] : [[tab.id, live]]),
    pageSession: new Map(),
    privatePages: new Set(),
    pageContainer: new Map(),
    pageAutoplay: new Map(),
    carriedHistory: new Map(),
    creating: new Set(),
    opening: null,
    idleSince: new Map(),
    frozen: new Set(),
    committed: new Set(),
    fullscreenTab: null,
    runtime: { tabs: {} },
    cycleWatching: false,
    store: { get: () => state, dispatch: vi.fn() },
    options: {},
    engine: { createPage: newPage },
    reopened: { take: () => undefined },
    isPrivate: () => options.isPrivate === true,
    isGuest: () => options.isGuest === true,
    containerKeyOf: () => '',
    pageEvents: () => ({}),
    saveTabHistory: shell['saveTabHistory'],
    destroyPage: shell['destroyPage'],
    dropPageState: shell['dropPageState'],
    sessionKeyOf: shell['sessionKeyOf'],
    restoreHistory: shell['restoreHistory'],
    ...options.own
  })
  fake.self['leader'] = fake.self
  const call = (name: string, ...args: unknown[]) => shell[name]!.call(fake.self, ...args)
  return { made, call, fake }
}

const written = () => {
  tabHistory().flush()
  return existsSync(path) ? readFileSync(path, 'utf8') : ''
}
const relaunch = () => (written(), initTabHistory(path))
/** A file of a last run that holds the list of the tab. */
const lastRun = () => {
  windowWith().call('saveTabHistory', tab.id)
  relaunch()
}

describe('the lists written by the shell', () => {
  it('are written at a navigation of the page, and given to the page of the tab at the next launch', () => {
    const { call } = windowWith({ own: { handlePageUpdate: shell['handlePageUpdate'], applySiteMute: () => false, autoplayRebuildWanted: () => false } })
    call('onPageUpdate', tab.id, { url: C })
    relaunch()
    const next = windowWith({ page: false })
    next.call('ensurePage', tab)
    expect(next.made[0]!['restoreClosedHistory']).toHaveBeenCalledWith(pages.entries, pages.index)
    expect(next.made[0]!['loadURL']).not.toHaveBeenCalled()
  })

  it.each([
    ['a private window', { isPrivate: true }],
    ['a guest window', { isGuest: true }],
    ['a private tab', { state: { ...base, tabs: base.tabs.map((t) => ({ ...t, private: true })) } }],
    ['a profile that keeps no history', { state: { ...base, settings: { ...base.settings, historyOff: true } } }]
  ])('are never written for %s', (_name, options) => {
    windowWith(options).call('saveTabHistory', tab.id)
    expect(written()).toBe('')
  })

  it('stay when the page is let go for a sleep, and go when it ends for good', () => {
    windowWith().call('destroyPage', tab.id, true)
    expect(written()).toContain(A)
    windowWith().call('destroyPage', tab.id)
    expect(written()).not.toContain(A)
  })

  it('are not touched by a private window that ends a page', () => {
    windowWith().call('saveTabHistory', tab.id)
    windowWith({ isPrivate: true }).call('destroyPage', tab.id)
    expect(written()).toContain(A)
  })

  it('give a tab closed before being opened since the launch its list in the archive', () => {
    lastRun()
    const state = { ...base, settings: { ...base.settings, reopenHistory: true } }
    const { call } = windowWith({ state, page: false, own: { ownerOf: () => undefined } })
    const context = call('closedHistoryCtx', state) as { closedHistory(id: string): unknown }
    expect(context.closedHistory(tab.id)).toEqual(pages)
  })

  it('are forgotten with the history of the profile', () => {
    windowWith().call('saveTabHistory', tab.id)
    windowWith().call('forgetClosedPages', 'default')
    expect(written()).not.toContain(A)
  })

  it('lose the addresses of a span of history that is erased', () => {
    windowWith().call('saveTabHistory', tab.id)
    const log = { between: () => [{ url: A }], removeBetween: () => 1 }
    windowWith({ own: { history: { of: () => log }, dispatch: vi.fn() } }).call('forgetHistoryRange', 'hour', 'default')
    expect(written()).not.toContain(A)
  })

  it('are pruned by a normal window when their tab is gone, never by a private one', () => {
    windowWith().call('saveTabHistory', tab.id)
    const sync = (own: Record<string, unknown>) => {
      const host = syncHost(['https://journal.example/'], undefined, { slept: new SleptHistory(), phoneTabs: new Set(), phoneChoices: new Map(), ...own })
      const state = host.state()
      host.fake.self['store'] = { get: () => state, root: () => ({ get: () => state }) }
      host.fake.self['leader'] = host.fake.self
      shell['sync']!.call(host.fake.self)
    }
    sync({ isPrivate: () => true })
    expect(written()).toContain(A)
    sync({})
    expect(written()).not.toContain(A)
  })
})
