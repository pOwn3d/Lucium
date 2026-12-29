import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { frenchSpaces } from '@shared/french-typography'
import { ERASE_LIMIT_MS, EngineSilentError, eraseBrowsingHistory, eraseProfile, eraseProfiles, type BrowsingHistoryDeps, type ProfileEraseDeps } from './profile-erase'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { sessionTranslations } from '../translate/memory'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { KeptCopies, setKeptCopies } from '../kept-copies'
import { setSessionBackups, type SessionBackups } from './backups'
import { askAndClear } from './clear-everything'
import { clearSiteFor, type SiteDataEnvironment } from './site-data'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The shell reaches Electron only when a method runs: Browser.eraseHistory runs here on a stand-in (browser-fake.test-support.ts).
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

afterEach(() => vi.restoreAllMocks())

const deps = (over: Partial<ProfileEraseDeps> = {}): ProfileEraseDeps & { calls: string[] } => {
  const calls: string[] = []
  return {
    calls,
    eraseOfflineCopies: (id) => (calls.push(`copies:${id}`), true),
    clearEngine: async (id) => void calls.push(`engine:${id}`),
    eraseHistory: (id) => (calls.push(`history:${id}`), true),
    reloadTabs: (id) => void calls.push(`reload:${id}`),
    ...over
  }
}

describe('the translations of the session', () => {
  const kept = (): void => sessionTranslations.set('https://journal.example\u0001bergamot:fr-en@1', 'Bonjour', 'Hello')

  it('go when a profile is erased, even when its session cannot be cleared', async () => {
    kept()
    await eraseProfile(deps(), 'travail')
    expect(sessionTranslations.size).toBe(0)
    kept()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(eraseProfile(deps({ clearEngine: () => Promise.reject(new Error('session busy')) }), 'travail')).rejects.toThrow()
    expect(sessionTranslations.size).toBe(0)
  })

  it('go when the browsing history is erased, even when the erasure throws', () => {
    const history = (eraseHistory: () => boolean): BrowsingHistoryDeps => ({ eraseHistory, recentSites: () => [], forgetRecentSites: () => undefined, offeredSearchSites: () => [], forgetOfferedSearchSites: () => undefined, askedFloatSites: () => [], forgetAskedFloatSites: () => undefined, forgetSiteVisits: () => undefined })
    kept()
    eraseBrowsingHistory(history(() => true), 'travail')
    expect(sessionTranslations.size).toBe(0)
    kept()
    expect(() => eraseBrowsingHistory(history(() => {
      throw new Error('disk')
    }), 'travail')).toThrow('disk')
    expect(sessionTranslations.size).toBe(0)
  })
})

describe('erasing a profile', () => {
  it.each([
    ['nothing else was kept', true, true],
    ['the offline copies were kept', false, false]
  ])('names a silent session as such only when %s', async (_case, copiesGone, silent) => {
    vi.useFakeTimers()
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    let thrown: unknown
    void eraseProfile(deps({ clearEngine: () => new Promise<never>(() => {}), eraseOfflineCopies: () => copiesGone }), 'travail').catch((failure: unknown) => (thrown = failure))
    await vi.advanceTimersByTimeAsync(ERASE_LIMIT_MS)
    expect(thrown).toBeInstanceOf(Error)
    expect(thrown instanceof EngineSilentError).toBe(silent)
    error.mockRestore()
    vi.useRealTimers()
  })

  it('clears the session and the history of that profile, then reloads its tabs', async () => {
    const d = deps()
    await eraseProfile(d, 'travail')
    expect(d.calls).toEqual(['copies:travail', 'engine:travail', 'history:travail', 'reload:travail'])
  })

  it('still erases the history when the session cannot be cleared, says so, logs it, and leaves the tabs alone', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const d = deps({ clearEngine: () => Promise.reject(new Error('session busy')) })
    await expect(eraseProfile(d, 'travail')).rejects.toThrow('Impossible d’effacer les cookies et le stockage (session busy) de ce profil.')
    expect(d.calls).toEqual(['copies:travail', 'history:travail'])
    expect(error).toHaveBeenCalledWith(expect.stringContaining('travail'), expect.any(Error))
  })

  it('still clears the session and reloads when the history cannot be erased, and names the history in the error', async () => {
    const d = deps({ eraseHistory: (id) => (d.calls.push(`history:${id}`), false) })
    await expect(eraseProfile(d, 'travail')).rejects.toThrow('Impossible d’effacer l’historique de ce profil.')
    expect(d.calls).toEqual(['copies:travail', 'engine:travail', 'history:travail', 'reload:travail'])
  })

  it('names the offline copies that stayed, after erasing all the rest', async () => {
    const d = deps({ eraseOfflineCopies: () => false })
    await expect(eraseProfile(d, 'travail')).rejects.toThrow('Impossible d’effacer les copies hors ligne de ce profil.')
    expect(d.calls).toEqual(['engine:travail', 'history:travail', 'reload:travail'])
  })

  it('names both when neither could be erased', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const d = deps({ clearEngine: () => Promise.reject('refus'), eraseHistory: () => false })
    await expect(eraseProfile(d, 'x')).rejects.toThrow('Impossible d’effacer les cookies et le stockage (refus) et l’historique de ce profil.')
  })

  it('says it in one sentence of the language of the interface, not in French pieces joined', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      setLanguage('en')
      await expect(eraseProfile(deps({ clearEngine: () => Promise.reject('refused'), eraseHistory: () => false }), 'x')).rejects.toThrow('Couldn’t erase the cookies and storage (refused) or the history of this profile.')
      await expect(eraseProfiles(async () => Promise.reject(new Error('x')), ['a', 'b'])).rejects.toThrow('Couldn’t clean the profiles a, b.')
    } finally {
      setLanguage('fr')
    }
  })
})

