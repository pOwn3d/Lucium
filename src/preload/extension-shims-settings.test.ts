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
  const manifest = { manifest_version: 3, permissions: ['privacy', 'proxy'] }
  const chrome: Record<string, any> = { runtime: { id: 'abcdefghijklmnopabcdefghijklmnop', getManifest: () => manifest, onConnect: { addListener: vi.fn() } }, storage: {}, ...namespaces }
  g['chrome'] = chrome
  g['__luciumShim'] = { call: vi.fn(async () => undefined), onEvent: vi.fn() }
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
