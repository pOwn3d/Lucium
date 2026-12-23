// The engine side of a VPN extension that drives the proxy of a profile, driven without Electron: the priming of a session, the logins with no
// page, the WebRTC policy, the answers of chrome.proxy and the errors told back.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProxyPilot, ProxyRoute } from '@shared/extension-proxy'
import type { AuthAnswer } from '@shared/web-request-blocking'
import { ProxyPilots, PRIME_TIMEOUT_MS, routedBy, stopRouting, type PilotHost, type PrimingRequest, type ProxyAuthInfo } from './proxy-pilot'
import { WebRtcGate } from './webrtc-gate'
import { ExtensionNet, type ExtensionNetHost } from './extension-net'

const VPN = 'a'.repeat(32)
const route: ProxyRoute = { server: 'proxy.example:443', bypass: [] }
const pilot: ProxyPilot = { id: VPN, name: 'VPN', ...route }
const info: ProxyAuthInfo = { isProxy: true, scheme: 'Basic', host: 'proxy.example', port: 443, realm: 'r' }
const credentials: AuthAnswer = { credentials: { username: 'u', password: 'p' } }
const tick = () => new Promise((resolve) => setImmediate(resolve))
const microtasks = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
}
const settle = async () => {
  for (let i = 0; i < 8; i++) await tick()
}

function world(options: { listens?: boolean; answer?: AuthAnswer | null; isOn?: boolean } = {}) {
  const session = { name: 'default' }
  const handlers: Record<string, (...args: any[]) => void> = {}
  const request: PrimingRequest = { on: (event: string, listener: (...args: any[]) => void) => (handlers[event] = listener), end: vi.fn(), abort: vi.fn() }
  const net = { pilot: undefined as ProxyPilot | undefined, listensForLogins: vi.fn(() => options.listens !== false), proxyLogin: vi.fn(() => (options.answer === null ? null : Promise.resolve(options.answer ?? credentials))) }
  const host: PilotHost = {
    settled: () => undefined,
    isOn: () => options.isOn !== false,
    request: vi.fn(() => request),
    forceWebRtc: vi.fn(),
    emit: vi.fn(),
    rehook: vi.fn(),
    failure: vi.fn(),
    stop: vi.fn(),
    otherServers: () => []
  }
  const pilots = new ProxyPilots(host)
  // As the engine does when it makes the session of a profile, before the shell says anything about pilots.
  pilots.attach('work', {}, net)
  pilots.attach('default', session, net)
  vi.mocked(host.forceWebRtc).mockClear()
  vi.mocked(host.rehook).mockClear()
  return { pilots, host, net, handlers, request, session }
}