describe('the final notice of « Tout effacer » and « Nouvelle identité » with an unreadable copy of the state', () => {
  const warning = t('profile-erase.une-copie-illisible-de-l-etat-est-gardee')

  // The whole flow of the menu over the shell's own erasures and real files: `said` holds every notice in order, the last one is what stays on screen.
  const flow = async (kind: 'everything' | 'identity', clearEngine = async (): Promise<void> => undefined) => {
    const root = mkdtempSync(join(tmpdir(), 'lucium-erase-notice-'))
    const statePath = join(root, 'Lucium', 'state.json')
    const corrupt = `${statePath}.corrupt-1700000000000`
    mkdirSync(join(root, 'Lucium'))
    writeFileSync(corrupt, '{"tabs": [')
    setKeptCopies(new KeptCopies({ dataDir: join(root, 'Lucium'), copiesDir: join(root, 'copies'), statePath, ownsUnnamed: true }))
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const state = createInitialState({ now: 0, newId: () => 'x' })
    const said: Array<[string, string | undefined]> = []
    const fake = fakeBrowser({
      store: { get: () => state }, group: new Set(), isPrivate: () => false, engine: { clearProfileData: clearEngine }, history: { erase: () => true }, forgetClosedPages: () => true,
      dispatch: () => undefined, showToast: (message: string) => void said.push([message, undefined]),
      eraseHistory: shell['eraseHistory'], eraseProfileHistory: shell['eraseProfileHistory'], clearProfile: shell['clearProfile'], clearEverything: shell['clearEverything'], forgetSettingsOfSites: shell['forgetSettingsOfSites'], forgetClosedTabs: shell['forgetClosedTabs']
    })
    await askAndClear(kind, {
      state: () => state, isPrivate: () => false, ask: async () => 0, openWindow: () => undefined,
      run: (what, scope, kept) => shell[what === 'identity' ? 'newIdentity' : 'clearEverything']!.call(fake.self, scope, kept) as Promise<unknown>,
      notify: (message, detail) => void said.push([message, detail])
    })
    const left = existsSync(corrupt)
    setKeptCopies(null)
    rmSync(root, { recursive: true, force: true })
    vi.restoreAllMocks()
    return { said, left }
  }

  it('says nothing of a copy that « Tout effacer » removes with the archive', async () => {
    expect(await flow('everything')).toEqual({ said: [[t('clear-all.donnees-effacees'), undefined]], left: false })
  })

  it('says that the copy is kept when « Tout effacer » stops before removing it', async () => {
    const { said, left } = await flow('everything', () => Promise.reject(new Error('engine')))
    expect(left).toBe(true)
    expect(said.at(-1)![1]).toBe(warning)
  })

  it('says nothing of a copy that the new identity removes', async () => {
    expect(await flow('identity')).toEqual({ said: [[t('clear-all.nouvelle-identite-prete'), undefined]], left: false })
  })

  it('says that the copy is kept when the new identity stops before removing it', async () => {
    const { said, left } = await flow('identity', () => Promise.reject(new Error('engine')))
    expect(left).toBe(true)
    expect(said.at(-1)![1]).toBe(warning)
  })
})

