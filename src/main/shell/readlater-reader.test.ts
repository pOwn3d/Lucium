// « Lire » of the reading list (ReadLater.tsx) sends `readlater/open` with `reader`: the shell shows the article of the new tab on its own once its
// page has loaded. Run on a stand-in of the class Browser (browser-fake.test-support.ts).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { readerUnavailableNotice } from '@shared/reader'
import type { SidebarState } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  return new Proxy({} as Record<string, unknown>, { get: (_t, prop) => (inert(prop) ? undefined : stub) })
})
vi.mock('../lock-service', () => ({ getLockService: () => null }))

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }

function windowWithEntry(options: { outcome?: 'opened' | 'unavailable'; failed?: boolean; broken?: boolean } = {}) {
  let state: SidebarState = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://article.example/', background: true }, ctx)
  state = reduce(state, { type: 'readlater/add', tabId: state.tabs[0]!.id, keepOpen: true }, ctx)
  const toggleReader = vi.fn(async () => {
    if (options.broken) throw new Error('no reader')
    return options.outcome ?? 'opened'
  })
  const pages = new Map<string, unknown>()
  const runtime = { tabs: {} as Record<string, { loading: boolean }> }
  const loadEnds = new Map<string, () => void>()
  const toasts: string[] = []
  const store = {
    get: () => state,
    root: () => store,
    dispatch: (action: Action) => {
      const before = new Set(state.tabs.map((tab) => tab.id))
      state = reduce(state, action, ctx)
      for (const tab of state.tabs.filter((t) => !before.has(t.id))) {
        pages.set(tab.id, { toggleReader, loadFailure: () => (options.failed ? { kind: 'status', status: 404 } : null) })
        runtime.tabs[tab.id] = { loading: true }
      }
    }
  }
  const own: Record<string, unknown> = { store, pages, runtime, loadEnds, group: new Set(), isPrivate: () => false, showToast: (message: string) => void toasts.push(message) }
  for (const name of ['dispatch', 'openInReader', 'untilLoaded'] as const) own[name] = shell[name]
  const fake = fakeBrowser(own)
  const open = (reader: boolean, id = state.readLater[0]!.id) => shell['dispatch']!.call(fake.self, { type: 'readlater/open', id, ...(reader ? { reader: true } : {}) })
  /** The page of the last tab has loaded. */
  const loaded = async () => {
    const id = state.tabs.at(-1)!.id
    runtime.tabs[id] = { loading: false }
    loadEnds.get(id)?.()
    await vi.advanceTimersByTimeAsync(0)
  }
  /** The person goes back to the first tab while the page loads. */
  const leave = () => store.dispatch({ type: 'tab/select', id: state.tabs[0]!.id })
  return { open, loaded, leave, toggleReader, toasts, loadEnds, self: fake.self }
}

beforeEach(() => {
  vi.useFakeTimers()
  setLanguage('fr')
})
afterEach(() => void vi.useRealTimers())

describe('a page of the reading list opened with « Lire »', () => {
  it('is shown in reader mode once it has loaded, not before', async () => {
    const w = windowWithEntry()
    w.open(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(w.toggleReader).not.toHaveBeenCalled()
    await w.loaded()
    expect(w.toggleReader).toHaveBeenCalledTimes(1)
    expect(w.toasts).toEqual([])
  })

  it('says so when the page has no article', async () => {
    const w = windowWithEntry({ outcome: 'unavailable' })
    w.open(true)
    await w.loaded()
    expect(w.toasts).toEqual([readerUnavailableNotice()])
  })

  it('writes down a reader that fails, and a retry of dead tabs that fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const w = windowWithEntry({ broken: true })
    w.open(true)
    await w.loaded()
    expect(warn).toHaveBeenCalledWith('[reader] the page of the reading list could not be read:', 'no reader')
    w.self['retryDeadTabs'] = async () => {
      throw new Error('no run')
    }
    shell['dispatch']!.call(w.self, { type: 'tabs/try-dead', ids: [] })
    await vi.advanceTimersByTimeAsync(0)
    expect(warn).toHaveBeenCalledWith('[dead-tabs] the tabs could not be tried again:', 'no run')
    warn.mockRestore()
  })

  it('leaves a page in error as it is', async () => {
    const w = windowWithEntry({ failed: true })
    w.open(true)
    await w.loaded()
    expect(w.toggleReader).not.toHaveBeenCalled()
  })

  it('leaves alone a page the person left while it was loading', async () => {
    const w = windowWithEntry()
    w.open(true)
    const loading = [...w.loadEnds.values()][0]!
    w.leave()
    await w.loaded()
    loading()
    await vi.runAllTimersAsync()
    expect(w.toggleReader).not.toHaveBeenCalled()
  })

  it('asks nothing without `reader`, nor for an entry that is gone', () => {
    const w = windowWithEntry()
    w.open(false)
    w.open(true, 'gone')
    expect(w.loadEnds.size).toBe(0)
  })
})
