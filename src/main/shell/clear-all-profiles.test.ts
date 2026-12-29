// « Tout effacer » and « Nouvelle identité » on one profile of two, through the real `Browser.dispatch` over the real reducer: what the other
// profile holds (its archive, the tokens of its live folders) stays.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Folder, SidebarState } from '@shared/model'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { followLiveTokens, LiveTokens } from './live-tokens'
import { setSessionBackups, type SessionBackups } from './backups'

const tokenPath = join(mkdtempSync(join(tmpdir(), 'lucium-tokens-')), 'tokens.json')
const box = { available: () => true, seal: (data: Buffer) => data, open: (data: Buffer) => data }
const tokens = new LiveTokens(tokenPath, () => box as never)
vi.mock('./live-tokens-electron', () => ({ liveTokenStore: () => tokens }))
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const { setLockService } = await import('../lock-service')
const shell = methodsOf(Browser.prototype)

const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
const folder = (spaceId: string, host: string): Folder => ({ id: `f-${host}`, spaceId, name: host, collapsed: false, live: { source: { kind: 'gitlab', host, mode: 'mine' } } }) as unknown as Folder

/** Two spaces of two profiles (« travail » and the default one), an archived tab and a live folder in each. */
function twoProfiles() {
  let state = reduce(createInitialState(ctx), { type: 'space/create', name: 'Travail', emoji: '💼', hue: 200 }, ctx)
  const [home, work] = state.spaces.map((space) => space.id) as [string, string]
  state = { ...state, spaces: state.spaces.map((s) => (s.id === work ? { ...s, profileId: 'travail' } : s)) }
  for (const spaceId of [home, work]) state = reduce(state, { type: 'archive/add', url: `https://archive.example/${spaceId}`, title: 'Archived', spaceId, source: 'manual' }, ctx)
  state = { ...state, folders: [folder(home, 'git.home.example'), folder(work, 'git.work.example')], activeSpaceId: work }
  return { state, home, work }
}

function windowOver(initial: SidebarState, locked: string[] = []) {
  let state = initial
  setLockService({ lockedSpaces: () => locked, isAppLocked: () => false, isSpaceLocked: (id: string) => locked.includes(id), view: () => ({ appLocked: false, lockedSpaces: locked }) } as never)
  const listeners: Array<(s: SidebarState) => void> = []
  const store = {
    get: () => state,
    subscribe: (listener: (s: SidebarState) => void) => (listeners.push(listener), () => undefined),
    dispatch: (action: Action) => {
      state = reduce(state, action, ctx)
      for (const listener of listeners) listener(state)
    },
    root: () => store
  }
  const fake = fakeBrowser({
    store, pages: new Map(), group: new Set(), isPrivate: () => false, engine: { clearProfileData: async () => undefined }, eraseProfileHistory: () => true,
    eraseHistory: shell['eraseHistory'], clearProfile: shell['clearProfile'], clearEverything: shell['clearEverything'], forgetClosedTabs: shell['forgetClosedTabs'], dispatch: shell['dispatch']
  })
  followLiveTokens(store, () => tokens)
  return { run: (method: 'clearEverything' | 'newIdentity') => shell[method]!.call(fake.self, 'profile') as Promise<unknown>, state: () => state, dispatch: store.dispatch }
}

const giveTokens = (): void => {
  tokens.set('git.home.example', 'glpat-test-home-token-000000')
  tokens.set('git.work.example', 'glpat-test-work-token-000000')
}

afterEach(() => {
  setLockService(null)
  setSessionBackups(null)
  vi.restoreAllMocks()
  tokens.keepOnly(new Set())
})

describe.each(['clearEverything', 'newIdentity'] as const)('%s on one profile of two', (method) => {
  it('keeps the archive and the token of the other profile', async () => {
    const { state, home } = twoProfiles()
    giveTokens()
    const win = windowOver(state)
    await win.run(method)
    expect(win.state().archive.map((entry) => entry.spaceId)).toEqual([home])
    expect([tokens.has('git.home.example'), tokens.has('git.work.example')]).toEqual([true, false])
  })
})

describe('the token of a live folder of a space put aside', () => {
  it('stays while the space is aside, comes back with it, and goes with the session', () => {
    const { state, work } = twoProfiles()
    giveTokens()
    const win = windowOver(state)
    win.dispatch({ type: 'space/aside', id: work })
    expect(win.state().spaces.map((s) => s.id)).not.toContain(work)
    expect(tokens.has('git.work.example')).toBe(true)
    win.dispatch({ type: 'session/delete', id: win.state().sessions[0]!.id })
    expect(tokens.has('git.work.example')).toBe(false)
  })

  it('stays when « Tout effacer » erases another profile, and goes when it erases its own', async () => {
    const { state, home, work } = twoProfiles()
    for (const [kept, erasedSpace] of [[true, work], [false, home]] as const) {
      giveTokens()
      const win = windowOver(state)
      win.dispatch({ type: 'space/aside', id: home })
      if (erasedSpace === home) win.dispatch({ type: 'space/create', name: 'Autre', emoji: '🏠', hue: 1 })
      await win.run('clearEverything')
      expect(tokens.has('git.home.example')).toBe(kept)
    }
  })
})

describe('a new identity with a copy of the session that cannot be cleaned', () => {
  it('closes the tabs all the same, then says tabs remain', async () => {
    const { state, work } = twoProfiles()
    const withTab = reduce(state, { type: 'tab/open', url: 'https://travail.example/', spaceId: work, background: true } as Action, ctx)
    setSessionBackups({ forgetProfiles: () => ({ rewritten: 0, left: 1 }) } as unknown as SessionBackups)
    const win = windowOver(withTab)
    await expect(win.run('newIdentity')).rejects.toThrow()
    expect(win.state().tabs.filter((tab) => tab.spaceId === work)).toEqual([])
  })
})
