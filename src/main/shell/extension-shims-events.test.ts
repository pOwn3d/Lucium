// The events of the history and of the favourites that extensions are told of, `chrome.sidePanel.close` / `getLayout`, and who may ask what.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shimAllowed } from '@shared/chrome-compat'

const lock = { app: false, spaces: new Set<string>() }
vi.mock('electron', () => ({
  app: { getPath: () => '/nonexistent/lucium-test', once: () => {}, on: () => {} },
  BrowserWindow: { getFocusedWindow: () => null }
}))
vi.mock('../lock-service', () => ({
  getLockService: () => ({ isAppLocked: () => lock.app, view: () => (lock.spaces.size > 0 ? { appLocked: false, lockedSpaces: [...lock.spaces] } : undefined), lockedSpaces: () => [...lock.spaces] })
}))

const { ExtensionShims } = await import('./extension-shims')

const EXT = 'abcdefghijklmnopabcdefghijklmnop'
const pin = { id: 'p', spaceId: 's', pinned: true, url: 'https://a.example/', title: 'A', createdAt: 1 }

function rig() {
  let state = {
    settings: { extensionDataApis: true },
    spaces: [{ id: 's', name: 'S', emoji: '', profileId: 'default' }, { id: 'w', name: 'W', emoji: '', profileId: 'work' }],
    favorites: [] as object[],
    folders: [] as object[],
    tabs: [pin] as Array<Record<string, unknown>>,
    archive: [] as object[],
    splits: [] as object[],
    sessions: [] as object[],
    activeTabBySpace: {} as Record<string, string | null>
  }
  const subscribers: Array<(next: typeof state) => void> = []
  const watchers: Array<(profileId: string, change: object) => void> = []
  const engine = {
    setTabFactsProvider: () => {},
    setActionDisabledProvider: () => {},
    tabOrderChanged: () => {},
    onTabClosed: () => {},
    onDownload: () => {},
    onContextGone: () => {},
    profileOfTab: (tab: number) => (tab === 7 ? 'default' : undefined),
    pageIdOfTabNumber: () => 'p',
    takeLifecycle: vi.fn(async () => [{ event: 'onStartup' }])
  }
  const closeSidePanelOf = vi.fn()
  const window = { closeSidePanelOf, ownsPage: () => true }
  const browser = { windows: () => [window], browserOfWindow: () => window, windowId: () => 1 }
  const history = { of: () => ({}), watch: (watcher: never) => void watchers.push(watcher) }
  const shims = new ExtensionShims(browser as never, engine as never, { get: () => state, subscribe: (listener: never) => void subscribers.push(listener) } as never, history as never)
  const broadcast = vi.spyOn(shims as unknown as { broadcast: (...args: unknown[]) => void }, 'broadcast').mockImplementation(() => {})
  const set = (patch: object): void => {
    state = { ...state, ...patch }
    for (const listener of subscribers) listener(state)
  }
  const call = (api: string, method: string, args: unknown[] = []) => shims.handle({ extensionId: EXT, profileId: 'default', context: 'worker:1', api, method, args })
  const happened = (profileId: string, change: object): void => watchers.forEach((watcher) => watcher(profileId, change))
  const told = () => broadcast.mock.calls.map(([profileId, , event, args]) => [profileId, event, (args as unknown[])[0]])
  return { call, set, happened, broadcast, told, closeSidePanelOf, engine, watchers }
}

beforeEach(() => {
  lock.app = false
  lock.spaces.clear()
})

const visit = { kind: 'visited', entry: { url: 'https://v.example/', title: 'V', visitCount: 2, lastVisitAt: 5 } }

