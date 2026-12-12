// What the main process tells of the person's state to extensions: the place of a tab, a reordered sidebar, the closed tabs, and which toolbar
// buttons are switched off (`action.disable` and the `declarativeContent` rules).

import { describe, expect, it, vi } from 'vitest'
import { shimAllowed } from '@shared/chrome-compat'

vi.mock('electron', () => ({
  app: { getPath: () => '/nonexistent/lucium-test', once: () => {}, on: () => {} },
  BrowserWindow: { getFocusedWindow: () => null }
}))

const { ExtensionShims } = await import('./extension-shims')

const EXT = 'abcdefghijklmnopabcdefghijklmnop'

function rig(kept = new Map<string, string>()) {
  let state = {
    settings: { extensionDataApis: true },
    spaces: [{ id: 's', profileId: 'default' }, { id: 'w', profileId: 'work' }],
    folders: [],
    tabs: [
      { id: 'one', spaceId: 's', pinned: false, lastActiveAt: 11 },
      { id: 'two', spaceId: 's', pinned: true, lastActiveAt: 22 }
    ],
    archive: [] as object[]
  }
  const subscribers: Array<(next: typeof state) => void> = []
  const provided: { facts?: (tab: number) => unknown; disabled?: (extensionId: string, profileId: string, tab: number | undefined) => boolean } = {}
  const urls: Record<number, string> = { 1: 'https://shown.example/', 2: 'https://other.example/' }
  const profiles: Record<number, string> = {}
  const gone: Array<(what: object) => void> = []
  const closed: Array<(tab: number, pageId: string, profileId: string) => void> = []
  const watches: Array<{ tab: number; selectors: string[]; listener: (found: string[]) => void; stopped: boolean }> = []
  const engine = {
    setTabFactsProvider: (provider: never) => void (provided.facts = provider),
    setActionDisabledProvider: (provider: never) => void (provided.disabled = provider),
    refreshActions: vi.fn(),
    tabOrderChanged: vi.fn(),
    keptShowRules: (profileId: string, extensionId: string) => kept.get(`${profileId}:${extensionId}`),
    keepShowRules: (profileId: string, extensionId: string, value: string | undefined) => void (value === undefined ? kept.delete(`${profileId}:${extensionId}`) : kept.set(`${profileId}:${extensionId}`, value)),
    onTabClosed: (listener: (tab: number, pageId: string, profileId: string) => void) => void closed.push(listener),
    onDownload: () => {},
    onContextGone: (listener: (what: object) => void) => void gone.push(listener),
    pageIdOfTabNumber: (tab: number) => (tab === 1 ? 'one' : tab === 2 ? 'two' : undefined),
    profileOfTab: (tab: number) => profiles[tab] ?? (urls[tab] ? 'default' : undefined),
    tabUrl: (tab: number) => urls[tab],
    watchPageSelectors: vi.fn((tab: number, selectors: string[], listener: (found: string[]) => void) => {
      const watch = { tab, selectors, listener, stopped: false }
      watches.push(watch)
      return () => void (watch.stopped = true)
    }),
    emitToExtension: vi.fn()
  }
  const shims = new ExtensionShims({} as never, engine as never, { get: () => state, subscribe: (listener: never) => void subscribers.push(listener) } as never)
  const broadcast = vi.spyOn(shims as unknown as { broadcast: (...args: unknown[]) => void }, 'broadcast').mockImplementation(() => {})
  const set = (patch: object): void => {
    state = { ...state, ...patch }
    for (const listener of subscribers) listener(state)
  }
  const call = (api: string, method: string, args: unknown[] = []) => shims.handle({ extensionId: EXT, profileId: 'default', context: 'worker:1', api, method, args })
  const disabled = (tab: number | undefined): boolean => provided.disabled!(EXT, 'default', tab)
  const unload = (): void => gone.forEach((listener) => listener({ extensionId: EXT, profileId: 'default' }))
  const close = (tab: number): void => closed.forEach((listener) => listener(tab, 'gone', 'default'))
  return { call, set, engine, provided, disabled, broadcast, kept, unload, watches, urls, profiles, close, state: () => state }
}

describe('the place of a tab', () => {
  it('is its place in the sidebar, with when it was last shown, and none for a page that is no tab', () => {
    const r = rig()
    expect(r.provided.facts!(2)).toMatchObject({ order: 0, pinned: true, lastAccessed: 22 })
    expect(r.provided.facts!(1)).toMatchObject({ order: 1, lastAccessed: 11 })
    expect(r.provided.facts!(9)).not.toHaveProperty('order')
    r.set({ tabs: r.state().tabs.map((tab) => ({ ...tab, pinned: false })) })
    expect(r.provided.facts!(1)).toMatchObject({ order: 0 })
  })

  it('tells the engine when the sidebar changes, and only then', () => {
    const r = rig()
    r.set({ settings: { extensionDataApis: false } })
    expect(r.engine.tabOrderChanged).not.toHaveBeenCalled()
    r.set({ tabs: [...r.state().tabs].reverse() })
    expect(r.engine.tabOrderChanged).toHaveBeenCalledTimes(1)
  })
})

