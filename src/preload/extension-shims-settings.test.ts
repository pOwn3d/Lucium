// chrome.privacy and chrome.proxy as a VPN extension uses them (Surfshark): its window reads each setting through a callback, subscribes to its changes and unsubscribes
// when a screen leaves. The function the preload injects is run for real, against the settings the extension library and Electron really leave there.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const contextBridge = { exposeInMainWorld: vi.fn(), executeInMainWorld: vi.fn() }
const ipcRenderer = { invoke: vi.fn(), on: vi.fn() }
vi.mock('electron', () => ({ contextBridge, ipcRenderer }))

const proc = process as unknown as { type?: string; contextIsolated?: boolean }
const before = { type: proc.type, isolated: proc.contextIsolated }
const g = globalThis as Record<string, any>

/** The library's setting (electron-chrome-extensions 4.10.0): nothing answers, and its event can only be listened to. */
const librarySetting = () => ({ onChange: { addListener: () => {} }, set() {}, get() {}, clear() {} })

async function shimmed(namespaces: Record<string, unknown>): Promise<Record<string, any>> {
  vi.resetModules()
  g['__luciumBridged'] = undefined
  contextBridge.executeInMainWorld.mockReset()
  contextBridge.executeInMainWorld.mockImplementation((script: { args?: unknown[] }) => (script.args === undefined ? true : undefined))
  proc.type = 'service-worker'
  proc.contextIsolated = true
  await import('./extension-shims')
  const call = contextBridge.executeInMainWorld.mock.calls.map(([script]) => script).find((script) => script.args !== undefined)
  const manifest = { manifest_version: 3, permissions: ['privacy', 'proxy', 'identity'] }
  const chrome: Record<string, any> = { runtime: { id: 'abcdefghijklmnopabcdefghijklmnop', getManifest: () => manifest, onConnect: { addListener: vi.fn() } }, storage: {}, ...namespaces }
  g['chrome'] = chrome
  // The main process, as it answers an extension the person did not allow (main/engine/proxy-pilot.ts): the proxy and the WebRTC policy are asked there.
  g['__luciumShim'] = {
    call: vi.fn(async (_id: string, api: string, method: string) => {
      if (api === 'identity') throw new Error(`chrome.identity.${method} is not supported in Lucium: it has no browser account`)
      if (method === 'get' || method === 'webRtcGet') return { value: api === 'proxy' ? { mode: 'system' } : 'default', levelOfControl: 'not_controllable' }
      if (method === 'set' || method === 'webRtcSet') throw new Error('Lucium does not let an extension change this setting of the browser.')
      return undefined
    }),
    onEvent: vi.fn()
  }
  call.func(...call.args)
  Object.freeze(chrome)
  call.func(...call.args)
  return chrome
}

const vpnNamespaces = () => ({
  privacy: {
    network: { networkPredictionEnabled: librarySetting(), webRTCIPHandlingPolicy: librarySetting() },
    services: { autofillAddressEnabled: librarySetting(), autofillCreditCardEnabled: librarySetting(), passwordSavingEnabled: librarySetting() },
    websites: { hyperlinkAuditingEnabled: librarySetting() }
  },
  proxy: { settings: librarySetting() }
})

/** How the extension turns a callback API into a promise. */
const read = (chrome: Record<string, any>, setting: any, member: string, details: unknown = {}) =>
  new Promise((resolve, reject) => setting[member](details, (value: unknown) => (chrome['runtime'].lastError ? reject(new Error(chrome['runtime'].lastError.message)) : resolve(value))))

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  proc.type = before.type
  proc.contextIsolated = before.isolated
  delete g['chrome']
  delete g['__luciumShim']
  vi.restoreAllMocks()
})