const question = (details: { firstAuthAttempt?: boolean } = {}) => ({ preventDefault: vi.fn(), contents: null, details: { url: 'https://site.example/x', firstAuthAttempt: true, ...details }, info, callback: vi.fn() })

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('priming a session', () => {
  it('happens for a session made after the settings said who pilots it', async () => {
    const { host, net } = world()
    const pilots = new ProxyPilots(host)
    pilots.configure({ default: pilot })
    expect(host.request).not.toHaveBeenCalled()
    const session = {}
    pilots.attach('default', session, net)
    await settle()
    expect(net.pilot).toEqual(pilot)
    expect(pilots.routes(session)).toBe(true)
    expect(host.request).toHaveBeenCalledWith(session, 'http://lucium-proxy.invalid/')
  })

  it('asks again for the server set while the former one was being asked', async () => {
    const { pilots, handlers, host } = world()
    pilots.configure({ default: pilot })
    await settle()
    pilots.configure({ default: { ...pilot, server: 'next.example:443' } })
    await settle()
    expect(host.request).toHaveBeenCalledTimes(1)
    handlers['error']!()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await settle()
    expect(host.request).toHaveBeenCalledTimes(2)
  })

  it('gives the login of the extension after the event, asks again twice at most, and does not prime again', async () => {
    const { pilots, handlers, host, net } = world()
    pilots.configure({ default: pilot })
    await settle()
    expect(host.request).toHaveBeenCalledWith(expect.anything(), 'http://lucium-proxy.invalid/')
    const callback = vi.fn()
    handlers['login']!(info, callback)
    // Not even once the answer of the extension is in: the question is answered after the event.
    await microtasks()
    expect(callback).not.toHaveBeenCalled()
    await settle()
    expect(callback).toHaveBeenCalledWith('u', 'p')
    // The proxy did not take it: asked again twice, then refused.
    for (let time = 0; time < 2; time++) handlers['login']!(info, vi.fn())
    // The fourth 407 proves the third answer wrong: the net is told of it, and says no.
    net.proxyLogin.mockReturnValueOnce(null)
    const spent = vi.fn()
    handlers['login']!(info, spent)
    const beyond = vi.fn()
    handlers['login']!(info, beyond)
    await settle()
    expect(spent).toHaveBeenCalledWith()
    expect(beyond).toHaveBeenCalledWith()
    expect(net.proxyLogin).toHaveBeenCalledTimes(4)
    expect((net.proxyLogin.mock.calls as unknown as Array<[{ again?: boolean }]>).map(([login]) => login.again === true)).toEqual([false, true, true, true])
    handlers['response']!({ statusCode: 502, on: (event: string, listener: () => void) => event === 'end' && listener() })
    await settle()
    await pilots.prime('default')
    expect(host.request).toHaveBeenCalledTimes(1)
  })

  it('tells the real net of the last refusal, so that a page is not asked again with a password the priming saw refused', async () => {
    const told: Array<{ ask?: string }> = []
    const extensions = new ExtensionNet({ saved: () => undefined, save: () => undefined, siteOf: () => null, changed: () => {}, warn: () => {}, badge: () => {}, ruleGivenUp: () => {}, readRuleset: async () => [], send: (_id, _event, _details, _wake, _contexts, ask) => void told.push({ ask }) } satisfies ExtensionNetHost)
    extensions.add(VPN, '/ext/vpn', { manifest_version: 3, permissions: ['webRequest', 'webRequestAuthProvider'], host_permissions: ['<all_urls>'] })
    extensions.listen(VPN, 'worker:vpn', 'onAuthRequired', { urls: ['<all_urls>'] }, ['asyncBlocking'], true)
    const { host, handlers } = world()
    const pilots = new ProxyPilots(host)
    pilots.attach('default', {}, extensions)
    pilots.configure({ default: pilot })
    await settle()
    const answer = () => extensions.answer(VPN, 'worker:vpn', told.at(-1)!.ask, [{ authCredentials: { username: 'u', password: 'wrong' } }])
    for (let time = 0; time < 4; time++) {
      const before = told.length
      handlers['login']!(info, vi.fn())
      if (told.length > before) answer()
      await settle()
    }
    expect(told).toHaveLength(3)
    pilots.login(question())
    answer()
    await settle()
    expect(told).toHaveLength(4)
    pilots.login(question({ firstAuthAttempt: false }))
    await settle()
    expect(told).toHaveLength(4)
  })

  it('gives nothing to another server, and still answers the question', async () => {
    const { pilots, handlers, net } = world()
    pilots.configure({ default: pilot })
    await settle()
    const callback = vi.fn()
    handlers['login']!({ ...info, host: 'evil.example' }, callback)
    await settle()
    expect(callback).toHaveBeenCalledWith()
    expect(net.proxyLogin).not.toHaveBeenCalled()
  })

  it('asks nothing while the session is not on the proxy, or while the extension does not listen', async () => {
    for (const options of [{ isOn: false }, { listens: false }]) {
      const { pilots, host } = world(options)
      pilots.configure({ default: pilot })
      await settle()
      expect(host.request).not.toHaveBeenCalled()
    }
  })

  it('does not follow a redirect, and gives up in time', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const redirected = world()
    redirected.pilots.configure({ default: pilot })
    await settle()
    redirected.handlers['redirect']!()
    await settle()
    expect(redirected.request.abort).toHaveBeenCalled()
    vi.useFakeTimers()
    const silent = world()
    silent.pilots.configure({ default: pilot })
    await vi.advanceTimersByTimeAsync(PRIME_TIMEOUT_MS + 1)
    expect(silent.request.abort).toHaveBeenCalled()
    expect(warned).toHaveBeenCalledTimes(2)
  })
})

