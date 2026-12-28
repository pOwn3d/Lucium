// The channel of a refused protected playback in the real engine: one listener, heard from the main frame of one of its pages only.

import { describe, expect, it, vi } from 'vitest'
import { PROTECTED_PLAYBACK_CHANNEL } from '@shared/protected-playback'
import { constructEngine, world } from './engine-constructed.test-support'

vi.mock('electron', async () => (await import('./engine-constructed.test-support')).engineElectron())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined, handleCRXProtocol: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

describe('a refused protected playback in the engine', () => {
  it('reaches the page of a main frame, and nothing else', async () => {
    const refused = vi.fn()
    const engine = await constructEngine()
    const inside = engine as unknown as { installChromeApp(ses: unknown): void; pageOfContents(sender: { id: number }): unknown }
    inside.pageOfContents = (sender) => (sender.id === 7 ? { protectedPlaybackRefused: refused } : undefined)
    inside.installChromeApp({ registerPreloadScript: vi.fn() })
    const heard = world.ipcOn.get(PROTECTED_PLAYBACK_CHANNEL)!
    const main = {}
    heard({ sender: { id: 7, mainFrame: main }, senderFrame: {} })
    heard({ sender: { id: 8, mainFrame: main }, senderFrame: main })
    expect(refused).not.toHaveBeenCalled()
    heard({ sender: { id: 7, mainFrame: main }, senderFrame: main })
    expect(refused).toHaveBeenCalledTimes(1)
  }, 60_000)
})
