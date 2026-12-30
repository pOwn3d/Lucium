// Three commands that act on the context of a tab, not on the one of the window: the preview of a link (the context of the tab the link is in), the
// cache that is emptied before a reload (the one the page is served from), and the tabs reloaded after a profile is erased (in every window). The
// real methods of the shell run on a stand-in for the window (browser-fake.test-support.ts).

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { SidebarState } from '@shared/model'
import { activeTab, createInitialState, reduce, type Action } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { eraseSiteData, type SessionLike } from '../engine/site-data'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const run = (state: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((s, a) => reduce(s, a, ctx), state)

/** A window with a private tab behind the ordinary tab that is selected. */
function privateBehind() {
  const state = run(createInitialState(ctx), { type: 'settings/update', patch: { privateTabs: true } }, { type: 'tab/open', url: 'https://prive.example/', private: true }, { type: 'tab/open', url: 'https://devant.example/' })
  const behind = state.tabs.find((tab) => tab.private === true)!
  expect(activeTab(state)!.private).toBeUndefined()
  return { state, behind }
}

/** An engine (or a private context) that records the pages it is asked for and the caches it empties. */
const context = (name: string, log: string[]) => ({
  createPage: () => (log.push(`page:${name}`), { id: 'peek', loadURL: () => undefined, destroy: () => undefined, showsError: () => false }),
  clearCache: async (profileId: string) => void log.push(`cache:${name}:${profileId}`)
})

describe('the task manager of the window that holds a page', () => {
  const has = (owner: { isGuest(): boolean } | undefined): unknown => shell['hasTaskManager']!.call(fakeBrowser({ ownerOf: () => owner }).self, 'tab-3')

  it('is there in an ordinary window, not in a guest window, and not for a page no window holds', () => {
    expect(has({ isGuest: () => false })).toBe(true)
    expect(has({ isGuest: () => true })).toBe(false)
    expect(has(undefined)).toBe(false)
  })
})

describe('the preview of a link (Glance)', () => {
  function previewing(fromTab: (w: ReturnType<typeof privateBehind>) => string | undefined) {
    const w = privateBehind()
    const log: string[] = []
    const fake = fakeBrowser({
      store: { get: () => w.state },
      peek: null,
      peekCounter: 0,
      options: {},
      pageId: (id: string) => id,
      containerKeyOf: () => '',
      isPrivate: () => false,
      history: { of: () => ({ record: () => undefined, retitle: () => true }) },
      blockerCss: { fresh: () => undefined, apply: () => undefined, forget: () => undefined },
      engine: context('profile', log),
      privateContext: () => context('private', log),
      containerContext: () => context('container', log)
    })
    shell['openPeek']!.call(fake.self, 'https://lien.example/', fromTab(w))
    return log
  }

  it('is made in the private context when the link is in a private tab, although an ordinary tab is the selected one', () => {
    expect(previewing((w) => w.behind.id)).toEqual(['page:private'])
  })

  // The listener of a link is made with the page, which only Electron does: its contract is read in the source.
  it('is asked for with the tab the link was clicked in', () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'browser-pages.ts'), 'utf8')
    expect(source).toContain("else if (where === 'peek') this.openPeek(url, tab.id)")
  })

  it('is made in the context of the tab on screen when no tab is named, or one that is gone', () => {
    expect(previewing(() => undefined)).toEqual(['page:profile'])
    expect(previewing(() => 'gone')).toEqual(['page:profile'])
  })
})

describe('« Vider tout le cache et actualiser »', () => {
  async function emptied(privateTab: boolean) {
    const state = run(createInitialState(ctx), { type: 'settings/update', patch: { privateTabs: true } }, { type: 'tab/open', url: 'https://page.example/', ...(privateTab ? { private: true } : {}) })
    const log: string[] = []
    const fake = fakeBrowser({
      store: { get: () => state },
      isPrivate: () => false,
      engineOf: shell['engineOf'],
      engine: context('profile', log),
      privateContext: () => context('private', log),
      containerContext: () => context('container', log),
      activePage: () => ({ reloadIgnoringCache: () => void log.push('reload') })
    })
    await shell['clearCacheAndReload']!.call(fake.self)
    return log
  }

  it('empties the cache of the private context for a private tab, then reloads', async () => {
    expect(await emptied(true)).toEqual(['cache:private:default', 'reload'])
  })

  it('empties the cache of the profile for an ordinary tab, then reloads', async () => {
    expect(await emptied(false)).toEqual(['cache:profile:default', 'reload'])
  })
})