describe('a login with no page', () => {
  const ready = (options: Parameters<typeof world>[0] = {}) => {
    const made = world({ listens: false, ...options })
    made.pilots.configure({ default: pilot })
    return made
  }

  it('is answered once the event is over', async () => {
    const { pilots } = ready()
    const asked = question()
    pilots.login(asked)
    expect(asked.preventDefault).toHaveBeenCalled()
    await microtasks()
    expect(asked.callback).not.toHaveBeenCalled()
    await settle()
    expect(asked.callback).toHaveBeenCalledWith('u', 'p')
  })

  it('second 407 posé à l’extension, même requestId, borne tenue', async () => {
    // The real listeners of the profile, so that what the extension is told is read as it is sent.
    const told: Array<{ details: Record<string, unknown>; ask?: string }> = []
    const extensions = new ExtensionNet({ saved: () => undefined, save: () => undefined, siteOf: () => null, changed: () => {}, warn: () => {}, badge: () => {}, ruleGivenUp: () => {}, readRuleset: async () => [], send: (_id, _event, details, _wake, _contexts, ask) => void told.push({ details, ask }) } satisfies ExtensionNetHost)
    extensions.add(VPN, '/ext/vpn', { manifest_version: 3, permissions: ['webRequest', 'webRequestAuthProvider'], host_permissions: ['<all_urls>'] })
    extensions.listen(VPN, 'worker:vpn', 'onAuthRequired', { urls: ['<all_urls>'] }, ['asyncBlocking'], true)
    const { host } = world()
    const pilots = new ProxyPilots(host)
    pilots.attach('default', {}, extensions)
    pilots.configure({ default: pilot })
    const attempt = async (first: boolean) => {
      const asked = question({ firstAuthAttempt: first })
      const before = told.length
      pilots.login(asked)
      if (told.length > before) extensions.answer(VPN, 'worker:vpn', told.at(-1)!.ask, [{ authCredentials: { username: 'u', password: `p${told.length}` } }])
      await settle()
      return asked.callback.mock.calls[0]
    }
    expect(await attempt(true)).toEqual(['u', 'p1'])
    expect(await attempt(false)).toEqual(['u', 'p2'])
    expect(await attempt(false)).toEqual(['u', 'p3'])
    expect(await attempt(false)).toEqual([])
    expect(told).toHaveLength(3)
    expect(new Set(told.map((each) => each.details['requestId'])).size).toBe(1)
    // Another request to the same address is asked about, and does not give the spent one a new count.
    expect(await attempt(true)).toEqual(['u', 'p4'])
    expect(told.at(-1)!.details['requestId']).not.toBe(told[0]!.details['requestId'])
    expect(await attempt(false)).toEqual([])
  })

  it('tells the extension that a later attempt is the same question put again', async () => {
    const { pilots, net } = ready()
    pilots.login(question({ firstAuthAttempt: false }))
    await settle()
    expect(net.proxyLogin).toHaveBeenCalledWith(expect.objectContaining({ again: true }))
  })

  it('is left alone when two profiles use the server, or a page listens', () => {
    const { pilots, session } = ready()
    pilots.configure({ default: pilot, work: pilot })
    const shared = question()
    pilots.login(shared)
    const paged = { ...question(), contents: { session, listenerCount: () => 1 } }
    pilots.login(paged)
    for (const asked of [shared, paged]) expect(asked.preventDefault).not.toHaveBeenCalled()
  })
})

describe('chrome.proxy', () => {
  it('refuses an extension that was not allowed, and tells no success of a proxy that was not set', async () => {
    const { pilots } = world({ listens: false, isOn: false })
    const handler = vi.fn()
    pilots.onRoute(handler)
    const details = { value: { mode: 'fixed_servers', rules: { singleProxy: { scheme: 'https', host: 'proxy.example' } } } }
    await expect(pilots.call('default', VPN, 'proxy', 'set', [details])).rejects.toThrow('does not let an extension')
    expect(handler).not.toHaveBeenCalled()
    pilots.configure({ default: { id: VPN, name: 'VPN' } })
    await expect(pilots.call('default', VPN, 'proxy', 'set', [{ value: { mode: 'direct' } }])).rejects.toThrow('one HTTPS proxy')
    await expect(pilots.call('default', VPN, 'proxy', 'set', [details])).rejects.toThrow('could not be set')
    expect(handler).toHaveBeenCalledWith('default', VPN, route)
  })

  it('gives the proxy back on clear, only for the one that holds it', async () => {
    const { pilots } = world({ listens: false })
    const handler = vi.fn()
    pilots.onRoute(handler)
    pilots.configure({ default: pilot })
    await pilots.call('default', 'b'.repeat(32), 'proxy', 'clear', [{}])
    expect(handler).not.toHaveBeenCalled()
    await pilots.call('default', VPN, 'proxy', 'clear', [{}])
    expect(handler).toHaveBeenCalledWith('default', VPN, null)
  })

  it('tells the extension when the person takes the proxy back, not at the launch', () => {
    const { pilots, host } = world({ listens: false })
    pilots.configure({ default: pilot })
    expect(host.emit).not.toHaveBeenCalled()
    pilots.configure({})
    expect(host.emit).toHaveBeenCalledWith('default', VPN, 'proxy', 'settings.onChange', [{ value: { mode: 'system' }, levelOfControl: 'not_controllable' }])
  })

  it('holds the pages of a routed profile to a WebRTC that goes through the proxy', async () => {
    const { pilots, host, session } = world({ listens: false })
    pilots.configure({ default: pilot })
    expect(host.forceWebRtc).toHaveBeenLastCalledWith(session, 'disable_non_proxied_udp')
    await pilots.call('default', VPN, 'privacy', 'webRtcSet', [{ value: 'default' }])
    expect(host.forceWebRtc).toHaveBeenLastCalledWith(session, 'disable_non_proxied_udp')
    await expect(pilots.call('default', 'b'.repeat(32), 'privacy', 'webRtcSet', [{ value: 'default' }])).rejects.toThrow('does not let an extension')
    pilots.configure({})
    expect(host.forceWebRtc).toHaveBeenLastCalledWith(session, null)
  })

  it('tells the pilot of the failures of its proxy, once for a burst', () => {
    const { pilots, host, session } = world({ listens: false })
    pilots.configure({ default: pilot })
    pilots.failed(session, 'net::ERR_NAME_NOT_RESOLVED', 10_000)
    pilots.failed(session, 'net::ERR_TUNNEL_CONNECTION_FAILED', 10_000)
    pilots.failed(session, 'net::ERR_TUNNEL_CONNECTION_FAILED', 10_100)
    expect(host.emit).toHaveBeenCalledTimes(1)
    expect(host.emit).toHaveBeenCalledWith('default', VPN, 'proxy', 'onProxyError', [{ fatal: true, error: 'net::ERR_TUNNEL_CONNECTION_FAILED', details: '' }])
    // The person is shown the banner again, for the same failures.
    expect(host.failure).toHaveBeenCalledTimes(1)
    expect(host.failure).toHaveBeenCalledWith('default')
  })
})

