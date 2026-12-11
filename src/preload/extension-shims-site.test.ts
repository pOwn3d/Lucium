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

  it('hands the declarativeContent rules to the browser as plain data, and its answer back', async () => {
    const { chrome, call } = await shimmed(ALL, vi.fn(async (..._args: unknown[]) => ['kept']))
    const api = chrome['declarativeContent']
    const rule = { conditions: [new api.PageStateMatcher({ pageUrl: { hostEquals: 'example.com' } })], actions: [new api.ShowAction()] }
    await expect(api.onPageChanged.addRules([rule])).resolves.toEqual(['kept'])
    const [, name, method, [sent]] = call.mock.calls[0] as unknown as [string, string, string, [Array<{ conditions: object[]; actions: object[] }>]]
    expect([name, method]).toEqual(['declarativeContent', 'addRules'])
    expect(Object.getPrototypeOf(sent[0]!.conditions[0])).toBe(Object.prototype)
    expect(sent[0]!.actions).toEqual([{ instanceType: 'declarativeContent.ShowAction' }])
    await new Promise<void>((resolve) => api.onPageChanged.removeRules(undefined, () => resolve()))
    expect(call.mock.calls[1]!.slice(1, 3)).toEqual(['declarativeContent', 'removeRules'])
    await expect(api.onPageChanged.getRules()).resolves.toEqual(['kept'])
  })

  it('answers a request for the screen as a cancelled one, and asks the browser for nothing', async () => {
    const { chrome, call } = await shimmed(ALL)
    const answer = await new Promise((resolve) => chrome['desktopCapture'].chooseDesktopMedia(['screen', 'window'], (id: string, options: unknown) => resolve([id, options])))
    expect(answer).toEqual(['', { canRequestAudioTrack: false }])
    expect(call).not.toHaveBeenCalled()
  })
})
