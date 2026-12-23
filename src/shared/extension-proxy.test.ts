// A VPN extension that drives the proxy of a profile: what it may set, what it is answered, what the settings keep, and what nobody else may do.

import { describe, expect, it } from 'vitest'
import { shimAllowed, shimEventAllowed } from './chrome-compat'
import { appliedRoute, cleanPilot, holdsOwnLookups, isPilotChallenge, isProxyError, PRIME_URL, proxyAnswer, readProxySet, soleProfileFor, type ProxyPilot } from './extension-proxy'
import { parseExtensionsRequest as cleanExtensionsRequestOf } from './extension-page'
import { interfaceMayDispatch } from './ipc-policy'
import { internalSnapshot } from './internal-snapshot'
import { cleanProfileOverrides } from './profiles'
import { planProxies, SYSTEM_PROXY } from './proxy'
import { proxyMarkedTabs } from './proxy-mark'
import { createInitialState, reduce, type Action } from './sidebar'

const VPN = 'a'.repeat(32)
const OTHER = 'b'.repeat(32)
const set = (rules: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ value: { mode: 'fixed_servers', rules }, ...more })
const https = { singleProxy: { scheme: 'https', host: 'fr.proxy.example', port: 443 } }
const route = { server: 'fr.proxy.example:443', bypass: ['<local>', '*.lan', '10.0.0.0/8'] }
const pilot: ProxyPilot = { id: VPN, name: 'VPN', ...route }

describe('what chrome.proxy.settings.set may ask', () => {
  it('takes one https proxy and its bypass list', () => {
    expect(readProxySet(set({ ...https, bypassList: route.bypass }, { scope: 'regular' }))).toEqual({ ok: true, route })
    expect(readProxySet(set({ singleProxy: { scheme: 'https', host: 'p.example' } }))).toEqual({ ok: true, route: { server: 'p.example:443', bypass: [] } })
    expect(readProxySet({ value: { mode: 'system' } })).toEqual({ ok: true, route: null })
  })

  it.each([
    ['direct', { value: { mode: 'direct' } }],
    ['a script', { value: { mode: 'pac_script', pacScript: { data: 'x' } } }],
    ['auto detection', { value: { mode: 'auto_detect' } }],
    ['plain http', set({ singleProxy: { scheme: 'http', host: 'p.example', port: 80 } })],
    ['no scheme', set({ singleProxy: { host: 'p.example' } })],
    ['socks', set({ singleProxy: { scheme: 'socks5', host: 'p.example', port: 1080 } })],
    ['a proxy per scheme', set({ ...https, proxyForHttp: { scheme: 'http', host: 'other.example' } })],
    ['a login in the host', set({ singleProxy: { scheme: 'https', host: 'u:p@p.example' } })],
    ['the metadata address', set({ singleProxy: { scheme: 'https', host: '169.254.169.254', port: 443 } })],
    ['a mail port', set({ singleProxy: { scheme: 'https', host: 'p.example', port: 25 } })],
    ['a bypass rule that carries another', set({ ...https, bypassList: ['a.example,*'] })],
    ['too many rules', set({ ...https, bypassList: Array.from({ length: 101 }, (_, i) => `h${i}.example`) })],
    ['a private window', set(https, { scope: 'incognito_persistent' })]
  ])('refuses %s, whole', (_what, details) => {
    expect(readProxySet(details).ok).toBe(false)
  })

  it('applies the route as the extension wrote it', () => {
    expect(appliedRoute(route)).toEqual({ mode: 'fixed_servers', proxyRules: 'https://fr.proxy.example:443', proxyBypassRules: '<local>,*.lan,10.0.0.0/8' })
  })
})

describe('what the extension is answered', () => {
  it('is told it cannot control the setting until the person allows it, and what it holds once it does', () => {
    expect(proxyAnswer(undefined, VPN).levelOfControl).toBe('not_controllable')
    expect(proxyAnswer(pilot, OTHER)).toEqual({ value: { mode: 'system' }, levelOfControl: 'not_controllable' })
    expect(proxyAnswer({ id: VPN, name: 'VPN' }, VPN).levelOfControl).toBe('controllable_by_this_extension')
    expect(proxyAnswer(pilot, VPN)).toEqual({
      value: { mode: 'fixed_servers', rules: { singleProxy: { scheme: 'https', host: 'fr.proxy.example', port: 443 }, bypassList: route.bypass } },
      levelOfControl: 'controlled_by_this_extension'
    })
  })

  it('is opened by the permission only', () => {
    const manifest = { permissions: ['proxy', 'privacy'] }
    for (const method of ['get', 'set', 'clear']) expect(shimAllowed(manifest, 'proxy', method)).toBe(true)
    expect(shimAllowed({ permissions: [] }, 'proxy', 'set')).toBe(false)
    expect(shimAllowed({ permissions: ['proxy'] }, 'privacy', 'webRtcSet')).toBe(false)
    expect(shimEventAllowed(manifest, 'proxy', 'onProxyError')).toBe(true)
    expect(shimEventAllowed({ permissions: [] }, 'proxy', 'settings.onChange')).toBe(false)
  })
})

