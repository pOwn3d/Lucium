// The two boxes of the clear sheet, each alone, on the real `clearProfileData` of the engine: what is asked of the session of the profile, of its
// containers and of the interface. « Cache » alone must sign nobody out. The sessions are recorders.

import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { keptOrigins } from '@shared/clear-all'

const held = vi.hoisted(() => ({ userData: '', asked: [] as Array<{ session: string; call: string; options?: unknown }> }))
const recorder = (session: string): unknown => {
  const say = (call: string) => async (options?: unknown) => void held.asked.push({ session, call, options })
  return { clearData: say('clearData'), clearCache: say('clearCache'), clearAuthCache: say('clearAuthCache'), closeAllConnections: say('closeAllConnections'), clearHostResolverCache: say('clearHostResolverCache'), getStoragePath: () => null, cookies: { get: async () => [], flushStore: async () => undefined } }
}

vi.mock('electron', async () =>
  (await import('./electron-page.test-support')).electronStub({
    app: { getPath: () => held.userData },
    session: { defaultSession: recorder('interface'), fromPartition: (name: string) => recorder(name) }
  })
)
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => Promise<void>>

held.userData = mkdtempSync(join(tmpdir(), 'lucium-clear-what-'))
mkdirSync(join(held.userData, 'Partitions', 'container-bank.b'), { recursive: true })
afterAll(() => rmSync(held.userData, { recursive: true, force: true }))
beforeEach(() => (held.asked.length = 0))

const forgetProfile = vi.fn()
const clearIcons = vi.fn()
const erase = async (what: { siteData: boolean; cache: boolean }, keep: string[] = ['exemple.org']) => {
  forgetProfile.mockClear()
  clearIcons.mockClear()
  const engine = Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    containerScopes: new Map(),
    loaded: new Map([['b:ext', { id: 'ext' }]]),
    resume: { forgetProfile },
    siteIcons: { clear: clearIcons }
  })
  await methods['clearProfileData']!.call(engine, 'b', keep, false, what)
  const of = (session: string) => held.asked.filter((entry) => entry.session === session)
  return { profile: of('persist:profile-b'), container: of('persist:container-bank.b'), ui: of('interface') }
}
const typesOf = (entry: { options?: unknown }): string[] => (entry.options as { dataTypes: string[] }).dataTypes
const calls = (entries: Array<{ call: string }>): string[] => entries.map((entry) => entry.call)
const spared = keptOrigins(['exemple.org'])

describe('« Cache » alone', () => {
  it('empties the cache of the profile, sparing the extensions and the listed sites, and signs nothing out', async () => {
    const { profile, container, ui } = await erase({ siteData: false, cache: true })
    expect(profile.map(({ call, options }) => ({ call, options }))).toEqual([{ call: 'clearData', options: { excludeOrigins: ['chrome-extension://ext', ...spared], dataTypes: ['cache'] } }])
    expect(container.map(({ call, options }) => ({ call, options }))).toEqual([{ call: 'clearData', options: { excludeOrigins: spared, dataTypes: ['cache'] } }])
    expect(ui.map((entry) => typesOf(entry))).toEqual([['cache']])
    expect(forgetProfile).not.toHaveBeenCalled()
  })

  it('spares the icons of the listed sites with their cache, whichever box is ticked', async () => {
    for (const what of [{ siteData: false, cache: true }, { siteData: true, cache: false }]) {
      await erase(what)
      const [profileId, { goes }] = clearIcons.mock.calls[0] as [string, { goes: (host: string) => boolean }]
      expect([profileId, goes('www.exemple.org'), goes('autre.example')]).toEqual(['b', false, true])
    }
  })
})

describe('« Cookies et données » alone', () => {
  it('leaves the cache of the profile and of its containers, and signs them out', async () => {
    const { profile, container } = await erase({ siteData: true, cache: false }, [])
    for (const entries of [profile, container]) {
      // The session of the profile empties its DNS cache too; a container's does not (it is wiped whole when the profile is erased).
      expect(calls(entries)).toEqual(['clearData', 'clearAuthCache', ...(entries === profile ? ['clearHostResolverCache'] : []), 'closeAllConnections'])
      expect(typesOf(entries[0]!)).toContain('cookies')
      expect(typesOf(entries[0]!)).not.toContain('cache')
    }
    expect((profile[0]!.options as { excludeOrigins: string[] }).excludeOrigins).toEqual(['chrome-extension://ext'])
    expect(forgetProfile).toHaveBeenCalledWith('b')
  })

  it('takes neither the cache nor the cookies by origin when sites are spared', async () => {
    const { profile, container } = await erase({ siteData: true, cache: false })
    for (const entries of [profile, container]) {
      expect(typesOf(entries[0]!)).not.toContain('cache')
      expect(typesOf(entries[0]!)).not.toContain('cookies')
      expect((entries[0]!.options as { excludeOrigins: string[] }).excludeOrigins).toEqual(expect.arrayContaining(spared))
    }
  })
})
