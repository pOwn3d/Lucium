// The task manager is opened by the first window. With windows of their own, the view of that window lists its own tabs only: what the task
// manager is told, and what its buttons do, must still cover the tabs of every window.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import { t } from '@shared/i18n'
import { onlyTabsOf } from '@shared/window-tabs'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', async () => ({ ...(await import('./ipc-fake.test-support')).fakeElectron(), BrowserWindow: { fromWebContents: () => null } }))

const { BrowserResources } = await import('./browser-resources')
const { BrowserActions } = await import('./browser-actions')
const { StateStore, WindowView } = await import('../store')
const { selectionOf } = await import('@shared/window-selection')

const initial = createInitialState({ now: 0, newId: () => 'x' })
const space = initial.spaces[0]!.id
const tab = (id: string, extra: object = {}) => ({ id, spaceId: space, url: `https://${id}.example/`, title: `Titre ${id}`, pinned: false, createdAt: 1, lastActiveAt: 1, ...extra })
const shared = {
  ...initial,
  settings: { ...initial.settings, independentWindows: true },
  tabs: [tab('first'), tab('pinned', { pinned: true }), tab('second', { windowKey: 'window-2' }), tab('second-asleep', { windowKey: 'window-2' })]
}

const page = (pid: number, frames: number[] = []) => ({ processId: () => pid, frameProcessIds: () => frames })
const win = { isDestroyed: () => false }
const methods = methodsOf(BrowserResources.prototype)
const actions = methodsOf(BrowserActions.prototype)

function twoWindows() {
  const done: string[] = []
  const group = new Set<unknown>()
  const make = (key: string, pages: Map<string, unknown>) => {
    const store = { get: () => onlyTabsOf(shared, key), root: () => ({ get: () => shared }) }
    const browser = fakeBrowser({
      store,
      group,
      pages,
      win,
      engine: { popupProcesses: () => [] },
      namesLockedTarget: () => false,
      blankTabs: { applyFromInterface: (action: { type: string }) => done.push(`${key}:${action.type}`) },
      notePlace: () => {},
      dispatchFromInterface: (action: unknown): void => void actions.dispatchFromInterface!.call(browser.self, action)
    })
    group.add(browser.self)
    return browser.self
  }
  const first = make('main', new Map([['first', page(11)]]))
  make('window-2', new Map([['second', page(12, [20])]]))
  return { first, done }
}

describe('the task manager with windows of their own', () => {
  it('names the page of a tab of the second window, with its space, its frames and no sleeping twin', () => {
    const { first } = twoWindows()
    expect([...(methods.pageProcesses!.call(first) as Map<number, string>)]).toEqual([[11, 'Titre first'], [12, 'Titre second']])
    expect((methods.pageTabs!.call(first) as Map<number, { tabId: string }>).get(12)?.tabId).toBe('second')
    expect((methods.sleepingTabs!.call(first) as Array<{ tabId: string }>).map((t) => t.tabId)).toEqual(['pinned', 'second-asleep'])
    // The same count as the statement: every open tab, once.
    expect((methods.pageTabs!.call(first) as Map<number, unknown>).size + (methods.sleepingTabs!.call(first) as unknown[]).length).toBe((methods.resourceTabCounts!.call(first) as { open: number }).open)
    expect((methods.rendererHosts!.call(first) as Map<number, unknown>).get(20)).toEqual([{ kind: 'subframe', tabId: 'second', tabName: 'Titre second' }])
  })

  it('acts itself on a tab it lists, a pinned one included', () => {
    const { first, done } = twoWindows()
    actions.dispatchFromInterface!.call(first, { type: 'tab/close', id: 'pinned' })
    expect(done).toEqual(['main:tab/close'])
  })

  it.each(['tab/close', 'tab/archive', 'tab/select'])('hands « %s » to the window that lists the tab', (type) => {
    const { first, done } = twoWindows()
    actions.dispatchFromInterface!.call(first, { type, id: 'second-asleep' })
    actions.dispatchFromInterface!.call(first, { type, id: 'first' })
    expect(done).toEqual([`window-2:${type}`, `main:${type}`])
  })
})

