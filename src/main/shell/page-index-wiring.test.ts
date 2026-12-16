// Where the full-text index of the pages (page-index.ts) is fed and asked: the real methods of the shell, called on stand-ins (no window).
// The rules of the index itself are in shared/page-index.test.ts and main/page-index.test.ts.

import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PAGE_INDEX_SCRIPT, PAGE_INDEX_SETTLE_MS } from '@shared/page-index'
import { createPrivateState, privateAction } from '@shared/private-window'
import { createInitialState } from '@shared/sidebar'
import { HistoryBook } from '../history'
import { PageIndexBook, setPageIndex } from '../page-index'
import { setLockService, type LockService } from '../lock-service'

const electron = vi.hoisted(() => {
  const quiet = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (quiet(prop) ? undefined : stub), apply: () => stub })
  const withStub = (target: Record<string, unknown>): unknown => new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : quiet(prop) ? undefined : stub), has: (t, prop) => prop in t || !quiet(prop) })
  return { module: withStub({ app: withStub({ getPath: () => '/nonexistent' }) }) }
})
vi.mock('electron', () => electron.module as Record<string, unknown>)

const { Browser, NO_HISTORY } = await import('./browser')
const { BrowserPages } = await import('./browser-pages')
const { BrowserSite } = await import('./browser-site')
type Method = (this: unknown, ...args: unknown[]) => unknown
const method = (name: string): Method => ((Browser.prototype as unknown as Record<string, Method>)[name] ?? (BrowserPages.prototype as unknown as Record<string, Method>)[name] ?? (BrowserSite.prototype as unknown as Record<string, Method>)[name])!

const inert: unknown = new Proxy(function () {}, { get: (_t, prop) => (typeof prop === 'symbol' || prop === 'then' ? undefined : inert), apply: () => inert })
function shell<T extends Record<string, unknown>>(own: T): T {
  return new Proxy(own, { get: (target, prop: string) => (prop in target ? target[prop] : inert) })
}

const BODY = 'La tarte Tatin se fait avec des pommes caramélisées et une pâte brisée.'
const URL_A = 'https://recettes.example/tatin'

