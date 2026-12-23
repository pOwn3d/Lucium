// The private contexts and containers of a profile whose proxy an extension drives: the engine puts them on that proxy as soon as they are made or
// as soon as the extension takes it, never on another profile's, signs them in without telling the extension anything of their pages, and lets them
// go when they close. Driven without Electron, with the methods of the real engine.

import { describe, expect, it, vi } from 'vitest'
import type { ProxyPilot } from '@shared/extension-proxy'
import { planProxies, SYSTEM_PROXY, type AppliedProxy } from '@shared/proxy'
import { ProxyPilots, type PilotHost, type PrimingRequest } from './proxy-pilot'
import { engineForPages, settle } from './electron-page.test-support'

vi.mock('electron', async () =>
  (await import('./electron-page.test-support')).electronStub({ session: { defaultSession: {} } })
)
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const { sessionNets } = await import('./extension-net')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

const VPN = 'a'.repeat(32)
const pilot: ProxyPilot = { id: VPN, name: 'VPN', server: 'fr.proxy.example:443', bypass: [] }
const planOf = (profiles: Record<string, { proxyPilot?: ProxyPilot }>) => planProxies({ proxyEnabled: false, proxy: SYSTEM_PROXY, profiles })

function world() {
  const applied = new Map<object, AppliedProxy | null>()
  const proxyLogin = vi.fn(() => Promise.resolve({ credentials: { username: 'u', password: 'p' } }))
  const net = { pilot: undefined as ProxyPilot | undefined, listensForLogins: () => true, proxyLogin }
  const request: PrimingRequest = { on: () => undefined, end: () => undefined, abort: () => undefined }
  const settling = new Map<object, Promise<void>>()
  const host: PilotHost = { settled: (session) => settling.get(session), isOn: (session) => JSON.stringify(applied.get(session) ?? null).includes('fr.proxy.example'), request: vi.fn(() => request), forceWebRtc: vi.fn(), emit: () => undefined, rehook: () => undefined, failure: () => undefined, stop: () => undefined, otherServers: () => [] }
  const pilots = new ProxyPilots(host)
  pilots.attach('work', { own: 'work' }, net)
  const engine = Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    proxyPlan: null,
    proxyPilots: pilots,
    // As the real applier: the change is under way at once, and done a moment later.
    proxies: {
      apply: (session: object, proxy: AppliedProxy | null) => {
        const done = Promise.resolve().then(() => void applied.set(session, proxy))
        settling.set(session, done)
        return done.then(() => null)
      }
    },
    profiles: new Map(),
    scopes: new Map<string, unknown>(),
    ownSessions: { reapply: () => [] },
    ensureProfile: vi.fn()
  })
  const open = (routeProfile: string, key: string) => {
    const scope = { key, routeProfile, session: { key } }
    ;(engine['scopes'] as Map<string, unknown>).set(key, scope)
    methods['routeScope']!.call(engine, scope)
    return scope
  }
  /** What `configureExtensions` then `setProxies` do when the settings change. */
  const settings = async (profiles: Record<string, { proxyPilot?: ProxyPilot }>) => {
    pilots.configure(Object.fromEntries(Object.entries(profiles).flatMap(([id, own]) => (own.proxyPilot ? [[id, own.proxyPilot] as const] : []))))
    await methods['setProxies']!.call(engine, planOf(profiles))
  }
  const proxyOf = (scope: { session: object }) => JSON.stringify(applied.get(scope.session) ?? null)
  return { engine, host, pilots, proxyLogin, open, settings, proxyOf }
}

