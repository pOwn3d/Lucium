// Erasing a profile (all its data, or the profile itself) also forgets the invalid certificates the user let through in its sessions and the
// hosts held to strict transport security, and closes the connections that carried them: a host accepted before must be asked about again.
// Run on the real methods of the engine, with sessions that record what they were asked.

import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({ userData: '', sessions: new Map<string, object>(), closed: [] as string[] }))
const sessionOf = (name: string): object => {
  let ses = held.sessions.get(name)
  if (!ses) {
    const quiet = new Proxy({}, { get: (_target, prop) => (prop === 'then' ? undefined : prop === 'getStoragePath' ? () => null : prop === 'cookies' ? { get: async () => [], flushStore: async () => undefined } : () => Promise.resolve([])) })
    ses = new Proxy(quiet, { get: (target, prop) => (prop === 'closeAllConnections' ? async () => { held.closed.push(name) } : Reflect.get(target, prop)) })
    held.sessions.set(name, ses)
  }
  return ses
}

vi.mock('electron', async () =>
  (await import('./electron-page.test-support')).electronStub({
    app: { getPath: () => held.userData },
    session: { defaultSession: sessionOf('default'), fromPartition: (name: string) => sessionOf(name) }
  })
)
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const { certificateExceptions } = await import('./error-pages')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

const roots: string[] = []
const PROFILE = 'persist:profile-b'
const CONTAINER = 'persist:container-bank.b'

beforeEach(() => {
  held.userData = mkdtempSync(join(tmpdir(), 'lucium-session-decisions-'))
  roots.push(held.userData)
  held.sessions.clear()
  held.closed.length = 0
  for (const folder of ['profile-b', 'container-bank.b']) mkdirSync(join(held.userData, 'Partitions', folder), { recursive: true })
})
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

const engine = () =>
  Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    containerScopes: new Map(),
    loaded: new Map(),
    profiles: new Map(),
    known: new Map(),
    webStore: { uninstall: async () => undefined },
    siteIcons: { clear: () => undefined },
    resume: null
  })

/** An exception « Continue anyway » for `host`, in the profile's session and in its container's. */
function letThrough(host: string): void {
  for (const name of [PROFILE, CONTAINER]) {
    certificateExceptions.allow(sessionOf(name), host, 'AA:BB')
    certificateExceptions.markLetThrough(sessionOf(name), host)
  }
}
const stillAllowed = (name: string, host: string): boolean => certificateExceptions.isAllowed(sessionOf(name), host, 'AA:BB')

describe.each([
  ['clearing the data of a profile', 'clearProfileData'],
  ['deleting a profile', 'deleteProfileData']
])('%s', (_label, method) => {
  it('forgets the certificates let through in its session and in its containers, and closes their connections', async () => {
    letThrough('bad.example')
    await methods[method]!.call(engine(), 'b')
    expect(stillAllowed(PROFILE, 'bad.example')).toBe(false)
    expect(stillAllowed(CONTAINER, 'bad.example')).toBe(false)
    expect(certificateExceptions.wasLetThrough(sessionOf(PROFILE), 'bad.example')).toBe(false)
    expect(held.closed).toEqual(expect.arrayContaining([PROFILE, CONTAINER]))
  })

  it('leaves the exceptions of another profile', async () => {
    certificateExceptions.allow(sessionOf('persist:profile-other'), 'bad.example', 'AA:BB')
    await methods[method]!.call(engine(), 'b')
    expect(stillAllowed('persist:profile-other', 'bad.example')).toBe(true)
  })
})
