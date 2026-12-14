// The small APIs as an extension finds them: there for the permission, absent without it, and the listener of an utterance heard back. The function the preload
// injects is run for real.

import { afterEach, describe, expect, it, vi } from 'vitest'

const contextBridge = { exposeInMainWorld: vi.fn(), executeInMainWorld: vi.fn() }
const ipcRenderer = { invoke: vi.fn(), on: vi.fn() }
vi.mock('electron', () => ({ contextBridge, ipcRenderer }))

const proc = process as unknown as { type?: string; contextIsolated?: boolean }
const before = { type: proc.type, isolated: proc.contextIsolated }
const g = globalThis as Record<string, any>

async function shimmed(permissions: string[], manifestVersion = 3) {
  vi.resetModules()
  g['__luciumBridged'] = undefined
  contextBridge.executeInMainWorld.mockReset()
  contextBridge.executeInMainWorld.mockImplementation((script: { args?: unknown[] }) => (script.args === undefined ? true : undefined))
  proc.type = 'service-worker'
  proc.contextIsolated = true
  await import('./extension-shims')
  const script = contextBridge.executeInMainWorld.mock.calls.map(([s]) => s).find((s) => s.args !== undefined)
  const chrome: Record<string, any> = { runtime: { id: 'abcdefghijklmnopabcdefghijklmnop', getManifest: () => ({ manifest_version: manifestVersion, permissions }), onConnect: { addListener: vi.fn() } }, cookies: {} }
  const listeners: Array<(api: string, name: string, args: unknown[]) => void> = []
  const call = vi.fn(async (..._args: any[]) => undefined)
  g['chrome'] = chrome
  g['__luciumShim'] = { call, onEvent: (listener: (api: string, name: string, args: unknown[]) => void) => listeners.push(listener) }
  script.func(...script.args)
  Object.freeze(chrome)
  script.func(...script.args)
  return { chrome, call, send: (api: string, name: string, args: unknown[]) => listeners.forEach((listener) => listener(api, name, args)) }
}

afterEach(() => {
  proc.type = before.type
  proc.contextIsolated = before.isolated
  delete g['chrome']
  delete g['__luciumShim']
})

const ALL = ['search', 'fontSettings', 'tts', 'readingList', 'cookies']

describe('the small APIs of the preload', () => {
  it('defines them for an extension that declared their permission', async () => {
    const { chrome, call } = await shimmed(ALL)
    await chrome['search'].query({ text: 'a' })
    await chrome['fontSettings'].getFontList()
    await chrome['readingList'].query({})
    await chrome['cookies'].getPartitionKey({ tabId: 1 })
    expect(call.mock.calls.map(([, api, method]) => `${api}.${method}`)).toEqual(['search.query', 'fontSettings.getFontList', 'readingList.query', 'cookies.getPartitionKey'])
  })

  it('defines none without it, and no reading list in a Manifest V2', async () => {
    const { chrome } = await shimmed([])
    for (const name of ['search', 'fontSettings', 'tts', 'readingList']) expect(chrome[name], name).toBeUndefined()
    expect(chrome['cookies'].getPartitionKey).toBeUndefined()
    expect((await shimmed(ALL, 2)).chrome['readingList']).toBeUndefined()
  })

  it('hands the events of an utterance to its listener, until the last one', async () => {
    const { chrome, call, send } = await shimmed(['tts'])
    const onEvent = vi.fn()
    await chrome['tts'].speak('bonjour', { onEvent, rate: 2 })
    const [, , , args] = call.mock.calls[0]!
    expect(args.slice(0, 2)).toEqual(['bonjour', { rate: 2 }])
    const id = args[2]
    send('tts', 'event', [id, { type: 'start', isFinalEvent: false }])
    send('tts', 'event', ['another', { type: 'start', isFinalEvent: false }])
    send('tts', 'event', [id, { type: 'end', isFinalEvent: true }])
    send('tts', 'event', [id, { type: 'start', isFinalEvent: false }])
    expect(onEvent.mock.calls.map(([event]) => event.type)).toEqual(['start', 'end'])
  })
})
