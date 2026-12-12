// chrome.omnibox as the preload gives it to the worker of an extension that declared a keyword: `suggest` answers for the text it was given.

import { afterEach, describe, expect, it, vi } from 'vitest'

const contextBridge = { exposeInMainWorld: vi.fn(), executeInMainWorld: vi.fn() }
const ipcRenderer = { invoke: vi.fn(), on: vi.fn() }
vi.mock('electron', () => ({ contextBridge, ipcRenderer }))

const proc = process as unknown as { type?: string; contextIsolated?: boolean }
const before = { type: proc.type, isolated: proc.contextIsolated }
const g = globalThis as Record<string, any>

async function worker(): Promise<{ omnibox: any; call: ReturnType<typeof vi.fn>; send: (event: string, args: unknown[]) => void }> {
  vi.resetModules()
  g['__luciumBridged'] = undefined
  contextBridge.executeInMainWorld.mockReset()
  contextBridge.executeInMainWorld.mockImplementation((script: { args?: unknown[] }) => (script.args === undefined ? true : undefined))
  proc.type = 'service-worker'
  proc.contextIsolated = true
  await import('./extension-shims')
  const injected = contextBridge.executeInMainWorld.mock.calls.map(([script]) => script).find((script) => script.args !== undefined)
  const manifest = { manifest_version: 3, permissions: [], omnibox: { keyword: 'kxp' } }
  const chrome: Record<string, any> = { runtime: { id: 'abcdefghijklmnopabcdefghijklmnop', getManifest: () => manifest, onConnect: { addListener: vi.fn() } }, storage: {} }
  g['chrome'] = chrome
  let send: (api: string, name: string, args: unknown[]) => void = () => {}
  const call = vi.fn(async () => undefined)
  g['__luciumShim'] = { call, onEvent: (listener: typeof send) => void (send = listener) }
  injected.func(...injected.args)
  return { omnibox: chrome['omnibox'], call, send: (event, args) => send('omnibox', event, args) }
}

afterEach(() => {
  proc.type = before.type
  proc.contextIsolated = before.isolated
  delete g['chrome']
  delete g['__luciumShim']
})

describe('chrome.omnibox in a worker', () => {
  it('hands each listener the text and a suggest bound to that text', async () => {
    const w = await worker()
    const heard: string[] = []
    const listener = (text: string, suggest: (items: unknown) => void): void => {
      heard.push(text)
      suggest([{ content: `${text}!`, description: text }])
    }
    w.omnibox.onInputChanged.addListener(listener)
    expect(w.omnibox.onInputChanged.hasListener(listener)).toBe(true)
    w.send('onInputChanged', ['re', 7])
    expect(heard).toEqual(['re'])
    expect(w.call).toHaveBeenCalledWith('abcdefghijklmnopabcdefghijklmnop', 'omnibox', 'suggest', [7, [{ content: 're!', description: 're' }]])
    w.omnibox.onInputChanged.removeListener(listener)
    w.send('onInputChanged', ['red', 8])
    expect(heard).toEqual(['re'])
  })

  it('sends the default suggestion to the main process', async () => {
    const w = await worker()
    await w.omnibox.setDefaultSuggestion({ description: 'Search %s' })
    expect(w.call).toHaveBeenCalledWith('abcdefghijklmnopabcdefghijklmnop', 'omnibox', 'setDefaultSuggestion', [{ description: 'Search %s' }])
  })
})
