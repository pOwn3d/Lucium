// chrome.pageCapture, chrome.contentSettings, chrome.declarativeContent and chrome.desktopCapture as the preload defines them. The function it injects is run for real.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const contextBridge = { exposeInMainWorld: vi.fn(), executeInMainWorld: vi.fn() }
const ipcRenderer = { invoke: vi.fn(), on: vi.fn() }
vi.mock('electron', () => ({ contextBridge, ipcRenderer }))

const proc = process as unknown as { type?: string; contextIsolated?: boolean }
const before = { type: proc.type, isolated: proc.contextIsolated }
const g = globalThis as Record<string, any>
const ALL = ['pageCapture', 'contentSettings', 'declarativeContent', 'desktopCapture']

async function shimmed(permissions: string[], call = vi.fn(async (..._args: unknown[]): Promise<unknown> => undefined)) {
  vi.resetModules()
  g['__luciumBridged'] = undefined
  contextBridge.executeInMainWorld.mockReset()
  contextBridge.executeInMainWorld.mockImplementation((script: { args?: unknown[] }) => (script.args === undefined ? true : undefined))
  proc.type = 'service-worker'
  proc.contextIsolated = true
  await import('./extension-shims')
  const injected = contextBridge.executeInMainWorld.mock.calls.map(([script]) => script).find((script) => script.args !== undefined)
  const manifest = { manifest_version: 3, permissions }
  const chrome: Record<string, any> = { runtime: { id: 'abcdefghijklmnopabcdefghijklmnop', getManifest: () => manifest, onConnect: { addListener: vi.fn() } }, storage: {} }
  g['chrome'] = chrome
  g['__luciumShim'] = { call, onEvent: vi.fn() }
  injected.func(...injected.args)
  return { chrome, call }
}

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

describe('the APIs of an extension about pages and sites', () => {
  it('are there only for the extension that declared them', async () => {
    const { chrome } = await shimmed([])
    for (const name of ALL) expect(chrome[name], name).toBeUndefined()
  })

  it('hands the copy of a page as a Blob', async () => {
    const { chrome, call } = await shimmed(ALL, vi.fn(async () => new TextEncoder().encode('MIME')))
    const blob: Blob = await chrome['pageCapture'].saveAsMHTML({ tabId: 4 })
    expect(blob.type).toBe('multipart/related')
    await expect(blob.text()).resolves.toBe('MIME')
    expect(call).toHaveBeenCalledWith(expect.any(String), 'pageCapture', 'saveAsMHTML', [{ tabId: 4 }])
  })

  it('sends the JavaScript setting to the browser, and refuses every other setting without asking it', async () => {
    const { chrome, call } = await shimmed(ALL)
    const details = { primaryPattern: 'https://example.com/*', setting: 'block' }
    await chrome['contentSettings'].javascript.set(details)
    expect(call).toHaveBeenCalledWith(expect.any(String), 'contentSettings', 'javascript.set', [details])
    call.mockClear()
    await expect(chrome['contentSettings'].camera.set({ primaryPattern: '<all_urls>', setting: 'allow' })).rejects.toThrow('does not let an extension')
    await expect(chrome['contentSettings'].location.get({ primaryUrl: 'https://example.com/' })).rejects.toThrow('does not let an extension')
    await expect(chrome['contentSettings'].javascript.clear({})).rejects.toThrow('does not let an extension')
    expect(call).not.toHaveBeenCalled()
  })

  it('keeps the rules that show the action, as an extension replaces them when installed', async () => {
    const { chrome } = await shimmed(ALL)
    const api = chrome['declarativeContent']
    const rule = { conditions: [new api.PageStateMatcher({ pageUrl: { hostEquals: 'example.com' } })], actions: [new api.ShowAction()] }
    await new Promise<void>((resolve) => api.onPageChanged.removeRules(undefined, () => api.onPageChanged.addRules([rule], () => resolve())))
    const [held] = await api.onPageChanged.getRules()
    expect(held).toMatchObject({ priority: 100, conditions: [{ pageUrl: { hostEquals: 'example.com' } }] })
    await api.onPageChanged.removeRules([held.id])
    await expect(api.onPageChanged.getRules()).resolves.toEqual([])
  })

  it('refuses a rule that would put a script in pages', async () => {
    const { chrome } = await shimmed(ALL)
    const api = chrome['declarativeContent']
    await expect(api.onPageChanged.addRules([{ conditions: [], actions: [new api.RequestContentScript({ js: ['x.js'] })] }])).rejects.toThrow('puts no script')
    await expect(api.onPageChanged.getRules()).resolves.toEqual([])
  })

  it('answers a request for the screen as a cancelled one, and asks the browser for nothing', async () => {
    const { chrome, call } = await shimmed(ALL)
    const answer = await new Promise((resolve) => chrome['desktopCapture'].chooseDesktopMedia(['screen', 'window'], (id: string, options: unknown) => resolve([id, options])))
    expect(answer).toEqual(['', { canRequestAudioTrack: false }])
    expect(call).not.toHaveBeenCalled()
  })
})