let book: PageIndexBook
let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lucium-page-index-wiring-'))
  book = new PageIndexBook(dir)
  setPageIndex(book)
  vi.useFakeTimers()
})
afterEach(() => {
  setPageIndex(null)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('scheduleIndexing', () => {
  const tab = (patch: Record<string, unknown> = {}) => ({ id: 't1', url: URL_A, title: 'Tatin', spaceId: 's1', ...patch })
  function window(options: { on?: boolean; tab?: Record<string, unknown> | null; answer?: unknown; showsError?: boolean; canRun?: boolean } = {}) {
    const state = { settings: { pageContentIndex: options.on ?? true, pageIndexExcludedHosts: [] as string[], pageIndexOffSpaces: [] as string[], historyOff: false, profiles: {} as Record<string, { historyOff?: boolean }> }, tabs: options.tab === null ? [] : [tab(options.tab ?? {})], spaces: [{ id: 's1', profileId: 'default' }] }
    const runPageIndex = vi.fn(async () => ('answer' in options ? options.answer : BODY))
    const page = { runPageIndex: options.canRun === false ? undefined : runPageIndex, showsError: () => options.showsError === true }
    const history = { of: () => ({ get: (url: string) => ({ url }) }) }
    const self = shell({ store: { get: () => state }, history, isPrivate: () => false, pages: new Map([['t1', page]]), indexingOn: method('indexingOn') })
    return { self, state, runPageIndex }
  }
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(PAGE_INDEX_SETTLE_MS + 10)
  }

  it('reads the page after its scripts had time to draw it, in the profile of its space, and the page can then be found by its text', async () => {
    const { self, runPageIndex } = window()
    method('scheduleIndexing').call(self, 't1', tab())
    expect(runPageIndex).not.toHaveBeenCalled()
    await settle()
    expect(runPageIndex).toHaveBeenCalledWith(PAGE_INDEX_SCRIPT)
    expect(book.of('default').search('pommes caramelisees').map((m) => m.url)).toEqual([URL_A])
  })

  it('reads nothing when the setting went off during the wait', async () => {
    const { self, state, runPageIndex } = window()
    method('scheduleIndexing').call(self, 't1', tab())
    state.settings.pageContentIndex = false
    await settle()
    expect(runPageIndex).not.toHaveBeenCalled()
    expect(book.of('default').size()).toBe(0)
  })

  // The history of a profile that does not record still answers a store (`historyOf`), so the index must ask the setting itself: text of pages must not outlive a history switched off.
  describe('with the history switched off', () => {
    const off: Array<[string, (settings: { historyOff: boolean; profiles: Record<string, { historyOff?: boolean }> }) => void]> = [
      ['everywhere', (settings) => void (settings.historyOff = true)],
      ['for the profile of the space', (settings) => void (settings.profiles['default'] = { historyOff: true })]
    ]
    for (const [name, switchOff] of off) {
      it(`schedules nothing and reads nothing when it is off ${name}`, async () => {
        const { self, state, runPageIndex } = window()
        switchOff(state.settings)
        method('scheduleIndexing').call(self, 't1', tab())
        await settle()
        expect(runPageIndex).not.toHaveBeenCalled()
        expect(book.of('default').size()).toBe(0)
      })
      it(`keeps nothing when it goes off ${name} during the wait, or while the script runs`, async () => {
        const waiting = window()
        method('scheduleIndexing').call(waiting.self, 't1', tab())
        switchOff(waiting.state.settings)
        await settle()
        expect(waiting.runPageIndex).not.toHaveBeenCalled()
        const running = window()
        const page = (running.self.pages as Map<string, { runPageIndex: () => Promise<unknown> }>).get('t1')!
        page.runPageIndex = async () => {
          switchOff(running.state.settings)
          return BODY
        }
        method('scheduleIndexing').call(running.self, 't1', tab())
        await settle()
        expect(book.of('default').size()).toBe(0)
      })
    }
    it('still indexes a profile that keeps its history when another profile does not', async () => {
      const { self, state } = window()
      state.settings.profiles['other'] = { historyOff: true }
      method('scheduleIndexing').call(self, 't1', tab())
      await settle()
      expect(book.of('default').size()).toBe(1)
    })
  })

  it('reads nothing of a site left out, nor in a space turned off, and writes nothing of a site left out while the script ran', async () => {
    const site = window()
    site.state.settings.pageIndexExcludedHosts = ['recettes.example']
    method('scheduleIndexing').call(site.self, 't1', tab())
    const space = window()
    space.state.settings.pageIndexOffSpaces = ['s1']
    method('scheduleIndexing').call(space.self, 't1', tab())
    await settle()
    expect(site.runPageIndex).not.toHaveBeenCalled()
    expect(space.runPageIndex).not.toHaveBeenCalled()
    const late = window()
    ;(late.self.pages as Map<string, { runPageIndex: () => Promise<unknown> }>).get('t1')!.runPageIndex = async () => {
      late.state.settings.pageIndexExcludedHosts = ['recettes.example']
      return BODY
    }
    method('scheduleIndexing').call(late.self, 't1', tab())
    await settle()
    expect(book.of('default').size()).toBe(0)
  })

  // A private window as it really is (shell/windows.ts): the window is private, its tabs carry no `private` flag, and `NO_HISTORY` still answers a store.
  it('neither reads nor writes anything in a private window, even with the setting on', async () => {
    let n = 0
    const ctx = { newId: () => `id${++n}`, now: 1 }
    const main = createInitialState(ctx)
    main.settings.pageContentIndex = true
    const state = createPrivateState(main, ctx)
    const open = privateAction({ type: 'tab/open', url: URL_A, private: true })
    expect(open).not.toHaveProperty('private')
    const own = { ...tab({ spaceId: state.activeSpaceId }) }
    state.tabs = [own as unknown as (typeof state.tabs)[number]]
    const runPageIndex = vi.fn(async () => BODY)
    const self = shell({ store: { get: () => state }, history: NO_HISTORY, isPrivate: () => true, pages: new Map([['t1', { runPageIndex, showsError: () => false }]]), indexingOn: method('indexingOn') })
    expect(state.settings.pageContentIndex).toBe(true)
    expect(method('indexingOn').call(self, own.spaceId)).toBe(false)
    method('scheduleIndexing').call(self, 't1', own)
    await settle()
    book.flush()
    expect(runPageIndex).not.toHaveBeenCalled()
    expect(readdirSync(dir)).toEqual([])
  })

  describe('a page the history no longer holds when its text is about to be kept', () => {
    function recorded() {
      const history = new HistoryBook(dir, () => true)
      history.of('default').record(URL_A, 'Tatin')
      const { self } = window()
      Object.assign(self, { history })
      const page = (self.pages as Map<string, { runPageIndex: () => Promise<unknown> }>).get('t1')!
      return { history, self, page }
    }

    it('is kept while the history holds it', async () => {
      const { self } = recorded()
      method('scheduleIndexing').call(self, 't1', tab())
      await settle()
      expect(book.of('default').size()).toBe(1)
    })

    it('is not kept when it was forgotten during the wait', async () => {
      const { history, self } = recorded()
      method('scheduleIndexing').call(self, 't1', tab())
      history.of('default').remove(URL_A)
      await settle()
      expect(book.of('default').size()).toBe(0)
    })

    it('is not kept when the history was erased while the script ran', async () => {
      const { history, self, page } = recorded()
      page.runPageIndex = async () => {
        history.erase('default')
        return BODY
      }
      method('scheduleIndexing').call(self, 't1', tab())
      await settle()
      expect(book.of('default').size()).toBe(0)
    })
  })

  it('keeps with a page the space it was read in', async () => {
    const { self } = window()
    method('scheduleIndexing').call(self, 't1', tab())
    await settle()
    expect(book.of('default').search('tatin pommes')[0]?.spaceId).toBe('s1')
  })

  it('keeps nothing when the setting goes off while the script runs', async () => {
    const { self, state } = window()
    const page = (self.pages as Map<string, { runPageIndex: () => Promise<unknown> }>).get('t1')!
    page.runPageIndex = async () => {
      state.settings.pageContentIndex = false
      return BODY
    }
    method('scheduleIndexing').call(self, 't1', tab())
    await settle()
    expect(book.of('default').size()).toBe(0)
  })

  it('reads nothing for a tab that went to another page, a private tab, a tab that is gone, or an error page', async () => {
    for (const options of [{ tab: { url: 'https://autre.example/' } }, { tab: { private: true } }, { tab: null }, { showsError: true }]) {
      const { self, runPageIndex } = window(options)
      method('scheduleIndexing').call(self, 't1', tab())
      await settle()
      expect(runPageIndex, JSON.stringify(options)).not.toHaveBeenCalled()
    }
    expect(book.of('default').size()).toBe(0)
  })

  it('schedules nothing for an address that is not a web page without a login', async () => {
    for (const url of ['file:///etc/hosts', 'lucium://settings', 'https://user:secret@example.org/']) {
      const { self, runPageIndex } = window({ tab: { url } })
      method('scheduleIndexing').call(self, 't1', tab({ url }))
      await settle()
      expect(runPageIndex, url).not.toHaveBeenCalled()
    }
  })

  it('keeps nothing of a page the script refuses (a password field answers null)', async () => {
    const { self, runPageIndex } = window({ answer: null as unknown as string })
    method('scheduleIndexing').call(self, 't1', tab())
    await settle()
    expect(runPageIndex).toHaveBeenCalled()
    expect(book.of('default').size()).toBe(0)
  })

  it('says, with the host only, that a page could not be read, and keeps nothing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { self } = window()
    const page = (self.pages as Map<string, { runPageIndex: () => Promise<unknown> }>).get('t1')!
    page.runPageIndex = () => Promise.reject(new Error('the page is gone'))
    const secret = 'https://recettes.example/secret-path?token=abc'
    ;(self.store.get().tabs[0] as { url: string }).url = secret
    method('scheduleIndexing').call(self, 't1', tab({ url: secret }))
    await settle()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('recettes.example'), expect.anything())
    expect(String(warn.mock.calls[0]![0])).not.toContain('token')
    expect(book.of('default').size()).toBe(0)
  })
})