describe('Browser.clearProfile', () => {
  it('reloads the tabs of the profile in every window of the group, not only in the one that erases', async () => {
    const reloaded: string[] = []
    const page = (name: string) => ({ reload: () => void reloaded.push(name) })
    const state = { settings: { siteDataRecents: [], searchDiscoverySeen: [], miniWindowAsked: [] }, spaces: [{ id: 'work-space', profileId: 'travail' }, { id: 'home-space', profileId: 'default' }], tabs: [{ id: 'a', spaceId: 'work-space' }, { id: 'b', spaceId: 'work-space' }, { id: 'c', spaceId: 'home-space' }] }
    const here = { pages: new Map([['a', page('a here')], ['c', page('c here')]]) }
    const second = { pages: new Map([['b', page('b in the second window')], ['c', page('c in the second window')]]) }
    const fake = fakeBrowser({ ...here, store: { get: () => state }, group: new Set([here, second]), engine: { clearProfileData: () => Promise.resolve() }, eraseProfileHistory: () => true, eraseHistory: shell['eraseHistory'] })
    await shell['clearProfile']!.call(fake.self, 'travail')
    expect(reloaded).toEqual(['a here', 'b in the second window'])
  })
})

describe('Browser.clearEverything (« Tout effacer »)', () => {
  const state = { activeSpaceId: 'work-space', settings: { clearAllKeepHosts: ['exemple.org'], siteDataRecents: ['visite.example'], searchDiscoverySeen: ['vu.example'], miniWindowAsked: [] }, spaces: [{ id: 'work-space', profileId: 'travail' }, { id: 'home-space', profileId: 'default' }], tabs: [], sessions: [] }
  const make = (over: Record<string, unknown> = {}) => {
    const cleared: Array<{ id: string; keep: unknown }> = []
    const dispatched: Array<Record<string, unknown>> = []
    const fake = fakeBrowser({ store: { get: () => state }, group: new Set(), isPrivate: () => false, engine: { clearProfileData: async (id: string, keep: unknown) => void cleared.push({ id, keep }) }, eraseProfileHistory: () => true, eraseHistory: shell['eraseHistory'], dispatch: (action: Record<string, unknown>) => void dispatched.push(action), clearProfile: shell['clearProfile'], forgetClosedTabs: shell['forgetClosedTabs'], forgetSettingsOfSites: shell['forgetSettingsOfSites'], ...over })
    return { fake, cleared, dispatched }
  }

  it('erases the profile in front and hands the engine the list of spared sites', async () => {
    const { fake, cleared } = make()
    expect(await shell['clearEverything']!.call(fake.self, 'profile')).toBe(1)
    // Mutation: dropping the list from the engine call makes this fail.
    expect(cleared).toEqual([{ id: 'travail', keep: ['exemple.org'] }])
  })

  it('empties the “Récents” list and the sites offered their search, which hold hosts of visited pages', async () => {
    const { fake, dispatched } = make()
    await shell['clearEverything']!.call(fake.self, 'profile')
    // Mutation: erasing the history without `eraseHistory` (the bare profile history) leaves both lists and fails this.
    expect(dispatched).toEqual([{ type: 'settings/update', patch: { siteDataRecents: [] } }, { type: 'settings/update', patch: { searchDiscoverySeen: [] } }, { type: 'permission/forget-visits' }, { type: 'archive/clear', keepSpaces: ['home-space'] }])
  })

  it('takes the tabs and archive of the profile out of the copies of the session and of the state: nothing restores them', async () => {
    const asked: Array<[string, string[], string[]]> = []
    setSessionBackups({ forgetProfiles: (ids: ReadonlySet<string>, spaces: ReadonlySet<string>) => (asked.push(['session', [...ids], [...spaces]]), { rewritten: 1, left: 0 }) } as unknown as SessionBackups)
    setKeptCopies({ forgetSiteSettings: () => true, forget: (erasure: { kind: string; profileIds: ReadonlySet<string> }, spaces: ReadonlySet<string>) => (asked.push([erasure.kind, [...erasure.profileIds], [...spaces]]), true) } as unknown as KeptCopies)
    try {
      const { fake } = make()
      await shell['clearEverything']!.call(fake.self, 'profile')
      expect(asked).toEqual([['session', ['travail'], ['work-space']], ['profiles', ['travail'], ['work-space']]])
    } finally {
      setSessionBackups(null)
      setKeptCopies(null)
    }
  })

  it('says so when a copy still holds the tabs', async () => {
    setSessionBackups({ forgetProfiles: () => ({ rewritten: 0, left: 1 }) } as unknown as SessionBackups)
    try {
      const { fake } = make()
      await expect(shell['clearEverything']!.call(fake.self, 'profile')).rejects.toThrow(t('profile-erase.des-onglets-restent-dans-des-copies'))
    } finally {
      setSessionBackups(null)
    }
  })

  it('keeps the archive when the history box is left unticked, or when the erasure fails', async () => {
    const unticked = make()
    await shell['clearEverything']!.call(unticked.fake.self, 'profile', undefined, { scope: 'profile', period: 'all', history: false, siteData: false, cache: true, now: 1 })
    expect(unticked.dispatched.map((action) => action.type)).not.toContain('archive/clear')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const failed = make({ engine: { clearProfileData: () => Promise.reject(new Error('busy')) } })
    await expect(shell['clearEverything']!.call(failed.fake.self, 'profile')).rejects.toThrow()
    expect(failed.dispatched.map((action) => action.type)).not.toContain('archive/clear')
  })

  it('erases every profile a space uses when the confirmation chose them all', async () => {
    const { fake, cleared } = make()
    expect(await shell['clearEverything']!.call(fake.self, 'all')).toBe(2)
    expect(cleared.map((c) => c.id).sort()).toEqual(['default', 'travail'])
    expect(cleared.every((c) => (c.keep as string[])[0] === 'exemple.org')).toBe(true)
  })

  it('is refused in a private window, which holds no profile data', async () => {
    const { fake, cleared } = make({ isPrivate: () => true })
    await expect(shell['clearEverything']!.call(fake.self, 'profile')).rejects.toThrow('fenêtre privée')
    expect(cleared).toEqual([])
  })

  it('names the profile that kept something and still erases the others', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const cleared: string[] = []
    const { fake } = make({ engine: { clearProfileData: async (id: string) => (id === 'travail' ? Promise.reject(new Error('busy')) : void cleared.push(id)) } })
    await expect(shell['clearEverything']!.call(fake.self, 'all')).rejects.toThrow('travail')
    expect(cleared).toEqual(['default'])
  })
})