describe('chrome.history events', () => {
  it('are sent from the first listener, once, to the profile of the history that changed', async () => {
    const r = rig()
    r.happened('default', visit)
    expect(r.watchers).toHaveLength(0)
    await r.call('history', 'listen')
    await r.call('history', 'listen')
    expect(r.watchers).toHaveLength(1)
    r.happened('work', visit)
    r.happened('default', { kind: 'removed', all: false, urls: ['https://v.example/'] })
    expect(r.told()).toEqual([
      ['work', 'onVisited', expect.objectContaining({ url: 'https://v.example/', title: 'V', visitCount: 2, lastVisitTime: 5 })],
      ['default', 'onVisitRemoved', { allHistory: false, urls: ['https://v.example/'] }]
    ])
  })

  it('are kept to Lucium with the switch of the data off, and while it is locked', async () => {
    const r = rig()
    await r.call('history', 'listen')
    lock.app = true
    r.happened('default', visit)
    lock.app = false
    r.set({ settings: { extensionDataApis: false } })
    r.happened('default', visit)
    expect(r.broadcast).not.toHaveBeenCalled()
  })

  it('need the permission of their API', () => {
    for (const api of ['history', 'bookmarks']) {
      expect(shimAllowed({ permissions: [api] }, api, 'listen')).toBe(true)
      expect(shimAllowed({ permissions: ['tabs'] }, api, 'listen')).toBe(false)
    }
  })
})

describe('chrome.bookmarks events', () => {
  it('say what a profile gains and loses, and nothing of the pages browsed in a pinned tab', async () => {
    const r = rig()
    await r.call('bookmarks', 'listen')
    r.set({ tabs: [{ ...pin, url: 'https://a.example/inbox', title: '(3) A' }] })
    expect(r.broadcast).not.toHaveBeenCalled()
    r.set({ tabs: [{ ...pin, url: 'https://a.example/inbox', title: '(3) A', customTitle: 'Courrier' }] })
    expect(r.told()).toEqual([['default', 'onChanged', 'pin-p']])
    r.broadcast.mockClear()
    r.set({ favorites: [{ id: 'f', url: 'https://f.example/', title: 'F', profileId: 'work' }] })
    expect(r.told()).toEqual([['work', 'onCreated', 'fav-f']])
    r.broadcast.mockClear()
    r.set({ tabs: [] })
    expect(r.told()).toEqual([['default', 'onRemoved', 'pin-p']])
  })

  it('say nothing of what a locked space holds', async () => {
    const r = rig()
    await r.call('bookmarks', 'listen')
    lock.spaces.add('w')
    r.set({ tabs: [pin, { ...pin, id: 'q', spaceId: 'w', url: 'https://secret.example/' }] })
    expect(r.broadcast).not.toHaveBeenCalled()
    r.set({ tabs: [pin] })
    expect(r.broadcast).not.toHaveBeenCalled()
  })

  it('are silent with the switch off and while the application is locked', async () => {
    const r = rig()
    await r.call('bookmarks', 'listen')
    lock.app = true
    r.set({ tabs: [] })
    lock.app = false
    r.set({ settings: { extensionDataApis: false }, tabs: [pin] })
    expect(r.broadcast).not.toHaveBeenCalled()
  })
})

describe('chrome.sidePanel.close and getLayout', () => {
  it('closes only through the extension’s own identity, with a tab or a window named', async () => {
    const r = rig()
    await r.call('sidePanel', 'close', [{ windowId: 1 }])
    expect(r.closeSidePanelOf).toHaveBeenCalledWith(EXT, 'default', undefined)
    await r.call('sidePanel', 'close', [{ tabId: 7 }])
    expect(r.closeSidePanelOf).toHaveBeenLastCalledWith(EXT, 'default', 'p')
    await expect(r.call('sidePanel', 'close', [{}])).rejects.toThrow('At least one of')
    await expect(r.call('sidePanel', 'close', [{ tabId: 8 }])).rejects.toThrow('No tab with id: 8.')
    expect(r.closeSidePanelOf).toHaveBeenCalledTimes(2)
    await expect(r.call('sidePanel', 'getLayout')).resolves.toEqual({ side: 'right' })
  })
})

describe('the load of a Manifest V2 background page', () => {
  it('is asked of the engine for the caller’s own extension and profile', async () => {
    const r = rig()
    await expect(r.call('events', 'lifecycle')).resolves.toEqual([{ event: 'onStartup' }])
    expect(r.engine.takeLifecycle).toHaveBeenCalledWith(EXT, 'default')
    expect(shimAllowed({}, 'events', 'lifecycle')).toBe(true)
  })
})
