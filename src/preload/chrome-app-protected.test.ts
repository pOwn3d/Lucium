// The request for Widevine a page makes, watched on Windows and Linux only (src/preload/chrome-app.ts).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { PROTECTED_PLAYBACK_CHANNEL } from '@shared/protected-playback'

const contextBridge = { executeInMainWorld: vi.fn() }
const ipcRenderer = { send: vi.fn() }
vi.mock('electron', () => ({ contextBridge, ipcRenderer }))

const g = globalThis as Record<string, any>
const platform = process.platform
const navigatorBefore = Object.getOwnPropertyDescriptor(g, 'Navigator')

async function load(system: string): Promise<{ func: (report: () => void) => void; args: [() => void] } | undefined> {
  vi.resetModules()
  contextBridge.executeInMainWorld.mockReset()
  ipcRenderer.send.mockReset()
  Object.defineProperty(process, 'platform', { value: system, configurable: true })
  await import('./chrome-app')
  return contextBridge.executeInMainWorld.mock.calls.map(([call]) => call).find((call) => call.func.name === 'mainWorldProtectedPlayback')
}

/** A page whose engine refuses, or grants, every key system. */
function page(answer: () => Promise<unknown>): { ask(system: unknown): Promise<unknown> } {
  class Navigator {
    requestMediaKeySystemAccess(..._args: unknown[]): Promise<unknown> {
      return answer()
    }
  }
  Object.defineProperty(g, 'Navigator', { value: Navigator, configurable: true })
  const navigator = new Navigator()
  return { ask: (system) => navigator.requestMediaKeySystemAccess(system, []) }
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: platform, configurable: true })
  if (navigatorBefore) Object.defineProperty(g, 'Navigator', navigatorBefore)
  else delete g['Navigator']
})

describe('the request for a protected playback', () => {
  it('is not touched on macOS', async () => {
    expect(await load('darwin')).toBeUndefined()
  })

  it.each(['win32', 'linux'])('tells the main process once when Widevine is refused (%s), and the page keeps its answer', async (system) => {
    const installed = (await load(system))!
    const refusal = new Error('NotSupportedError')
    const at = page(() => Promise.reject(refusal))
    installed.func(installed.args[0])
    await expect(at.ask('com.widevine.alpha')).rejects.toBe(refusal)
    await expect(at.ask('com.widevine.alpha')).rejects.toBe(refusal)
    await settle()
    expect(ipcRenderer.send.mock.calls).toEqual([[PROTECTED_PLAYBACK_CHANNEL]])
  })

  it('says nothing for another key system, nor for a request that is granted', async () => {
    const installed = (await load('win32'))!
    const refused = page(() => Promise.reject(new Error('no')))
    installed.func(installed.args[0])
    await expect(refused.ask('org.w3.clearkey')).rejects.toThrow('no')
    await expect(refused.ask({ toString: () => 'com.widevine.alpha' })).rejects.toThrow('no')
    const granted = page(async () => 'access')
    installed.func(installed.args[0])
    await expect(granted.ask('com.widevine.alpha')).resolves.toBe('access')
    await settle()
    expect(ipcRenderer.send).not.toHaveBeenCalled()
  })
})