describe('searchPageContent', () => {
  function window(options: { on?: boolean; privateWindow?: boolean; held?: string[] } = {}) {
    const state = { settings: { pageContentIndex: options.on ?? true, pageIndexExcludedHosts: [] as string[], pageIndexOffSpaces: [] as string[], profiles: [] }, spaces: [{ id: 's1', profileId: 'default' }], sessions: [], activeSpaceId: 's1' }
    const held = new Set(options.held ?? [URL_A])
    const get = vi.fn((url: string) => (held.has(url) ? { url } : undefined))
    return shell({ store: { get: () => state }, isPrivate: () => options.privateWindow === true, activeHistory: () => ({ get }) })
  }
  beforeEach(() => {
    book.of('default').add({ url: URL_A, title: 'Tatin', text: BODY, at: 1 })
    book.of('default').add({ url: 'https://oubliee.example/', title: 'Oubliée', text: BODY, at: 2 })
  })

  it('gives the pages whose text holds the words, only those the history still holds', () => {
    expect(method('searchPageContent').call(window(), 'tarte tatin')).toEqual([expect.objectContaining({ url: URL_A })])
  })

  it('gives nothing while the setting is off, in a private window, or for a panel that lists another profile', () => {
    expect(method('searchPageContent').call(window({ on: false }), 'tatin')).toEqual([])
    expect(method('searchPageContent').call(window({ privateWindow: true }), 'tatin')).toEqual([])
    expect(method('searchPageContent').call(window(), 'tatin', 'other-profile')).toEqual([])
    expect(method('searchPageContent').call(window(), 'tatin', 'default')).toHaveLength(1)
  })

  it('gives nothing read in a locked space, of a site or a space left out, of another space than the one asked, nor visited before the time asked', () => {
    book.of('default').erase()
    book.of('default').add({ url: URL_A, title: 'Tatin', text: BODY, at: 1, spaceId: 's1' })
    const state = { settings: { pageContentIndex: true, pageIndexExcludedHosts: [] as string[], pageIndexOffSpaces: [] as string[], profiles: [] }, spaces: [{ id: 's1', profileId: 'default' }], sessions: [], activeSpaceId: 's1' }
    const self = shell({ store: { get: () => state }, isPrivate: () => false, activeHistory: () => ({ get: () => ({ url: URL_A, lastVisitAt: 100 }) }) })
    const search = (filters?: object): unknown[] => method('searchPageContent').call(self, 'tatin', undefined, filters) as unknown[]
    expect(search()).toEqual([expect.objectContaining({ url: URL_A, at: 100, spaceId: 's1' })])
    expect(search({ spaceId: 's1', since: 100 })).toHaveLength(1)
    expect(search({ spaceId: 's2' })).toEqual([])
    expect(search({ since: 101 })).toEqual([])
    state.settings.pageIndexExcludedHosts = ['recettes.example']
    expect(search()).toEqual([])
    state.settings.pageIndexExcludedHosts = []
    state.settings.pageIndexOffSpaces = ['s1']
    expect(search()).toEqual([])
    state.settings.pageIndexOffSpaces = []
    setLockService({ isAppLocked: () => false, lockedSpaces: () => ['s1'] } as unknown as LockService)
    expect(search()).toEqual([])
    setLockService(null)
    expect(search()).toHaveLength(1)
  })

  it('says nothing of the size of the index in a private window', () => {
    expect(method('pageIndexStats').call(shell({ isPrivate: () => true }))).toEqual({ pages: 0, bytes: 0 })
    expect(method('pageIndexStats').call(shell({ isPrivate: () => false }))).toMatchObject({ pages: 2 })
  })

  it('gives nothing without an index', () => {
    setPageIndex(null)
    expect(method('searchPageContent').call(window(), 'tatin')).toEqual([])
  })
})