describe('the sessions the containers share, when profiles are erased', () => {
  const asked = async (activeSpaceId: string, scope: string, spaces = [{ id: 'work-space', profileId: 'travail' }, { id: 'home-space', profileId: 'default' }]): Promise<Array<[string, boolean]>> => {
    const calls: Array<[string, boolean]> = []
    const state = { activeSpaceId, settings: { profiles: {}, clearAllKeepHosts: [], siteDataRecents: [], searchDiscoverySeen: [], miniWindowAsked: [] }, spaces, tabs: [], sessions: [] }
    const fake = fakeBrowser({ store: { get: () => state }, group: new Set(), isPrivate: () => false, engine: { clearProfileData: async (id: string, _keep: unknown, shared: boolean) => void calls.push([id, shared]) }, eraseProfileHistory: () => true, eraseHistory: shell['eraseHistory'], dispatch: () => undefined, clearProfile: shell['clearProfile'], forgetClosedTabs: shell['forgetClosedTabs'], forgetSettingsOfSites: shell['forgetSettingsOfSites'], takesSharedContainers: shell['takesSharedContainers'] })
    await shell['clearEverything']!.call(fake.self, scope)
    return calls.sort()
  }

  it('go with « every profile »', async () => {
    expect(await asked('work-space', 'all')).toEqual([['default', true], ['travail', true]])
  })

  it('go with the only profile that has spaces, when it is not the main one', async () => {
    expect(await asked('work-space', 'profile', [{ id: 'work-space', profileId: 'travail' }])).toEqual([['travail', true]])
  })

  it('go too when the quit wipes every profile', async () => {
    const calls: Array<[string, boolean]> = []
    const state = { settings: { profiles: {}, clearAllKeepHosts: [], siteDataClearOnCloseEnabled: true, siteDataClearOnQuit: true, siteDataClearOnQuitAll: true, siteDataClearOnClose: [] }, spaces: [{ id: 'work-space', profileId: 'travail' }, { id: 'home-space', profileId: 'default' }], sessions: [] }
    const fake = fakeBrowser({ store: { get: () => state }, isPrivate: () => false, clearTail: Promise.resolve(), engine: { clearProfileData: async (id: string, _keep: unknown, shared: boolean) => void calls.push([id, shared]) }, takesSharedContainers: shell['takesSharedContainers'], wipeProfileOnQuit: shell['wipeProfileOnQuit'] })
    expect(await shell['clearSitesOnQuit']!.call(fake.self)).toEqual([])
    expect(calls.sort()).toEqual([['default', true], ['travail', true]])
  })

  it('stay when the main profile alone is erased while another browses in them', async () => {
    expect(await asked('home-space', 'profile')).toEqual([['default', false]])
  })
})