describe('chrome.sessions.onChanged', () => {
  it('is sent to the profile whose closed tabs changed, and to no other', () => {
    const r = rig()
    r.set({ archive: [{ id: 'a', spaceId: 'w', url: 'https://a.example/', title: 'A', archivedAt: 1, source: 'manual' }] })
    expect(r.broadcast.mock.calls).toEqual([['work', 'sessions', 'onChanged', []]])
    r.set({ archive: [...r.state().archive] })
    expect(r.broadcast).toHaveBeenCalledTimes(1)
    // Nothing once the person closed their data to extensions.
    r.set({ settings: { extensionDataApis: false }, archive: [] })
    expect(r.broadcast).toHaveBeenCalledTimes(1)
  })
})

const showOn = (host: string) => [[{ conditions: [{ instanceType: 'declarativeContent.PageStateMatcher', pageUrl: { hostEquals: host } }], actions: [{ instanceType: 'declarativeContent.ShowAction' }] }]]

describe('a button switched off', () => {
  it('stays on until the extension switches it off, then shows only where a rule says, without isEnabled telling where', async () => {
    const r = rig()
    expect(r.disabled(1)).toBe(false)
    await r.call('action', 'disable')
    expect([r.disabled(1), r.disabled(2), r.disabled(undefined)]).toEqual([true, true, true])
    await r.call('declarativeContent', 'addRules', showOn('shown.example'))
    expect([r.disabled(1), r.disabled(2)]).toEqual([false, true])
    await expect(r.call('action', 'isEnabled', [1])).resolves.toBe(false)
    expect(r.engine.refreshActions).toHaveBeenCalledTimes(2)
    await r.call('declarativeContent', 'removeRules')
    expect(r.disabled(1)).toBe(true)
  })

  it('keeps the rules for the next launch, refuses what it does not take, and reads them again after an unload', async () => {
    const kept = new Map<string, string>()
    const first = rig(kept)
    await first.call('declarativeContent', 'addRules', showOn('shown.example'))
    await expect(first.call('declarativeContent', 'addRules', [[{ conditions: [], actions: [{ instanceType: 'declarativeContent.SetIcon' }] }]])).rejects.toThrow('puts no script')
    const next = rig(kept)
    await next.call('action', 'disable')
    expect([next.disabled(1), next.disabled(2)]).toEqual([false, true])
    await expect(next.call('declarativeContent', 'getRules')).resolves.toHaveLength(1)
    kept.clear()
    next.unload()
    await expect(next.call('declarativeContent', 'getRules')).resolves.toEqual([])
  })

  it('judges css on what the watch of the tab found, and draws the buttons again when that changes', async () => {
    const r = rig()
    await r.call('action', 'disable')
    await r.call('declarativeContent', 'addRules', [[{ conditions: [{ instanceType: 'declarativeContent.PageStateMatcher', pageUrl: { hostEquals: 'shown.example' }, css: ['video'] }], actions: [{ instanceType: 'declarativeContent.ShowAction' }] }]])
    expect(r.disabled(1)).toBe(true)
    expect(r.disabled(1)).toBe(true)
    expect(r.watches.map((watch) => [watch.tab, watch.selectors])).toEqual([[1, ['video']]])
    r.engine.refreshActions.mockClear()
    r.watches[0]!.listener(['video'])
    expect(r.engine.refreshActions).toHaveBeenCalledWith('default')
    expect(r.disabled(1)).toBe(false)
    // A tab whose address matches no condition is not watched at all.
    expect(r.disabled(2)).toBe(true)
    expect(r.watches).toHaveLength(1)
    // The tab went elsewhere: the watch ends, and what it says late counts for nothing.
    r.urls[1] = 'https://elsewhere.example/'
    expect(r.disabled(1)).toBe(true)
    expect(r.watches[0]!.stopped).toBe(true)
    r.watches[0]!.listener(['video'])
    r.urls[1] = 'https://shown.example/'
    expect(r.disabled(1)).toBe(true)
    r.close(1)
    expect(r.watches[1]!.stopped).toBe(true)
  })

  it('watches no tab of another profile', async () => {
    const r = rig()
    r.profiles[1] = 'work'
    await r.call('action', 'disable')
    await r.call('declarativeContent', 'addRules', [[{ conditions: [{ instanceType: 'declarativeContent.PageStateMatcher', pageUrl: { hostEquals: 'shown.example' }, css: ['video'] }], actions: [{ instanceType: 'declarativeContent.ShowAction' }] }]])
    expect(r.disabled(1)).toBe(true)
    expect(r.watches).toEqual([])
  })

  it('is behind the declarativeContent permission', () => {
    for (const method of ['addRules', 'getRules', 'removeRules']) {
      expect(shimAllowed({ permissions: ['declarativeContent'] }, 'declarativeContent', method)).toBe(true)
      expect(shimAllowed({ permissions: ['tabs'] }, 'declarativeContent', method)).toBe(false)
    }
    expect(shimAllowed({ permissions: ['declarativeContent'] }, 'declarativeContent', 'other')).toBe(false)
  })
})
