// Answers of chrome.* that were false for an extension: tabs.duplicate, management.setEnabled, chrome.action. The function the preload injects is run for real against
// a made-up `chrome`, with the library's script between its two passes: it puts objects of its own where the browser's were.

import { afterEach, describe, expect, it, vi } from 'vitest'

const contextBridge = { exposeInMainWorld: vi.fn(), executeInMainWorld: vi.fn() }
vi.mock('electron', () => ({ contextBridge, ipcRenderer: { invoke: vi.fn(), on: vi.fn() } }))

const ID = 'abcdefghijklmnopabcdefghijklmnop'
const proc = process as unknown as { type?: string; contextIsolated?: boolean }
const before = { type: proc.type, isolated: proc.contextIsolated }
const g = globalThis as Record<string, any>

async function injected(): Promise<() => void> {
  vi.resetModules()
  g['__luciumBridged'] = undefined
  contextBridge.executeInMainWorld.mockReset()
  contextBridge.executeInMainWorld.mockImplementation((script: { args?: unknown[] }) => (script.args === undefined ? true : undefined))
  proc.type = 'service-worker'
  proc.contextIsolated = true
  await import('./extension-shims')
  const call = contextBridge.executeInMainWorld.mock.calls.map(([script]) => script).find((script) => script.args !== undefined)
  return () => call.func(...call.args)
}

/** The shims around the library's script, for an extension with this manifest. */
async function start(manifest: Record<string, unknown>) {
  const native = { get: vi.fn(), query: vi.fn(), update: vi.fn() }
  const library = {
    ...native,
    get: vi.fn(async (id: number) => ({ id, windowId: 1, index: 2, url: 'https://shop.example/' })),
    create: vi.fn(async (props: Record<string, unknown>) => ({ id: 99, ...props }))
  }
  const color = { value: undefined as unknown }
  const action: Record<string, any> = { isEnabled: vi.fn(async () => false), getBadgeBackgroundColor: vi.fn(async () => color.value) }
  const browserSetEnabled = vi.fn(async () => undefined)
  const management = { setEnabled: browserSetEnabled }
  const chrome: Record<string, any> = { runtime: { id: ID, getManifest: () => manifest, onConnect: { addListener: vi.fn() } }, tabs: native, action, management, storage: {} }
  const bridge = { call: vi.fn(async (..._args: unknown[]): Promise<unknown> => undefined), onEvent: vi.fn() }
  g['chrome'] = chrome
  g['__luciumShim'] = bridge
  const run = await injected()
  run()
  chrome['tabs'] = { ...chrome['tabs'], ...library }
  Object.freeze(chrome)
  run()
  return { chrome, bridge, library, color, browserSetEnabled }
}

afterEach(() => {
  proc.type = before.type
  proc.contextIsolated = before.isolated
  delete g['chrome']
  delete g['__luciumShim']
  delete g['OffscreenCanvas']
})

describe('tabs.duplicate', () => {
  it('opens the copy with the chrome.tabs the library put in place, which the browser\'s one cannot', async () => {
    const { chrome, library } = await start({ manifest_version: 3, permissions: ['tabs'] })
    await expect(chrome['tabs'].duplicate(5)).resolves.toMatchObject({ id: 99, url: 'https://shop.example/', index: 3 })
    expect(library.create).toHaveBeenCalledWith({ url: 'https://shop.example/', windowId: 1, index: 3, active: true })
  })
})

describe('management.setEnabled', () => {
  it('is asked of the main process instead of the browser\'s own, which answers success and does nothing', async () => {
    const { chrome, bridge, browserSetEnabled } = await start({ manifest_version: 3, permissions: ['management'] })
    bridge.call.mockRejectedValueOnce(new Error("Error invoking remote method 'lucium-shim': Error: Failed to find extension with id nope."))
    await expect(chrome['management'].setEnabled('nope', false)).rejects.toThrow(/^Failed to find extension with id nope\.$/)
    expect(bridge.call).toHaveBeenCalledWith(ID, 'management', 'setEnabled', ['nope', false])
    expect(browserSetEnabled).not.toHaveBeenCalled()
  })
})

describe('chrome.action', () => {
  it('hands enable, disable and isEnabled to the main process, in both forms of the call', async () => {
    const { chrome, bridge } = await start({ manifest_version: 3, action: {} })
    await chrome['action'].disable(4)
    expect(bridge.call).toHaveBeenLastCalledWith(ID, 'action', 'disable', [4])
    bridge.call.mockResolvedValueOnce(true)
    await expect(new Promise((resolve) => chrome['action'].isEnabled(resolve))).resolves.toBe(true)
    expect(bridge.call).toHaveBeenLastCalledWith(ID, 'action', 'isEnabled', [])
    await chrome['action'].enable()
    expect(bridge.call).toHaveBeenLastCalledWith(ID, 'action', 'enable', [])
  })

  it('answers the colour of a badge as four numbers, however it was written', async () => {
    // A canvas as far as it is read here: it hands a colour back as "#rrggbb" when opaque, "rgba()" otherwise.
    const read: Record<string, string> = { 'rgba(0, 0, 0, 0)': 'rgba(0, 0, 0, 0)', red: '#ff0000', '#0000ff80': 'rgba(0, 0, 255, 0.5)' }
    g['OffscreenCanvas'] = class {
      getContext() {
        let style = '#000000'
        return {
          get fillStyle() {
            return style
          },
          set fillStyle(value: string) {
            style = read[value] ?? style
          }
        }
      }
    }
    const { chrome, color } = await start({ manifest_version: 3, action: {} })
    const asked = async (value: unknown) => {
      color.value = value
      return chrome['action'].getBadgeBackgroundColor({})
    }
    await expect(asked('red')).resolves.toEqual([255, 0, 0, 255])
    await expect(asked('#0000ff80')).resolves.toEqual([0, 0, 255, 128])
    await expect(asked('no colour')).resolves.toEqual([0, 0, 0, 0])
    await expect(asked([1, 2, 3, 4])).resolves.toEqual([1, 2, 3, 4])
  })
})