describe('Browser.newIdentity (« Nouvelle identité »)', () => {
  const tab = (id: string, spaceId: string) => ({ id, spaceId, url: 'https://exemple.org/', title: id })
  const state = { activeSpaceId: 'work-space', settings: { clearAllKeepHosts: [], siteDataRecents: ['visite.example'], searchDiscoverySeen: [], miniWindowAsked: [] }, spaces: [{ id: 'work-space', profileId: 'travail' }, { id: 'home-space', profileId: 'default' }], tabs: [tab('a', 'work-space'), tab('b', 'home-space')], sessions: [] }
  const make = (clearProfileData: (id: string) => Promise<void>) => {
    const dispatched: unknown[] = []
    const fake = fakeBrowser({ store: { get: () => state }, group: new Set(), isPrivate: () => false, engine: { clearProfileData }, eraseProfileHistory: () => true, eraseHistory: shell['eraseHistory'], clearProfile: shell['clearProfile'], clearEverything: shell['clearEverything'], forgetClosedTabs: shell['forgetClosedTabs'], forgetSettingsOfSites: shell['forgetSettingsOfSites'], dispatch: (action: unknown) => void dispatched.push(action) })
    return { fake, dispatched }
  }

  it('erases, then closes the tabs of the profile in front and empties its archive', async () => {
    const { fake, dispatched } = make(async () => undefined)
    await shell['newIdentity']!.call(fake.self, 'profile')
    expect(dispatched.filter((a) => !['settings/update', 'permission/forget-visits'].includes((a as { type: string }).type))).toEqual([{ type: 'archive/clear', keepSpaces: ['home-space'] }, { type: 'tab/close', id: 'a' }, { type: 'archive/clear', keepSpaces: ['home-space'] }])
  })

  it('forgets the “Récents” hosts too', async () => {
    const { fake, dispatched } = make(async () => undefined)
    await shell['newIdentity']!.call(fake.self, 'profile')
    expect(dispatched).toContainEqual({ type: 'settings/update', patch: { siteDataRecents: [] } })
  })

  it('closes nothing when the erasure failed: the identity is not new', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { fake, dispatched } = make(() => Promise.reject(new Error('busy')))
    await expect(shell['newIdentity']!.call(fake.self, 'profile')).rejects.toThrow('travail')
    expect(dispatched.filter((a) => !['settings/update', 'permission/forget-visits'].includes((a as { type: string }).type))).toEqual([])
  })
})