describe('forgetting', () => {
  it('« Effacer l’index » empties every profile', () => {
    book.of('default').add({ url: URL_A, title: 'Tatin', text: BODY, at: 1 })
    book.of('work').add({ url: 'https://w.example/', title: 'W', text: BODY, at: 2 })
    book.flush()
    expect(method('clearPageIndex').call(shell({}))).toBe(true)
    expect(book.of('default').size()).toBe(0)
    expect(book.of('work').size()).toBe(0)
  })

  it('erasing the history of a profile erases its index, and only its index', () => {
    book.of('default').add({ url: URL_A, title: 'Tatin', text: BODY, at: 1 })
    book.of('work').add({ url: 'https://w.example/', title: 'W', text: BODY, at: 2 })
    const self = shell({ history: { erase: () => true }, forgetClosedPages: () => undefined })
    method('eraseProfileHistory').call(self, 'work')
    expect(book.of('work').size()).toBe(0)
    expect(book.of('default').size()).toBe(1)
  })

  it('erasing a history under a name that is no profile id leaves the default index alone', () => {
    book.of('default').add({ url: URL_A, title: 'Tatin', text: BODY, at: 1 })
    const self = shell({
      history: {
        erase: () => {
          throw new Error('Invalid profile id')
        }
      },
      forgetClosedPages: () => undefined
    })
    expect(() => method('eraseProfileHistory').call(self, '../x')).toThrow()
    expect(book.of('default').size()).toBe(1)
  })

  it('forgetting a page, or a span, takes its text out of the index', () => {
    book.of('default').add({ url: URL_A, title: 'Tatin', text: BODY, at: 1 })
    book.of('default').add({ url: 'https://b.example/', title: 'B', text: BODY, at: 2 })
    book.of('default').add({ url: 'https://c.example/', title: 'C', text: BODY, at: 3 })
    const log = { remove: vi.fn(), removeKept: vi.fn(() => false), between: () => [{ url: 'https://b.example/' }, { url: 'https://c.example/' }], removeBetween: () => 2 }
    const self = shell({ store: { get: () => ({ settings: { profiles: {}, profileNames: {} }, spaces: [{ id: 's1', profileId: 'default' }], sessions: [], activeSpaceId: 's1', commandBarUsage: {} }) }, history: { of: () => log } })
    method('forgetHistory').call(self, URL_A, 'default')
    expect(book.of('default').size()).toBe(2)
    method('forgetHistoryRange').call(self, 'all', 'default')
    expect(book.of('default').size()).toBe(0)
  })
})

describe('the data of a site', () => {
  it('« Effacer les données du site » with the history takes the text of the site out of the index too, subdomains when asked', () => {
    book.of('default').add({ url: 'https://bank.example/a', title: 'A', text: BODY, at: 1 })
    book.of('default').add({ url: 'https://www.bank.example/b', title: 'B', text: BODY, at: 2 })
    book.of('default').add({ url: 'https://other.example/c', title: 'C', text: BODY, at: 3 })
    const log = { hosts: () => [], removeSite: vi.fn(() => 2) }
    const self = shell({ history: { of: () => log } })
    const env = method('historyWithIndex').call(self, 'default') as { removeSite(host: string, subdomains: boolean): number }
    expect(env.removeSite('bank.example', false)).toBe(2)
    expect(book.of('default').search('tatin').map((m) => m.url).sort()).toEqual(['https://other.example/c', 'https://www.bank.example/b'])
    env.removeSite('bank.example', true)
    expect(book.of('default').search('tatin').map((m) => m.url)).toEqual(['https://other.example/c'])
  })
})