describe('the toolbar button « Vider le cache du site et actualiser »', () => {
  /** The real erasure of the engine over a session that records every call: what is not named here stays on disk. */
  async function purged(url: string, options: { fail?: boolean; clearing?: boolean } = {}) {
    const opened = run(createInitialState(ctx), { type: 'tab/open', url: 'https://ouvert.example/' })
    // The address is set after: the reducer opens no tab for the pages of the application.
    const state = { ...opened, tabs: opened.tabs.map((tab) => ({ ...tab, url })) }
    const id = activeTab(state)!.id
    const calls: unknown[] = []
    const marks: unknown[] = []
    const ses: SessionLike = {
      clearData: async (given) => {
        calls.push(['clearData', given])
        if (options.fail) throw new Error('disk full')
      },
      clearStorageData: async (given) => void calls.push(['clearStorageData', given]),
      clearAuthCache: async () => void calls.push(['clearAuthCache']),
      getStoragePath: () => null,
      cookies: { get: async () => [{ name: 'sid', domain: 'site.example' }], remove: async () => void calls.push(['cookie removed']), flushStore: async () => void calls.push(['cookies flushed']) }
    }
    const reload = vi.fn()
    const toast = vi.fn()
    const fake = fakeBrowser({
      store: { get: () => state },
      isPrivate: () => false,
      engineOf: () => ({ clearSiteData: (_profile: string, request: Parameters<typeof eraseSiteData>[1]) => eraseSiteData(ses, request) }),
      pages: new Map([[id, { reloadIgnoringCache: reload }]]),
      runtime: { tabs: { [id]: options.clearing ? { cacheClearing: true } : {} } },
      win: { isDestroyed: () => false },
      markCache: shell['markCache'],
      cacheAsking: false,
      confirmClearSiteCache: async () => true,
      publish: () => void marks.push((fake.self as unknown as { runtime: { tabs: Record<string, unknown> } }).runtime.tabs[id]),
      showToast: toast
    })
    await shell['clearSiteCacheAndReload']!.call(fake.self)
    return { calls, reload, toast, marks }
  }

  it('erases the caches of the origin of the page only, keeps cookies and storage, then reloads past the cache without a notice', async () => {
    const { calls, reload, toast, marks } = await purged('https://site.example:8443/page?x=1')
    const origins = ['https://site.example:8443']
    expect(calls).toEqual([
      ['clearData', { origins, dataTypes: ['cache'] }],
      ['clearStorageData', { origin: origins[0], storages: ['cachestorage'] }],
      ['clearData', { origins, dataTypes: ['serviceWorkers', 'backgroundFetch'] }]
    ])
    expect(reload).toHaveBeenCalledTimes(1)
    expect(toast).not.toHaveBeenCalled()
    expect(marks).toEqual([{ cacheClearing: true }, { cacheCleared: expect.any(Number) }])
  })

  it('does not reload when a cache could not be cleared, says so with the site and logs it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { reload, toast, marks } = await purged('https://site.example/', { fail: true })
    expect(reload).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith('Le cache de site.example n’a pas pu être vidé. La page n’a pas été actualisée.', undefined, undefined, { attention: true })
    expect(marks.at(-1)).toEqual({})
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  it.each([['a page that is not of the web', 'lucium://settings', false], ['a site already being cleared', 'https://site.example/', true]])('does nothing on %s', async (_what, url, clearing) => {
    const { calls, reload, toast } = await purged(url, { clearing })
    expect(calls).toEqual([])
    expect(reload).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })

  it('clears the private context for a private tab, with the profile of its space', async () => {
    const opened = run(createInitialState(ctx), { type: 'settings/update', patch: { privateTabs: true } }, { type: 'tab/open', url: 'https://page.example/', private: true })
    // Not the default profile, so that a hard-coded « default » is seen.
    const state = { ...opened, spaces: opened.spaces.map((space) => ({ ...space, profileId: 'work' })) }
    const log: string[] = []
    const context = (name: string) => ({ clearSiteData: async (profileId: string) => (log.push(`clear:${name}:${profileId}`), []) })
    const fake = fakeBrowser({
      store: { get: () => state },
      isPrivate: () => false,
      engineOf: shell['engineOf'],
      profileOfTabSpace: shell['profileOfTabSpace'],
      engine: context('profile'),
      privateContext: (profileId: string) => (log.push(`private-context:${profileId}`), context('private')),
      containerContext: () => context('container'),
      pages: new Map(),
      runtime: { tabs: {} },
      win: { isDestroyed: () => false },
      markCache: shell['markCache'],
      cacheAsking: false,
      confirmClearSiteCache: async () => true,
      publish: () => undefined,
      showToast: () => undefined
    })
    await shell['clearSiteCacheAndReload']!.call(fake.self)
    expect(log).toEqual(['private-context:work', 'clear:private:work'])
  })

  it('is what the command « purge » of the interface runs', () => {
    const purge = vi.fn(async () => undefined)
    const fake = fakeBrowser({ followPaneFocus: () => undefined, activePage: () => ({}), clearSiteCacheAndReload: purge })
    shell['nav']!.call(fake.self, 'purge')
    expect(purge).toHaveBeenCalledTimes(1)
  })
})

describe('the tabs reloaded after a profile is erased', () => {
  it('are those of every window of the group that holds a page of the profile', async () => {
    const state = run(createInitialState(ctx), { type: 'tab/open', url: 'https://page.example/' })
    const tab = activeTab(state)!
    const reloaded: string[] = []
    const windowWith = (name: string) => ({ store: { get: () => state }, pages: new Map([[tab.id, { reload: () => void reloaded.push(name) }]]) })
    const other = windowWith('other window')
    const own = windowWith('this window')
    const fake = fakeBrowser({ ...own, engine: { clearProfileData: async () => undefined }, eraseProfileHistory: () => true, eraseHistory: () => true })
    fake.self['group'] = new Set([fake.self, other])
    await shell['clearProfile']!.call(fake.self, 'default')
    expect(reloaded.sort()).toEqual(['other window', 'this window'])
  })
})