describe('« Arrêter le proxy » of an error page', () => {
  it('takes the proxy of the profile back, and is gone once nothing routes it', async () => {
    const { pilots, host, session } = world({ listens: false })
    pilots.configure({ default: pilot })
    await stopRouting.get(session)!()
    expect(host.stop).toHaveBeenCalledWith('default', VPN)
    pilots.configure({})
    expect(stopRouting.get(session)).toBeUndefined()
  })
})

describe('the WebRTC gate', () => {
  const contents = (session: object) => ({ session, isDestroyed: () => false, setWebRTCIPHandlingPolicy: vi.fn() })

  it('keeps the policy of a routed session over what a page asks, and gives the page its own back', () => {
    const gate = new WebRtcGate()
    const session = {}
    const page = contents(session)
    const other = contents({})
    gate.want(page, 'default_public_interface_only')
    gate.force(session, 'disable_non_proxied_udp', [page, other])
    gate.want(page, null)
    gate.want(page, 'default_public_interface_only')
    expect(page.setWebRTCIPHandlingPolicy).toHaveBeenLastCalledWith('disable_non_proxied_udp')
    expect(other.setWebRTCIPHandlingPolicy).not.toHaveBeenCalled()
    const born = contents(session)
    gate.born(born)
    expect(born.setWebRTCIPHandlingPolicy).toHaveBeenCalledWith('disable_non_proxied_udp')
    gate.force(session, null, [page, born])
    expect(page.setWebRTCIPHandlingPolicy).toHaveBeenLastCalledWith('default_public_interface_only')
    expect(born.setWebRTCIPHandlingPolicy).toHaveBeenLastCalledWith('default')
  })

  it('logs a page that refuses its policy', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const gate = new WebRtcGate()
    gate.want({ ...contents({}), setWebRTCIPHandlingPolicy: () => { throw new Error('gone') } }, 'default_public_interface_only')
    expect(warned).toHaveBeenCalledWith(expect.stringContaining('WebRTC'), 'gone')
  })
})

describe('what an error page is told of the proxy of its session', () => {
  it('names the extension on every session of a routed profile, and nothing once the route is gone', () => {
    const { pilots, session } = world()
    const container = {}
    pilots.cover('default', container)
    expect(routedBy.get(session)).toBeUndefined()
    pilots.configure({ default: pilot })
    expect(routedBy.get(session)).toBe('VPN')
    expect(routedBy.get(container)).toBe('VPN')
    const later = {}
    pilots.cover('default', later)
    expect(routedBy.get(later)).toBe('VPN')
    pilots.uncover(later)
    expect(routedBy.get(later)).toBeUndefined()
    pilots.configure({ default: { id: VPN, name: 'VPN' } })
    expect(routedBy.get(session)).toBeUndefined()
    expect(routedBy.get(container)).toBeUndefined()
  })
})