// « Annuler » after « Fermer l'onglet » in the task manager, over two real window views of one store.
describe('« Annuler » after closing a tab from the task manager', () => {
  function realWindows() {
    const tabs = [tab('first'), tab('a', { windowKey: 'window-2' }), tab('b', { windowKey: 'window-2' }), tab('c', { windowKey: 'window-2' })]
    const root = new StateStore({ ...shared, tabs }, null)
    const siblings = new Set<InstanceType<typeof WindowView>>()
    const group = new Set<unknown>()
    const make = (key: string, primary: boolean) => {
      const store = new WindowView(root, selectionOf(shared), siblings, primary, key)
      const browser = fakeBrowser({
        store,
        group,
        namesLockedTarget: () => false,
        blankTabs: { applyFromInterface: (_action: unknown, apply: () => void) => apply() },
        dispatch: (action: Parameters<typeof store.dispatch>[0]) => store.dispatch(action),
        closeByUser: (action: Parameters<typeof store.dispatch>[0]) => store.dispatch(action),
        notePlace: (id: string): void => void actions.notePlace!.call(browser.self, id),
        restoreInPlace: (id: string): void => void actions.restoreInPlace!.call(browser.self, id),
        dispatchFromInterface: (action: unknown): void => void actions.dispatchFromInterface!.call(browser.self, action)
      })
      group.add(browser.self)
      return { self: browser.self, store }
    }
    return { first: make('main', true), second: make('window-2', false), group }
  }
  const urls = (window: { store: { get: () => { tabs: ReadonlyArray<{ url: string }> } } }) => window.store.get().tabs.map((t) => new URL(t.url).hostname.replace('.example', ''))

  it('puts the tab back in the window it was closed in, at its place', () => {
    const { first, second } = realWindows()
    actions.dispatchFromInterface!.call(first.self, { type: 'tab/archive', id: 'b' })
    expect(urls(second)).toEqual(['a', 'c'])
    actions.dispatchFromInterface!.call(first.self, { type: 'archive/restore', id: 'b', back: true })
    expect(urls(second)).toEqual(['a', 'b', 'c'])
    expect(urls(first)).toEqual(['first'])
  })

  it('hangs the tab under its parent of the tree again', () => {
    const { first, second } = realWindows()
    second.store.dispatch({ type: 'settings/update', patch: { tabTree: true } })
    second.store.dispatch({ type: 'tab/move', id: 'c', toIndex: 1, pinned: false, parentId: 'a' })
    actions.dispatchFromInterface!.call(first.self, { type: 'tab/archive', id: 'c' })
    actions.dispatchFromInterface!.call(first.self, { type: 'archive/restore', id: 'c', back: true })
    const restored = second.store.get().tabs.find((t) => t.url === 'https://c.example/')
    expect(restored?.parentId).toBe('a')
  })

  it('puts a sleeping pinned tab back at its rank among the pinned ones, in its folder', () => {
    const { first, second } = realWindows()
    for (const id of ['a', 'b', 'c']) second.store.dispatch({ type: 'tab/pin', id })
    second.store.dispatch({ type: 'folder/create', name: 'Dossier' })
    const folderId = second.store.get().folders[0]!.id
    second.store.dispatch({ type: 'tab/move', id: 'b', toIndex: 1, pinned: true, folderId })
    const pinned = () => urls({ store: { get: () => ({ tabs: first.store.get().tabs.filter((t) => t.pinned) }) } })
    expect(pinned()).toEqual(['a', 'b', 'c'])
    actions.dispatchFromInterface!.call(first.self, { type: 'tab/remove-pinned', id: 'b' })
    expect(pinned()).toEqual(['a', 'c'])
    actions.dispatchFromInterface!.call(first.self, { type: 'archive/restore', id: 'b', back: true })
    expect(pinned()).toEqual(['a', 'b', 'c'])
    expect(first.store.get().tabs.find((t) => t.url === 'https://b.example/')?.folderId).toBe(folderId)
  })

  it('leaves a plain restore where it is asked, and restores in the window that asks once the other one is gone', () => {
    const { first, second, group } = realWindows()
    actions.dispatchFromInterface!.call(first.self, { type: 'tab/archive', id: 'b' })
    actions.dispatchFromInterface!.call(first.self, { type: 'archive/restore', id: 'b' })
    expect(urls(first)).toEqual(['first', 'b'])
    actions.dispatchFromInterface!.call(first.self, { type: 'tab/archive', id: 'c' })
    group.delete(second.self)
    actions.dispatchFromInterface!.call(first.self, { type: 'archive/restore', id: 'c', back: true })
    expect(urls(first)).toContain('c')
  })
})