describe('the login of the proxy of the pilot', () => {
  it('is its server and port, and nothing else', () => {
    expect(isPilotChallenge(pilot, 'FR.proxy.example', 443)).toBe(true)
    expect(isPilotChallenge(pilot, 'fr.proxy.example', 8443)).toBe(false)
    expect(isPilotChallenge(pilot, 'evil.example', 443)).toBe(false)
    expect(isPilotChallenge({ id: VPN, name: 'VPN' }, 'fr.proxy.example', 443)).toBe(false)
  })

  it('without a page goes to a single profile or to none', () => {
    expect(soleProfileFor({ default: pilot }, [], 'fr.proxy.example', 443)).toBe('default')
    expect(soleProfileFor({ default: pilot, work: { ...pilot, id: OTHER } }, [], 'fr.proxy.example', 443)).toBeNull()
    expect(soleProfileFor({ default: pilot }, ['https://fr.proxy.example:443'], 'fr.proxy.example', 443)).toBeNull()
    expect(soleProfileFor({ default: pilot }, [], 'other.example', 443)).toBeNull()
  })

  it('is primed over plain http, where an unanswered question cannot freeze the process', () => {
    expect(PRIME_URL.startsWith('http://')).toBe(true)
  })

  it('tells the errors of a proxy from the others', () => {
    expect(isProxyError('net::ERR_TUNNEL_CONNECTION_FAILED')).toBe(true)
    expect(isProxyError('net::ERR_PROXY_CONNECTION_FAILED')).toBe(true)
    expect(isProxyError('net::ERR_NAME_NOT_RESOLVED')).toBe(false)
    expect(isProxyError(undefined)).toBe(false)
  })
})

