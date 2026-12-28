// The message of a refused protected playback: said in the window, once, with the way to another browser.

import { describe, expect, it, vi } from 'vitest'
import type { BrowserWindow } from 'electron'
import { tellProtectedPlayback, type ProtectedPlaybackHost } from './protected-playback'

const openInOtherBrowser = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => undefined))
vi.mock('./other-browser', () => ({ openInOtherBrowser }))
vi.mock('electron', () => ({ components: undefined }))

const host = (): ProtectedPlaybackHost => ({ isGuest: () => false, showToast: vi.fn() }) as unknown as ProtectedPlaybackHost
const WIN = { isDestroyed: () => false } as BrowserWindow
const TAB = { url: 'https://www.netflix.com/watch/1', spaceId: 's', private: false }

describe('tellProtectedPlayback', () => {
  // One test: the « once per run » is the module's.
  it('says it in the window that holds the page, once, and its button opens that page in another browser', () => {
    const gone = host()
    tellProtectedPlayback(gone, { isDestroyed: () => true } as BrowserWindow, () => TAB, true)
    expect(gone.showToast).not.toHaveBeenCalled()
    const shown = host()
    tellProtectedPlayback(shown, WIN, () => TAB, true)
    tellProtectedPlayback(shown, WIN, () => TAB, true)
    expect(shown.showToast).toHaveBeenCalledTimes(1)
    const [message, action] = vi.mocked(shown.showToast).mock.calls[0]!
    expect(message).toContain('contenus protégés')
    expect(action!.label).toBe('Ouvrir dans un autre navigateur…')
    action!.run()
    expect(openInOtherBrowser).toHaveBeenCalledWith(shown, WIN, TAB)
  })
})

describe('tellProtectedPlayback in a guest window', () => {
  it('says it without a button to another browser', async () => {
    vi.resetModules()
    const fresh = await import('./protected-playback')
    const guest = { ...host(), isGuest: () => true } as ProtectedPlaybackHost
    fresh.tellProtectedPlayback(guest, WIN, () => TAB, true)
    expect(vi.mocked(guest.showToast).mock.calls[0]![1]).toBeUndefined()
  })
})