describe('what was chosen for a site (zoom, permissions, language…)', () => {
  const ctx = { now: 0, newId: () => 'x' }
  const initial = (): SidebarState => {
    const base = createInitialState(ctx)
    return {
      ...base,
      settings: { ...base.settings, siteZoom: { 'visite.example': 1.5, 'autre.example': 2 }, siteLanguage: { 'visite.example': 'de' }, clearAllKeepHosts: [] },
      sitePermissions: { 'https://visite.example': { camera: 'allow' }, 'https://autre.example': { camera: 'deny' } }
    }
  }
  /** The shell's own erasures over the real reducer; `state()` is what they left. */
  const windowOver = (first: SidebarState, over: Record<string, unknown> = {}) => {
    let state = first
    const fake = fakeBrowser({
      store: { get: () => state }, group: new Set(), pages: new Map(), isPrivate: () => false, engine: { clearProfileData: async () => undefined }, history: { erase: () => true, of: () => ({ hosts: () => [], removeSite: () => 0 }) }, forgetClosedPages: () => true, containerKeyOf: () => '',
      dispatch: (action: Action) => void (state = reduce(state, action, ctx)),
      ...Object.fromEntries(['eraseHistory', 'eraseProfileHistory', 'clearProfile', 'clearEverything', 'newIdentity', 'forgetClosedTabs', 'forgetSettingsOfSites', 'forgetSettingsOfSite', 'siteDataEnvironment', 'historyWithIndex'].map((name) => [name, shell[name]])),
      ...over
    })
    return { state: () => state, call: async (name: string, ...args: unknown[]) => shell[name]!.call(fake.self, ...args) }
  }
  const everything = { scope: 'profile', period: 'all', history: true, siteData: true, cache: true, siteSettings: true, now: 1 }

  it('goes with « Effacer les données du site », and the other sites keep theirs', async () => {
    const { state, call } = windowOver(initial())
    const env = (await call('siteDataEnvironment')) as SiteDataEnvironment
    expect(await clearSiteFor(env, { host: 'visite.example', types: ['siteSettings'], subdomains: false, http: true, reload: false })).toEqual([{ type: 'siteSettings', ok: true, count: 3 }])
    expect([state().settings.siteZoom, state().settings.siteLanguage, state().sitePermissions]).toEqual([{ 'autre.example': 2 }, {}, { 'https://autre.example': { camera: 'deny' } }])
  })

  it('stays when the run was started from a private tab or window', async () => {
    const base = initial()
    const spaceId = base.spaces[0]!.id
    const tabs = [{ id: 'secret', spaceId, url: 'https://visite.example/', title: '', private: true }] as unknown as SidebarState['tabs']
    for (const [first, over, tabId] of [[{ ...base, tabs }, {}, 'secret'], [base, { isPrivate: () => true }, undefined]] as const) {
      const { state, call } = windowOver(first, over)
      expect(((await call('siteDataEnvironment', tabId)) as SiteDataEnvironment).siteSettings.forget('visite.example', false)).toBe(0)
      expect(state()).toBe(first)
    }
  })

  it('goes with « Tout effacer » and « Nouvelle identité », but for the spared sites', async () => {
    for (const name of ['clearEverything', 'newIdentity']) {
      const { state, call } = windowOver({ ...initial(), settings: { ...initial().settings, clearAllKeepHosts: ['autre.example'] } })
      await call(name, 'profile')
      expect([state().settings.siteZoom, state().settings.siteLanguage, state().sitePermissions], name).toEqual([{ 'autre.example': 2 }, {}, { 'https://autre.example': { camera: 'deny' } }])
    }
  })

  it('stays when its box is unticked, when the erasure failed, and while another profile is left', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const unticked = windowOver(initial())
    await unticked.call('clearEverything', 'profile', undefined, { ...everything, siteSettings: false })
    const failed = windowOver(initial(), { engine: { clearProfileData: () => Promise.reject(new Error('busy')) } })
    await expect(failed.call('clearEverything', 'profile')).rejects.toThrow()
    const base = initial()
    const shared = windowOver({ ...base, spaces: [...base.spaces, { ...base.spaces[0]!, id: 'work', profileId: 'travail' }] })
    await shared.call('clearEverything', 'profile')
    for (const { state } of [unticked, failed, shared]) expect(Object.keys(state().settings.siteZoom)).toEqual(['visite.example', 'autre.example'])
    await shared.call('clearEverything', 'all')
    expect(shared.state().settings.siteZoom).toEqual({})
  })

  it('leaves the copies of the state too, even when the history stays', async () => {
    const root = mkdtempSync(join(tmpdir(), 'lucium-site-settings-'))
    const statePath = join(root, 'Lucium', 'state.json')
    const copy = `${statePath}.corrupt-1700000000000`
    mkdirSync(join(root, 'Lucium'))
    writeFileSync(copy, JSON.stringify(initial()))
    setKeptCopies(new KeptCopies({ dataDir: join(root, 'Lucium'), copiesDir: join(root, 'copies'), statePath, ownsUnnamed: true }))
    try {
      const { call } = windowOver(initial())
      await call('clearEverything', 'profile', undefined, { ...everything, history: false })
      const left = JSON.parse(readFileSync(copy, 'utf8')) as SidebarState
      expect([left.settings.siteZoom, left.sitePermissions]).toEqual([{}, {}])
      // One that cannot be read is kept, since the history was not asked for, and that is said.
      writeFileSync(copy, '{"tabs": [')
      vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const said = vi.fn()
      await windowOver(initial()).call('clearEverything', 'profile', said, { ...everything, history: false })
      expect([said.mock.calls.length, existsSync(copy)]).toEqual([1, true])
    } finally {
      setKeptCopies(null)
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('says so when a copy could not be cleaned of it', async () => {
    setKeptCopies({ forget: () => true, forgetSiteSettings: () => false } as unknown as KeptCopies)
    try {
      await expect(windowOver(initial()).call('clearEverything', 'profile')).rejects.toThrow(t('profile-erase.des-copies-gardent-encore-ce-qui-est-efface'))
    } finally {
      setKeptCopies(null)
    }
  })

  it('is counted for the sheet, and not offered while another profile is left', async () => {
    const counting = { takesSharedContainers: () => false, history: { of: () => ({ size: () => 0, between: () => [] }) }, engine: { countProfileData: async () => ({ cookieSites: [], cacheBytes: 0 }) } }
    const base = initial()
    expect(await windowOver(base, counting).call('clearCounts', ['default'], 1)).toMatchObject({ settingSites: 2 })
    const two = { ...base, spaces: [...base.spaces, { ...base.spaces[0]!, id: 'work', profileId: 'travail' }] }
    expect(await windowOver(two, counting).call('clearCounts', ['default'], 1)).toMatchObject({ settingSites: null })
  })

  it('is given up at once by the open pages: the blocker, the autoplay, the readable mode and the zoom', () => {
    let state = initial()
    const store = { get: () => state, root: () => store, dispatch: (action: Action) => void (state = reduce(state, action, ctx)) }
    const fake = fakeBrowser({ store, group: new Set(), isPrivate: () => false })
    shell['dispatch']!.call(fake.self, { type: 'site/forget-settings', host: 'visite.example' })
    expect(state.settings.siteZoom).toEqual({ 'autre.example': 2 })
    expect(fake.names()).toEqual(expect.arrayContaining(['configureBlocker', 'configureAutoplay', 'refreshDark', 'refreshPageFont']))
  })
})

describe('cleaning the unused profiles', () => {
  it('erases each one and counts them', async () => {
    const seen: string[] = []
    expect(await eraseProfiles(async (id) => void seen.push(id), ['a', 'b', 'c'])).toBe(3)
    expect(seen).toEqual(['a', 'b', 'c'])
    expect(await eraseProfiles(async () => {}, [])).toBe(0)
  })

  it('goes on after one that fails, logs it, and names the ones that kept something', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const seen: string[] = []
    const erase = async (id: string) => {
      seen.push(id)
      if (id === 'b' || id === 'd') throw new Error('nope')
    }
    await expect(eraseProfiles(erase, ['a', 'b', 'c', 'd'])).rejects.toThrow('Impossible de nettoyer les profils b, d.')
    expect(seen).toEqual(['a', 'b', 'c', 'd'])
    expect(error).toHaveBeenCalledTimes(2)
    await expect(eraseProfiles(async () => Promise.reject(new Error('x')), ['solo'])).rejects.toThrow(frenchSpaces('Impossible de nettoyer 1 profil : solo.'))
  })
})

describe('erasing the browsing history (Historique › Effacer l’historique de navigation…)', () => {
  const history = (over: Partial<BrowsingHistoryDeps> & { recents?: string[]; offered?: string[]; asked?: string[] } = {}): BrowsingHistoryDeps & { calls: string[]; recents: string[]; offered: string[] } => {
    const calls: string[] = []
    const recents = over.recents ?? ['bank.example', 'mail.example']
    const offered = over.offered ?? []
    const asked = over.asked ?? []
    return {
      calls,
      recents,
      offered,
      eraseHistory: (id) => (calls.push(`history:${id}`), true),
      recentSites: () => recents,
      forgetRecentSites: () => void (calls.push('forget-recents'), (recents.length = 0)),
      offeredSearchSites: () => offered,
      forgetOfferedSearchSites: () => void (calls.push('forget-offered'), (offered.length = 0)),
      askedFloatSites: () => asked,
      forgetAskedFloatSites: () => void (calls.push('forget-asked'), (asked.length = 0)),
      forgetSiteVisits: () => void calls.push('forget-visits'),
      ...over
    }
  }

  it('forgets the sites already offered their search too: they are hosts of visited pages, and nothing else empties them', () => {
    const d = history({ recents: [], offered: ['bank.example', 'clinic.example'] })
    expect(eraseBrowsingHistory(d, 'travail')).toBe(true)
    expect(d.calls).toEqual(['history:travail', 'forget-offered', 'forget-visits'])
    expect(d.offered).toEqual([])
    // Even when the history could not be erased, as for the “Récents” list.
    const failed = history({ offered: ['bank.example'], eraseHistory: () => false })
    expect(eraseBrowsingHistory(failed, 'travail')).toBe(false)
    expect(failed.calls).toEqual(['forget-recents', 'forget-offered', 'forget-visits'])
  })

  it('forgets the sites « Toujours pour ce site ? » was asked about: hosts of visited pages, with no screen to empty them', () => {
    const d = history({ recents: [], asked: ['exemple.org'] })
    expect(eraseBrowsingHistory(d, 'travail')).toBe(true)
    expect(d.calls).toEqual(['history:travail', 'forget-asked', 'forget-visits'])
    const failed = history({ recents: [], asked: ['exemple.org'], eraseHistory: () => false })
    eraseBrowsingHistory(failed, 'travail')
    expect(failed.calls).toEqual(['forget-asked', 'forget-visits'])
  })

  it('erases the history of the profile, then forgets the sites of the “Récents” list of the site-data panel', () => {
    const d = history()
    expect(eraseBrowsingHistory(d, 'travail')).toBe(true)
    expect(d.calls).toEqual(['history:travail', 'forget-recents', 'forget-visits'])
    expect(d.recents).toEqual([])
  })

  it('forgets the days of last visit with the history, even when the history could not be erased (this fails if the call is dropped)', () => {
    const d = history({ recents: [], eraseHistory: () => false })
    eraseBrowsingHistory(d, 'travail')
    expect(d.calls).toEqual(['forget-visits'])
  })

  it('touches no setting when the list is already empty', () => {
    const d = history({ recents: [] })
    eraseBrowsingHistory(d, 'default')
    expect(d.calls).toEqual(['history:default', 'forget-visits'])
  })

  it('forgets the sites even when part of the history could not be erased, and still answers that it could not', () => {
    const d = history({ eraseHistory: () => false })
    expect(eraseBrowsingHistory(d, 'travail')).toBe(false)
    expect(d.calls).toEqual(['forget-recents', 'forget-visits'])
  })

  it('forgets the sites even when the erasure throws, and lets the error through', () => {
    const d = history({
      eraseHistory: () => {
        throw new Error('Invalid profile id: ../x')
      }
    })
    expect(() => eraseBrowsingHistory(d, '../x')).toThrow('Invalid profile id')
    expect(d.calls).toEqual(['forget-recents', 'forget-visits'])
  })

  it('is what Browser.eraseHistory runs, the one the menu entry calls: the history of the profile, then the “Récents” list', () => {
    const erase = vi.fn(() => true)
    const dispatch = vi.fn()
    const fake = fakeBrowser({ history: { erase }, store: { get: () => ({ settings: { siteDataRecents: ['bank.example'], searchDiscoverySeen: ['clinic.example'], miniWindowAsked: ['visio.example'] } }) }, dispatch })
    // The shell's own `eraseProfileHistory`, which takes the Back lists of the profile's closed tabs with the history (closed-pages-wiring.test.ts has its rules).
    fake.self['eraseProfileHistory'] = (id: string) => shell['eraseProfileHistory']!.call(fake.self, id)
    expect(shell['eraseHistory']!.call(fake.self, 'travail')).toBe(true)
    expect(erase).toHaveBeenCalledWith('travail')
    expect(dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { siteDataRecents: [] } })
    expect(dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { searchDiscoverySeen: [] } })
    expect(dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { miniWindowAsked: [] } })
    expect(dispatch).toHaveBeenCalledWith({ type: 'permission/forget-visits' })
    expect(fake.calls.filter((call) => call.name === 'forgetClosedPages').map((call) => call.args)).toEqual([['travail']])
  })
})

