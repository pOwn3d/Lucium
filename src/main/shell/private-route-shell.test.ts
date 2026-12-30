// The shell side of the private contexts and containers of a profile whose proxy an extension drives: one private context per profile, a container
// session of its own for a secondary profile, the route given to the engine before any page is rebuilt, and the profile a private window follows.

import { describe, expect, it, vi } from 'vitest'
import { defaultSettings, type Settings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const { routeProfileOf } = await import('./windows')
const shell = methodsOf(Browser.prototype)

const VPN = 'a'.repeat(32)
const driven = { work: { proxyPilot: { id: VPN, name: 'VPN', server: 'proxy.example:443' } } }

function stateWith(settings: Partial<Settings> = {}) {
  const base = createInitialState({ now: 0, newId: () => 'x' })
  const home = base.spaces[0]!
  return { ...base, spaces: [home, { ...home, id: 'office', profileId: 'work' }], settings: { ...defaultSettings(), ...settings } }
}

function leaderWith(settings: Partial<Settings> = {}) {
  const state = stateWith(settings)
  // A context that takes whatever the window configures it with.
  const scope = (name: string) => new Proxy({ name, dispose: vi.fn(async () => undefined) } as Record<string, unknown>, { get: (target, prop) => (prop in target ? target[prop as string] : prop === 'then' ? undefined : () => undefined) })
  const engine = { openEphemeral: vi.fn((_window: string, profile: string) => scope(profile)) }
  const own: Record<string, unknown> = { store: { get: () => state }, engine, privateScopes: new Map(), scopeGuards: new Map(), group: new Set(), downloads: [] }
  const fake = fakeBrowser(own)
  own['leader'] = fake.self
  return { fake, own, engine, state }
}

describe('the private tabs of the normal windows', () => {
  it('live in one context per profile, made once, each on its own profile', () => {
    const { fake, engine } = leaderWith()
    const mine = shell['privateContext']!.call(fake.self, 'default')
    const work = shell['privateContext']!.call(fake.self, 'work')
    expect(work).not.toBe(mine)
    expect(shell['privateContext']!.call(fake.self, 'work')).toBe(work)
    expect(engine.openEphemeral.mock.calls).toEqual([['main', 'default'], ['main', 'work']])
  })

  it('refuse web notifications without asking, and ask for the rest', () => {
    const policies: Array<{ lookup(origin: string, permission: string): string | undefined }> = []
    const scope = new Proxy({} as Record<string, unknown>, { get: (_t, prop) => (prop === 'setPermissionPolicy' ? (policy: (typeof policies)[number]) => policies.push(policy) : prop === 'then' ? undefined : () => undefined) })
    const { fake } = leaderWith()
    Object.assign(fake.self, { engine: { openEphemeral: () => scope } })
    shell['privateContext']!.call(fake.self, 'default')
    expect(policies[0]!.lookup('https://a.example', 'notifications')).toBe('deny')
    expect(policies[0]!.lookup('https://a.example', 'geolocation')).toBeUndefined()
  })

  it('are all erased with the last private tab', () => {
    const { fake, own } = leaderWith()
    const contexts = ['default', 'work'].map((id) => shell['privateContext']!.call(fake.self, id) as { dispose: ReturnType<typeof vi.fn> })
    own['eraseUnusedPrivateContext'] = shell['eraseUnusedPrivateContext']
    shell['releasePrivateContext']!.call(fake.self, true)
    for (const context of contexts) expect(context.dispose).toHaveBeenCalledTimes(1)
    expect((own['privateScopes'] as Map<string, unknown>).size).toBe(0)
  })

  it('name their session by the profile of their space, so a page moved to another profile is made again', () => {
    const { fake } = leaderWith({ profiles: driven })
    Object.assign(fake.self, { isPrivate: () => false, containerKeyOf: () => '' })
    const key = (spaceId: string) => shell['sessionKeyOf']!.call(fake.self, { private: true, spaceId })
    expect(key('office')).toBe('private:work')
    expect(key('office')).not.toBe(key(stateWith().spaces[0]!.id))
  })
})

describe('the downloads of a private tab', () => {
  it('are marked private, so that the file library never lists them; those of a container are not', () => {
    const listeners: Array<(download: unknown, pageId: unknown) => void> = []
    const scope = new Proxy({} as Record<string, unknown>, { get: (_t, prop) => (prop === 'onDownload' ? (listener: (typeof listeners)[number]) => listeners.push(listener) : prop === 'then' ? undefined : () => undefined) })
    const noted: unknown[] = []
    const { fake } = leaderWith()
    Object.assign(fake.self, { noteDownload: (download: unknown) => noted.push(download), privateScopes: new Map(), containerScopes: new Map(), engine: { openEphemeral: () => scope, openContainer: () => scope } })
    shell['privateContext']!.call(fake.self, 'default')
    shell['containerContext']!.call(fake.self, 'bank')
    for (const listener of listeners) listener({ id: 'dl' }, undefined)
    expect(noted).toEqual([{ id: 'dl', private: true }, { id: 'dl' }])
  })

  it('are marked private in a private window too', () => {
    const fake = fakeBrowser({ downloads: [], dismissedDownloads: new Set(), downloadSources: new Map(), isPrivate: () => true })
    shell['noteDownload']!.call(fake.self, { id: 'dl', state: 'completed' }, undefined)
    expect((fake.self as unknown as { downloads: unknown[] }).downloads).toEqual([{ id: 'dl', state: 'completed', private: true }])
  })
})

describe('what a private tab saves', () => {
  it('is private: the tab on screen is, or the window', () => {
    const { fake, own, state } = leaderWith()
    const ask = () => shell['capturingPrivately']!.call(fake.self)
    Object.assign(fake.self, { isPrivate: () => false })
    expect(ask()).toBe(false)
    const tab = { id: 't', spaceId: state.activeSpaceId, url: 'https://a.example', title: 'A', private: true }
    own['store'] = { get: () => ({ ...state, tabs: [tab], activeTabBySpace: { [state.activeSpaceId]: 't' } }) }
    Object.assign(fake.self, { store: own['store'] })
    expect(ask()).toBe(true)
    Object.assign(fake.self, { isPrivate: () => true, store: { get: () => state } })
    expect(ask()).toBe(true)
  })

  it('is private when any pane of the split on screen is: a region may be taken in that one', () => {
    const { fake, state } = leaderWith()
    const tab = (id: string, isPrivate = false) => ({ id, spaceId: state.activeSpaceId, url: 'https://a.example', title: id, ...(isPrivate ? { private: true } : {}) })
    const shown = { ...state, tabs: [tab('a'), tab('b', true), tab('c', true)], splits: [{ id: 's', tabIds: ['a', 'b'] }], activeTabBySpace: { [state.activeSpaceId]: 'a' } }
    Object.assign(fake.self, { isPrivate: () => false, store: { get: () => shown } })
    expect(shell['capturingPrivately']!.call(fake.self)).toBe(true)
    // A private tab that is not on screen changes nothing.
    Object.assign(fake.self, { store: { get: () => ({ ...shown, splits: [] }) } })
    expect(shell['capturingPrivately']!.call(fake.self)).toBe(false)
  })
})

describe('the pages of a container', () => {
  it('have the session of their profile while it is driven, and the shared one else', () => {
    const { fake, state } = leaderWith({ profiles: driven })
    Object.assign(fake.self, { isPrivate: () => false, containerKeyOf: () => 'bank' })
    const key = (spaceId: string) => shell['sessionKeyOf']!.call(fake.self, { spaceId })
    expect(key('office')).toBe('container:bank.work')
    expect(key(state.spaces[0]!.id)).toBe('container:bank')
  })
})

describe('the route given to the engine', () => {
  it('is configured before the pages are rebuilt', () => {
    const state = stateWith({ profiles: driven })
    const order: string[] = []
    const stop = new Error('the rest of the sync needs a real window')
    const fake = fakeBrowser({ store: { get: () => state }, pages: new Map(), runtime: { tabs: {} } })
    Object.assign(fake.self, {
      followRoutes: () => void order.push('routes'),
      rebuildPagesOfChangedSession: () => {
        order.push('rebuild')
        throw stop
      }
    })
    expect(() => shell['sync']!.call(fake.self)).toThrow(stop)
    expect(order).toEqual(['routes', 'rebuild'])
  })

  it('is told again when the profiles change, and only then, by the main window alone', () => {
    let state = stateWith()
    const fake = fakeBrowser({ store: { get: () => state }, routedProfiles: null, isSecondary: () => false })
    shell['followRoutes']!.call(fake.self)
    shell['followRoutes']!.call(fake.self)
    state = { ...state, settings: { ...state.settings, profiles: driven } }
    shell['followRoutes']!.call(fake.self)
    expect(fake.names().filter((name) => name === 'configureNetwork')).toHaveLength(2)
    const second = fakeBrowser({ store: { get: () => state }, routedProfiles: null, isSecondary: () => true })
    shell['followRoutes']!.call(second.self)
    expect(second.names()).not.toContain('configureNetwork')
  })
})

describe('the profile a private window follows', () => {
  it('is the one of the space on screen in the window it was opened from', () => {
    const state = { ...stateWith(), activeSpaceId: 'office' }
    expect(routeProfileOf({ kind: 'main', store: { get: () => state }, browser: {} } as never)).toBe('work')
  })

  it('is the same as the private window it was opened from', () => {
    expect(routeProfileOf({ kind: 'private', store: { get: () => stateWith() }, browser: { routeProfile: 'work' } } as never)).toBe('work')
  })
})