describe('the pages with input not sent, asked about at the quit', () => {
  const holding = (unsentInput: boolean) => ({ probeForSleep: async () => ({ pictureInPicture: false, unsentInput }) })
  const tabs = [tab('a'), tab('b'), tab('c'), tab('hidden', { private: true })]
  const sites = (pages: Array<[string, unknown]>) => methods.unsentSites!.call(fakeBrowser({ store: { get: () => ({ tabs }) }, group: new Set(), frozen: new Set(), pages: new Map(pages) }).self) as Promise<string[]> | null
  const inGroup = (pages: Array<[string, unknown]>) => {
    const group = new Set<unknown>()
    const browser = fakeBrowser({ store: { get: () => ({ tabs }) }, group, frozen: new Set(), pages: new Map(pages) })
    group.add(browser.self)
    return methods.unsentSites!.call(browser.self) as Promise<string[]> | null
  }

  it('names the host of each page that holds input, private tabs left out, and a page that cannot answer not counted', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const broken = { probeForSleep: async () => Promise.reject(new Error('gone')) }
    expect(await inGroup([['a', holding(true)], ['b', holding(false)], ['c', broken], ['hidden', holding(true)]])).toEqual(['a.example'])
    vi.restoreAllMocks()
  })

  it('asks, when a window closes, from one page on and only the pages the user touched; its own private tabs are named in it, and told without their site by the main window', async () => {
    const group = new Set<unknown>()
    const page = (unsentInput: boolean, touched?: boolean) => ({ ...holding(unsentInput), ...(touched === undefined ? {} : { touched: () => touched }) })
    const make = (pages: Array<[string, unknown]>) => fakeBrowser({ store: { get: () => ({ tabs }) }, group, frozen: new Set(), pages: new Map(pages) }).self
    const main = make([['a', page(true, true)], ['b', page(true, false)], ['hidden', page(true, true)]])
    const other = make([['c', page(true)]])
    group.add(main).add(other)
    const asked = (self: unknown, closing: string) => methods.unsentSites!.call(self, closing) as Promise<string[]> | null
    expect(await asked(main, 'window')).toEqual(['a.example', 'hidden.example'])
    expect(await asked(main, 'group')).toEqual(['a.example', t('leave.private-page'), 'c.example'])
    expect(asked(make([['b', page(true, false)]]), 'window')).toBeNull()
  })

  // A tab frozen by hand keeps what was typed in it, and a frozen page answers nothing: its window closed without a question.
  it('runs a frozen page the user touched again before asking it, and holds one that stays silent to have input', async () => {
    const make = (closing: string | undefined, frozenPage: { typed: boolean; thaws?: boolean; touched?: boolean }) => {
      const frozen = new Set(['a'])
      let runs = false
      const thawPage = vi.fn(async (id: string) => {
        frozen.delete(id)
        runs = frozenPage.thaws !== false
      })
      const publish = vi.fn()
      const page = { touched: () => frozenPage.touched !== false, probeForSleep: async () => (runs ? { pictureInPicture: false, unsentInput: frozenPage.typed } : null) }
      const group = new Set<unknown>()
      const browser = fakeBrowser({ store: { get: () => ({ tabs }) }, group, frozen, thawPage, publish, pages: new Map<string, unknown>([['a', page], ['b', { ...holding(false), touched: () => true }]]) })
      group.add(browser.self)
      return { thawPage, publish, sites: methods.unsentSites!.call(browser.self, closing) as Promise<string[]> }
    }
    for (const closing of ['window', 'group', undefined]) {
      const typed = make(closing, { typed: true })
      expect(await typed.sites).toEqual(['a.example'])
      expect(typed.thawPage).toHaveBeenCalledExactlyOnceWith('a')
      expect(typed.publish).toHaveBeenCalledOnce()
      expect(await make(closing, { typed: false }).sites).toEqual([])
      expect(await make(closing, { typed: true, thaws: false }).sites).toEqual(['a.example'])
    }
    // Nobody typed in it: the quit leaves it frozen, and does not count it.
    const untouched = make(undefined, { typed: false, touched: false })
    expect(await untouched.sites).toEqual([])
    expect(untouched.thawPage).not.toHaveBeenCalled()
  })

  // The task manager ends a process with no question when no page of it holds input: a frozen one answered nothing, and so held none.
  it('tells the task manager what was typed in a frozen page, and holds one that stays silent to have input', async () => {
    const make = (frozenPage: { typed: boolean; thaws?: boolean; touched?: boolean }) => {
      const frozen = new Set(['a'])
      let runs = false
      const thawPage = vi.fn(async (id: string) => {
        frozen.delete(id)
        runs = frozenPage.thaws !== false
      })
      const publish = vi.fn()
      const page = { processId: () => 11, touched: () => frozenPage.touched !== false, probeForSleep: async () => (runs ? { pictureInPicture: false, unsentInput: frozenPage.typed } : null) }
      const group = new Set<unknown>()
      const browser = fakeBrowser({ group, frozen, thawPage, publish, pages: new Map<string, unknown>([['a', page]]) })
      group.add(browser.self)
      return { thawPage, publish, holds: (pid: number) => methods.holdsUnsentInput!.call(browser.self, pid) as Promise<boolean> }
    }
    const typed = make({ typed: true })
    expect(await typed.holds(11)).toBe(true)
    expect(typed.thawPage).toHaveBeenCalledExactlyOnceWith('a')
    expect(typed.publish).toHaveBeenCalledOnce()
    expect(await make({ typed: false }).holds(11)).toBe(false)
    expect(await make({ typed: true, thaws: false }).holds(11)).toBe(true)
    // Nothing of another process is thawed, nor a page nobody touched.
    for (const [spec, pid] of [[{ typed: true }, 12], [{ typed: false, touched: false }, 11]] as const) {
      const left = make(spec)
      expect(await left.holds(pid)).toBe(false)
      expect(left.thawPage).not.toHaveBeenCalled()
    }
  })

  it('does not hold an awake page that cannot answer to have input', async () => {
    const silent = { probeForSleep: async () => null, touched: () => true }
    expect(await inGroup([['a', silent], ['b', holding(true)]])).toEqual(['b.example'])
  })

  it('is null when fewer than two pages are open', () => {
    expect(sites([])).toBeNull()
    expect(inGroup([['a', holding(true)], ['hidden', holding(true)]])).toBeNull()
  })
})