describe('the settings of the pilot', () => {
  const start = () => createInitialState({ now: 0, newId: () => 'id' })
  const run = (actions: Action[]) => actions.reduce((state, action) => reduce(state, action, { now: 0, newId: () => 'x' }), start())
  const allow: Action = { type: 'extension/set-proxy-control', profileId: 'default', extensionId: VPN, name: 'VPN', allowed: true }
  const connect: Action = { type: 'extension/set-proxy-route', profileId: 'default', extensionId: VPN, route }
  const held = (actions: Action[]) => run(actions).settings.profiles['default']?.proxyPilot

  it('is off until the person allows it, and takes the route of that extension only', () => {
    expect(held([])).toBeUndefined()
    expect(held([connect])).toBeUndefined()
    expect(held([allow])).toEqual({ id: VPN, name: 'VPN' })
    expect(held([allow, connect])).toEqual(pilot)
    expect(held([allow, { ...connect, extensionId: OTHER }])).toEqual({ id: VPN, name: 'VPN' })
    // One per profile.
    expect(held([allow, connect, { ...allow, extensionId: OTHER, name: 'Other' }])).toEqual(pilot)
    expect(held([allow, connect, { ...allow, extensionId: OTHER, allowed: false }])).toEqual(pilot)
    expect(held([allow, connect, { ...allow, allowed: false }])).toBeUndefined()
  })

  it('is moved by no patch and no reset of the profiles, and never granted by one', () => {
    expect(held([allow, connect, { type: 'settings/update', patch: { profiles: {} } }])).toEqual(pilot)
    expect(held([{ type: 'settings/update', patch: { profiles: { default: { proxyPilot: pilot } } } }])).toBeUndefined()
  })

  it('is neither brought nor removed by a file restored from elsewhere', () => {
    const from = run([allow, connect])
    const into = reduce(start(), { type: 'state/restore', state: from }, { now: 0, newId: () => 'x' })
    expect(into.settings.profiles['default']?.proxyPilot).toBeUndefined()
    const kept = reduce(from, { type: 'state/restore', state: start() }, { now: 0, newId: () => 'x' })
    expect(kept.settings.profiles['default']?.proxyPilot).toEqual(pilot)
  })

  it('survives a restart without any login, and a damaged route leaves no route', () => {
    expect(cleanProfileOverrides({ default: { proxyPilot: { ...pilot, username: 'u', password: 'p' } } })).toEqual({ default: { proxyPilot: pilot } })
    expect(cleanPilot({ ...pilot, server: 'u:p@host:443' })).toEqual({ id: VPN, name: 'VPN' })
    expect(cleanPilot({ ...pilot, id: 'nope' })).toBeNull()
  })

  it('may only be taken back by the interface', () => {
    expect(interfaceMayDispatch(allow, [])).toBe(false)
    expect(interfaceMayDispatch(connect, [])).toBe(false)
    expect(interfaceMayDispatch({ ...allow, allowed: false }, [])).toBe(true)
  })

  it('is planned before anything else, whether or not the proxy of Lucium is on', () => {
    const settings = { proxyEnabled: false, proxy: SYSTEM_PROXY, profiles: { work: { proxyPilot: pilot } } }
    expect(planProxies(settings)).toEqual({ global: { mode: 'system' }, profiles: { work: appliedRoute(route) }, routed: ['work'] })
    const both = { proxyEnabled: true, proxy: SYSTEM_PROXY, profiles: { work: { proxy: { mode: 'direct' as const, address: '', bypass: '' }, proxyPilot: pilot } } }
    expect(planProxies(both)?.profiles['work']).toEqual(appliedRoute(route))
    expect(planProxies({ ...settings, profiles: { work: { proxyPilot: { id: VPN, name: 'VPN' } } } })).toBeNull()
  })

  it('holds back the lookups of Lucium while a profile is routed', () => {
    expect(holdsOwnLookups({ profiles: {} })).toBe(false)
    expect(holdsOwnLookups({ profiles: { default: { proxyPilot: { id: VPN, name: 'VPN' } } } })).toBe(false)
    expect(holdsOwnLookups({ profiles: { default: { proxyPilot: pilot } } })).toBe(true)
  })

  it('marks only a private window of a profile without the VPN, while another profile has it', () => {
    const state = run([allow, connect])
    const tabs = [{ id: 't', spaceId: state.activeSpaceId, private: true }, { id: 'u', spaceId: state.activeSpaceId }]
    const marks = (privateWindow: boolean, routeProfile?: string) => [...proxyMarkedTabs({ ...state, tabs: tabs as never }, privateWindow, routeProfile)]
    // The private tab of a routed profile goes through its proxy, and so does a private window opened from it.
    expect(marks(false)).toEqual([])
    expect(marks(true, 'default')).toEqual([])
    expect(marks(true, 'work')).toEqual([
      ['t', 'vpn-private'],
      ['u', 'vpn-private']
    ])
  })

  it('folds the banner and opens it again through the reducer', () => {
    const fold = (folded: boolean) => ({ type: 'extension/fold-proxy-mark' as const, profileId: 'default', folded })
    expect(run([allow, connect, fold(true)]).settings.profiles['default']?.proxyMarkFolded).toBe(true)
    expect(run([allow, connect, fold(true), fold(false)]).settings.profiles['default']).not.toHaveProperty('proxyMarkFolded')
  })

  it('is told to the Extensions page, and asked by it for an extension of a profile', () => {
    const state = run([allow, connect])
    expect(internalSnapshot({ state: { settings: state.settings }, extensions: [], platform: 'darwin' } as never, false).state.settings.profiles).toEqual({ default: { proxyPilot: pilot } })
    expect(cleanExtensionsRequestOf({ op: 'set-proxy-control', profileId: 'default', extensionId: VPN, allowed: true })).toEqual({ op: 'set-proxy-control', profileId: 'default', extensionId: VPN, allowed: true })
    expect(cleanExtensionsRequestOf({ op: 'set-proxy-control', profileId: 'default', extensionId: VPN, allowed: 'yes' })).toBeNull()
    expect(cleanExtensionsRequestOf({ op: 'set-proxy-control', profileId: 'default', extensionId: VPN, allowed: true, server: 'x' })).toBeNull()
  })
})