describe('a private context of a profile whose proxy an extension drives', () => {
  it('takes the proxy when it is made after the extension took it, and when it was made before', async () => {
    const w = world()
    const before = w.open('work', 'ephemeral:1')
    await w.settings({ work: { proxyPilot: pilot } })
    const after = w.open('work', 'ephemeral:2')
    await new Promise((resolve) => setImmediate(resolve))
    for (const scope of [before, after]) {
      expect(w.proxyOf(scope)).toContain('fr.proxy.example')
      expect(w.host.forceWebRtc).toHaveBeenCalledWith(scope.session, 'disable_non_proxied_udp')
      expect(w.host.request).toHaveBeenCalledWith(scope.session, expect.stringContaining('lucium-proxy.invalid'))
    }
    // The extension must be there to give the login: its profile is made, without any tab of it.
    expect(w.engine['ensureProfile']).toHaveBeenCalledWith('work')
  })

  it('never takes the proxy of another profile', async () => {
    const w = world()
    await w.settings({ work: { proxyPilot: pilot } })
    for (const other of [w.open('default', 'ephemeral:1'), w.open('play', 'container:bank')]) {
      expect(w.proxyOf(other)).not.toContain('fr.proxy.example')
      expect(w.host.forceWebRtc).not.toHaveBeenCalledWith(other.session, 'disable_non_proxied_udp')
      expect(sessionNets.get(other.session)!.proxyLogin({ url: 'https://site.example/', isRequestForNavigation: true, pageUrl: '', tabId: -1, scheme: 'basic', realm: 'r', host: 'fr.proxy.example', port: 443 })).toBeNull()
    }
    expect(w.proxyLogin).not.toHaveBeenCalled()
  })

  it('stays on the proxy when the extension is stopped', async () => {
    const w = world()
    await w.settings({ work: { proxyPilot: pilot } })
    const scope = w.open('work', 'ephemeral:1')
    await new Promise((resolve) => setImmediate(resolve))
    await w.settings({ work: { proxyPilot: { ...pilot, gone: true } } })
    const proxy = w.proxyOf(scope)
    expect(proxy).toContain('127.0.0.1:9')
    expect(proxy).not.toContain('"mode":"system"')
  })

  it('signs in at the proxy without telling the extension anything of the page, and at nothing else', async () => {
    const w = world()
    await w.settings({ work: { proxyPilot: pilot } })
    const scope = w.open('work', 'ephemeral:1')
    const login = { url: 'https://secret.example/page?q=1', isRequestForNavigation: true, pageUrl: 'https://secret.example/', tabId: 7, scheme: 'basic', realm: 'r', host: 'fr.proxy.example', port: 443, responseHeaders: { 'x-secret': ['1'] } }
    expect(await sessionNets.get(scope.session)!.proxyLogin(login)).toEqual({ credentials: { username: 'u', password: 'p' } })
    expect(JSON.stringify(w.proxyLogin.mock.calls)).not.toContain('secret')
    expect(sessionNets.get(scope.session)!.proxyLogin({ ...login, host: 'evil.example' })).toBeNull()
  })

  it('hides the address of a request with no page while such a context is open: it may be its own', async () => {
    const w = world()
    await w.settings({ work: { proxyPilot: pilot } })
    const ask = () => w.pilots.login({ preventDefault: () => undefined, contents: null, details: { url: 'https://secret.example/worker', firstAuthAttempt: true }, info: { isProxy: true, scheme: 'basic', host: 'fr.proxy.example', port: 443, realm: 'r' }, callback: () => undefined })
    const scope = w.open('work', 'ephemeral:1')
    ask()
    expect(w.proxyLogin).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(w.proxyLogin.mock.calls)).not.toContain('secret')
    methods['unrouteScope']!.call(w.engine, scope)
    ask()
    expect(JSON.stringify(w.proxyLogin.mock.calls.at(-1))).toContain('secret.example/worker')
  })

  it('loads its first page only once the extensions of the profile are there to give the login', async () => {
    for (const { routed, waits } of [{ routed: ['work'], waits: true }, { routed: ['play'], waits: false }]) {
      const world = await engineForPages()
      let loaded!: () => void
      const ready = new Promise<void>((resolve) => (loaded = resolve))
      Object.assign(world.engine, { proxyPlan: { routed }, profiles: new Map([['work', { ready }]]) })
      Object.assign([...world.engine.scopes.values()][0] as object, { routeProfile: 'work' })
      const { page, view } = world.create('tab')
      page.loadURL('https://site.example/')
      await settle()
      expect(view.webContents.loadURL.mock.calls.length, `routed: ${routed.join()}`).toBe(waits ? 0 : 1)
      loaded()
      await settle()
      expect(view.webContents.loadURL).toHaveBeenCalledTimes(1)
    }
  })

  it('is let go when it closes', async () => {
    const w = world()
    await w.settings({ work: { proxyPilot: pilot } })
    const scope = w.open('work', 'ephemeral:1')
    methods['unrouteScope']!.call(w.engine, scope)
    expect(w.host.forceWebRtc).toHaveBeenLastCalledWith(scope.session, null)
    expect(sessionNets.get(scope.session)).toBeUndefined()
    expect(w.pilots.routes(scope.session)).toBe(false)
  })
})
