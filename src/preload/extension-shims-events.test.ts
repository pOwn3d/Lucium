// The preload side of the events of the history and the favourites, `chrome.tabs.executeScript` of a Manifest V2 extension and what its
// background page is told of its load. The function it injects is run for real.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const contextBridge = { exposeInMainWorld: vi.fn(), executeInMainWorld: vi.fn() }
const ipcRenderer = { invoke: vi.fn(), on: vi.fn() }
vi.mock('electron', () => ({ contextBridge, ipcRenderer }))

const proc = process as unknown as { type?: string; contextIsolated?: boolean }
const before = { type: proc.type, isolated: proc.contextIsolated }
const g = globalThis as Record<string, any>

async function shimmed(manifest: Record<string, unknown>, extra: Record<string, unknown> = {}, call = vi.fn(async (..._args: unknown[]): Promise<unknown> => [])) {
  vi.resetModules()
  g['__luciumBridged'] = undefined
  contextBridge.executeInMainWorld.mockReset()
  contextBridge.executeInMainWorld.mockImplementation((script: { args?: unknown[] }) => (script.args === undefined ? true : undefined))
  proc.type = 'service-worker'
  proc.contextIsolated = true
  await import('./extension-shims')
  const injected = contextBridge.executeInMainWorld.mock.calls.map(([script]) => script).find((script) => script.args !== undefined)
  const chrome: Record<string, any> = { runtime: { id: 'abcdefghijklmnopabcdefghijklmnop', getManifest: () => manifest, onConnect: { addListener: vi.fn() } }, storage: {}, ...extra }
  g['chrome'] = chrome
  g['__luciumShim'] = { call, onEvent: vi.fn() }
  injected.func(...injected.args)
  // The library freezes `chrome` once it is done: that is what the second pass goes by.
  Object.freeze(chrome)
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
  delete g['__luciumBackgroundPage']
  vi.restoreAllMocks()
})

const asked = (call: ReturnType<typeof vi.fn>, api: string, method: string) => call.mock.calls.filter((sent) => sent[1] === api && sent[2] === method).length

describe('the events of the history and the favourites', () => {
  it('ask the browser to watch only once an extension listens', async () => {
    const { chrome, call } = await shimmed({ manifest_version: 3, permissions: ['history', 'bookmarks'] })
    expect(asked(call, 'history', 'listen') + asked(call, 'bookmarks', 'listen')).toBe(0)
    chrome['history'].onVisited.addListener(() => {})
    chrome['bookmarks'].onCreated.addListener(() => {})
    expect([asked(call, 'history', 'listen'), asked(call, 'bookmarks', 'listen')]).toEqual([1, 1])
  })
})

/** `chrome.tabs.executeScript` as the library leaves it: an async function over a call of the browser that only answers a callback. */
function libraryTabs() {
  const native = vi.fn((...args: unknown[]) => {
    const callback = args[args.length - 1]
    if (typeof callback === 'function') queueMicrotask(() => callback(['ran']))
  })
  return { native, tabs: { executeScript: async (...args: unknown[]) => void native(...args.filter((arg) => arg !== undefined)) } }
}

describe('chrome.tabs.executeScript of Manifest V2', () => {
  it('resolves with what the script gave when no callback is passed, and still calls a callback', async () => {
    const { native, tabs } = libraryTabs()
    const { chrome } = await shimmed({ manifest_version: 2, permissions: ['tabs'] }, { tabs })
    await expect(chrome['tabs'].executeScript(4, { code: '1' })).resolves.toEqual(['ran'])
    expect(native.mock.calls[0]!.slice(0, 2)).toEqual([4, { code: '1' }])
    await expect(chrome['tabs'].executeScript({ code: '1' })).resolves.toEqual(['ran'])
    const result = await new Promise((resolve) => expect(chrome['tabs'].executeScript(4, { code: '1' }, resolve)).toBeUndefined())
    expect(result).toEqual(['ran'])
  })

  it('is left alone in Manifest V3', async () => {
    const { tabs } = libraryTabs()
    const original = tabs.executeScript
    const { chrome } = await shimmed({ manifest_version: 3, permissions: ['tabs'] }, { tabs })
    expect(chrome['tabs'].executeScript).toBe(original)
  })
})

describe('the background page of a Manifest V2 extension', () => {
  it('is told that it was installed as soon as it listens, asking once for both events', async () => {
    g['__luciumBackgroundPage'] = true
    const call = vi.fn(async (..._args: unknown[]): Promise<unknown> => [{ event: 'onInstalled', details: { reason: 'install' } }, { event: 'onStartup' }])
    const { chrome } = await shimmed({ manifest_version: 2, permissions: [] }, {}, call)
    const installed = vi.fn()
    const started = vi.fn()
    chrome['runtime'].onInstalled.addListener(installed)
    chrome['runtime'].onStartup.addListener(started)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(installed.mock.calls).toEqual([[{ reason: 'install' }]])
    expect(started).toHaveBeenCalledTimes(1)
    expect(asked(call, 'events', 'lifecycle')).toBe(1)
  })
})