describe('the settings of the browser an extension may ask to control', () => {
  it('lets a screen subscribe to a setting and unsubscribe when it leaves', async () => {
    const chrome = await shimmed(vpnNamespaces())
    for (const setting of [chrome['privacy'].network.webRTCIPHandlingPolicy, chrome['proxy'].settings]) {
      const listener = () => {}
      setting.onChange.addListener(listener)
      expect(setting.onChange.hasListener(listener)).toBe(true)
      setting.onChange.removeListener(listener)
      expect(setting.onChange.hasListener(listener)).toBe(false)
    }
  })

  it('answers that no extension can control them, and claims no protection', async () => {
    const chrome = await shimmed(vpnNamespaces())
    const { network, services, websites } = chrome['privacy']
    await expect(read(chrome, chrome['proxy'].settings, 'get')).resolves.toEqual({ value: { mode: 'system' }, levelOfControl: 'not_controllable' })
    await expect(read(chrome, network.webRTCIPHandlingPolicy, 'get')).resolves.toEqual({ value: 'default', levelOfControl: 'not_controllable' })
    for (const setting of [network.networkPredictionEnabled, services.autofillAddressEnabled, services.autofillCreditCardEnabled, services.passwordSavingEnabled, websites.hyperlinkAuditingEnabled]) {
      await expect(setting.get({})).resolves.toEqual({ value: true, levelOfControl: 'not_controllable' })
    }
  })

  it('refuses a change instead of accepting it, so that a VPN never believes it holds the traffic', async () => {
    const chrome = await shimmed(vpnNamespaces())
    for (const setting of [chrome['proxy'].settings, chrome['privacy'].network.webRTCIPHandlingPolicy]) {
      await expect(setting.set({ value: {} })).rejects.toThrow('Lucium does not let an extension change this setting of the browser.')
      await expect(read(chrome, setting, 'set')).rejects.toThrow('does not let an extension change')
      await expect(setting.clear({})).resolves.toBeUndefined()
      await expect(read(chrome, setting, 'get')).resolves.toMatchObject({ levelOfControl: 'not_controllable' })
    }
  })

  it('says clearly that no extension turns off the password manager, and leaves the setting unchanged', async () => {
    const chrome = await shimmed(vpnNamespaces())
    const setting = chrome['privacy'].services.passwordSavingEnabled
    await expect(setting.set({ value: false })).rejects.toThrow('does not let an extension turn off the password manager')
    await expect(read(chrome, setting, 'set', { value: false })).rejects.toThrow('turn off the password manager')
    await expect(setting.get({})).resolves.toEqual({ value: true, levelOfControl: 'not_controllable' })
    // `clear` is not a refusal: the extension never set anything, so there is nothing to give back (the platform lets it return on a setting it cannot control, and an
    // extension that restores the setting when it stops would otherwise fail on a call that cannot do harm). It changes nothing.
    await expect(setting.clear({})).resolves.toBeUndefined()
    await expect(setting.clear({ scope: 'regular' })).resolves.toBeUndefined()
    await expect(setting.get({})).resolves.toEqual({ value: true, levelOfControl: 'not_controllable' })
    // Another setting keeps the general refusal.
    await expect(chrome['privacy'].services.autofillAddressEnabled.set({ value: false })).rejects.toThrow('change this setting of the browser')
  })

  it('answers the account methods of chrome.identity with an error, not a TypeError', async () => {
    // Neither Electron nor the extension library defines chrome.identity (see the head of extension-shims.ts): the shim is the one that defines it.
    const chrome = await shimmed(vpnNamespaces())
    for (const name of ['getAuthToken', 'getProfileUserInfo', 'getAccounts', 'clearAllCachedAuthTokens', 'removeCachedAuthToken']) {
      expect(typeof chrome['identity'][name], name).toBe('function')
      await expect(chrome['identity'][name]({}), name).rejects.toThrow(`chrome.identity.${name} is not supported in Lucium`)
      await expect(read(chrome, chrome['identity'], name), name).rejects.toThrow('not supported in Lucium')
    }
  })

  it('asks the main process for the proxy and the WebRTC policy, with what the extension gave', async () => {
    const chrome = await shimmed(vpnNamespaces())
    const value = { value: { mode: 'fixed_servers' } }
    await chrome['proxy'].settings.set(value).catch(() => {})
    await chrome['proxy'].settings.clear({ scope: 'regular' })
    await chrome['privacy'].network.webRTCIPHandlingPolicy.set({ value: 'default' }).catch(() => {})
    const calls = g['__luciumShim'].call.mock.calls.map(([, api, method, args]: unknown[]) => [api, method, args])
    expect(calls).toEqual([
      ['proxy', 'set', [value]],
      ['proxy', 'clear', [{ scope: 'regular' }]],
      ['privacy', 'webRtcSet', [{ value: 'default' }]]
    ])
    expect(typeof chrome['proxy'].onProxyError.addListener).toBe('function')
  })

  it('adds nothing to an extension that has neither namespace', async () => {
    const chrome = await shimmed({})
    expect(chrome['privacy']).toBeUndefined()
    expect(chrome['proxy']).toBeUndefined()
  })

  it('says it in the console when a setting cannot be replaced', async () => {
    const frozen = vpnNamespaces()
    Object.freeze(frozen.proxy.settings)
    await shimmed(frozen)
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('chrome.proxy.settings.get could not be defined'), expect.any(String))
  })
})