describe('what a restored file, a patch or an uninstall may not give back', () => {
  const consents = { tabCaptureExtensions: [VPN], userScriptExtensions: [VPN], newTabExtension: VPN }
  const ctx = { now: 0, newId: () => 'x' }
  const allow: Action = { type: 'extension/set-proxy-control', profileId: 'default', extensionId: VPN, name: 'VPN', allowed: true }
  const connect: Action = { type: 'extension/set-proxy-route', profileId: 'default', extensionId: VPN, route }
  const run = (actions: Action[]) => actions.reduce((state, action) => reduce(state, action, ctx), createInitialState(ctx))

  it('takes no consent of an extension from a restored file', () => {
    const here = createInitialState(ctx)
    const file = { ...here, settings: { ...here.settings, profiles: { default: { ...consents, proxyPilot: pilot, autoArchiveHours: 5 } } } }
    const restored = reduce(here, { type: 'state/restore', state: file }, ctx)
    expect(restored.settings.profiles).toEqual({ default: { autoArchiveHours: 5 } })
  })

  it('keeps those of this installation over what the file says', () => {
    const here = createInitialState(ctx)
    const mine = { ...here, settings: { ...here.settings, profiles: { default: consents } } }
    const restored = reduce(mine, { type: 'state/restore', state: here }, ctx)
    expect(restored.settings.profiles).toEqual({ default: consents })
  })

  it('grants none through a patch of the profiles, and drops none', () => {
    const here = createInitialState(ctx)
    expect(reduce(here, { type: 'settings/update', patch: { profiles: { default: consents } } }, ctx).settings.profiles).toEqual({})
    const mine = { ...here, settings: { ...here.settings, profiles: { default: consents } } }
    expect(reduce(mine, { type: 'settings/update', patch: { profiles: {} } }, ctx).settings.profiles).toEqual({ default: consents })
  })

  it('takes the agreement back from a folder that changed and keeps the route cut, until the person stops it', () => {
    const forget = { type: 'extension/forget-proxy-control' as const, profileId: 'default', extensionId: VPN }
    const state = run([allow, connect, forget])
    expect(state.settings.profiles['default']?.proxyPilot).toEqual({ ...pilot, gone: true, changed: true })
    expect(planProxies(state.settings)?.profiles['default']).toEqual({ mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:9' })
    expect(holdsOwnLookups(state.settings)).toBe(true)
    // Installed again, it has nothing until the person says so.
    expect(proxyAnswer(state.settings.profiles['default']?.proxyPilot, VPN).levelOfControl).toBe('not_controllable')
    expect(isPilotChallenge(state.settings.profiles['default']?.proxyPilot, 'fr.proxy.example', 443)).toBe(false)
    expect(reduce(state, connect, ctx)).toBe(state)
    expect(cleanPilot(state.settings.profiles['default']?.proxyPilot)).toEqual({ ...pilot, gone: true, changed: true })
    expect(reduce(state, allow, ctx).settings.profiles['default']?.proxyPilot).toEqual(pilot)
    expect(reduce(state, { ...allow, allowed: false }, ctx).settings.profiles['default']).toBeUndefined()
    expect(run([allow, forget]).settings.profiles['default']).toBeUndefined()
  })

  it('gives the proxy back when the person removes the extension, a cut route included', () => {
    const removed = { type: 'extension/forget-proxy-control' as const, profileId: 'default', extensionId: VPN, removed: true }
    for (const before of [run([allow, connect]), run([allow, connect, { ...removed, removed: false }])]) {
      const state = reduce(before, removed, ctx)
      expect(state.settings.profiles['default']).toBeUndefined()
      expect(planProxies(state.settings)).toBeNull()
      expect(holdsOwnLookups(state.settings)).toBe(false)
    }
    // The removal of another extension takes nothing.
    const held = run([allow, connect])
    expect(reduce(held, { ...removed, extensionId: OTHER }, ctx)).toBe(held)
  })

  it('gives the proxy back when the person switches the extension off, keeps the switch, and takes no route from it meanwhile', () => {
    const off = { type: 'extension/set-enabled' as const, profileId: 'default', extensionId: VPN, enabled: false }
    const state = run([allow, connect, off])
    expect(state.settings.profiles['default']).toEqual({ disabledExtensions: [VPN], proxyPilot: { id: VPN, name: 'VPN' } })
    expect(planProxies(state.settings)).toBeNull()
    // A `set` it sent just before it was taken out of the session changes nothing.
    expect(reduce(state, connect, ctx)).toBe(state)
    const back = reduce(state, { ...off, enabled: true }, ctx)
    expect(reduce(back, connect, ctx).settings.profiles['default']?.proxyPilot).toEqual(pilot)
    // Switching another one off takes nothing; a cut route goes whole, as its agreement was gone already.
    expect(run([allow, connect, { ...off, extensionId: OTHER }]).settings.profiles['default']?.proxyPilot).toEqual(pilot)
    expect(run([allow, connect, { type: 'extension/forget-proxy-control', profileId: 'default', extensionId: VPN }, off]).settings.profiles['default']?.proxyPilot).toBeUndefined()
  })

  it('gives back at the launch what a former version left behind: a route cut by an uninstall, a route of a switched-off extension', () => {
    const read = (own: Record<string, unknown>) => cleanProfileOverrides({ default: own })['default']
    expect(read({ proxyPilot: { ...pilot, gone: true } })).toBeUndefined()
    expect(read({ proxyPilot: pilot, disabledExtensions: [VPN] })).toEqual({ disabledExtensions: [VPN], proxyPilot: { id: VPN, name: 'VPN' } })
    expect(read({ proxyPilot: { ...pilot, gone: true, changed: true }, disabledExtensions: [VPN] })).toEqual({ disabledExtensions: [VPN] })
    expect(read({ proxyPilot: pilot })).toEqual({ proxyPilot: pilot })
  })

  it('is not an action the interface may send', () => {
    expect(interfaceMayDispatch({ type: 'extension/forget-proxy-control', profileId: 'default', extensionId: VPN }, [])).toBe(false)
  })
})