describe('the copies kept aside', () => {
  const history = (erased: boolean, forget: () => boolean) => {
    const toasts: string[] = []
    setKeptCopies({ forget } as unknown as KeptCopies)
    const fake = fakeBrowser({ isPrivate: () => false, store: { get: () => createInitialState({ now: 0, newId: () => 'x' }) }, history: { erase: () => erased }, forgetClosedPages: () => true, showToast: (message: string) => void toasts.push(message) })
    const answer = shell['eraseProfileHistory']!.call(fake.self, 'default')
    setKeptCopies(null)
    return { answer, toasts }
  }

  it('are cleaned with the history of a profile', () => {
    const forget = vi.fn(() => true)
    expect(history(true, forget)).toEqual({ answer: true, toasts: [] })
    expect(forget).toHaveBeenCalledWith({ kind: 'history', profileId: 'default' }, expect.any(Set), expect.any(Function))
  })

  it('say that an unreadable copy of the state was kept, without failing the erasure', () => {
    const { answer, toasts } = history(true, ((_erasure: unknown, _spaces: unknown, kept: () => void) => (kept(), true)) as unknown as () => boolean)
    expect(answer).toBe(true)
    expect(toasts).toEqual([t('profile-erase.une-copie-illisible-de-l-etat-est-gardee')])
  })

  it('make the erasure answer false, and say so, when one of them still holds it', () => {
    const { answer, toasts } = history(true, () => false)
    expect(answer).toBe(false)
    expect(toasts).toHaveLength(1)
  })
})

describe('a new identity with a copy that cannot be cleaned', () => {
  it('says that tabs remain, and does not pass for done', async () => {
    const state = createInitialState({ now: 0, newId: () => 'x' })
    setKeptCopies({ forget: () => false } as unknown as KeptCopies)
    const fake = fakeBrowser({ store: { get: () => state }, clearEverything: async () => 0, dispatch: () => undefined })
    await expect(shell['newIdentity']!.call(fake.self, 'profile') as Promise<void>).rejects.toThrow()
    setKeptCopies(null)
  })
})

describe('closed pages that a copy of the session still holds', () => {
  it('are told to the person, and answered false', () => {
    const toasts: string[] = []
    setSessionBackups({ forgetPages: () => ({ rewritten: 0, left: 1 }) } as unknown as SessionBackups)
    const fake = fakeBrowser({ isPrivate: () => false, leader: { slept: { forgetPages: () => undefined } }, dispatch: () => undefined, showToast: (message: string) => void toasts.push(message) })
    expect(shell['forgetClosedPages']!.call(fake.self, 'default')).toBe(false)
    expect(toasts).toHaveLength(1)
    setSessionBackups(null)
  })
})
