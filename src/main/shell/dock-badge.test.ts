import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NativeImage } from 'electron'
import { badgeWriter, DockBadge, DOT_SIZE, unreadDotBitmap } from './dock-badge'

afterEach(() => vi.restoreAllMocks())

describe('the Dock badge', () => {
  it('writes the count when it changes only, and clears it when switched off', () => {
    let count = 2
    const write = vi.fn(() => true)
    const badge = new DockBadge({ count: () => count, write })
    badge.refresh()
    badge.refresh()
    count = 3
    badge.refresh()
    badge.stop()
    expect(write.mock.calls).toEqual([[2], [3], [0]])
  })

  it('says once that the system refused the number', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const badge = new DockBadge({ count: () => 1, write: () => false })
    badge.refresh()
    expect(warn).toHaveBeenCalledTimes(1)
    badge.refresh()
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

function system(platform: 'darwin' | 'win32' | 'linux') {
  const image = {} as NativeImage
  const calls = { count: vi.fn(() => true), overlay: vi.fn(), dot: vi.fn(() => image) }
  const state = { destroyed: false, pages: 0 }
  const write = badgeWriter({ platform, setBadgeCount: calls.count, window: { isDestroyed: () => state.destroyed, setOverlayIcon: calls.overlay }, dot: calls.dot, description: () => 'unread' })
  return { image, calls, state, badge: new DockBadge({ count: () => state.pages, write }) }
}

describe('the mark of each system', () => {
  it('is a dot over the taskbar button on Windows, set while pages are unread and taken away at zero', () => {
    const s = system('win32')
    s.state.pages = 2
    s.badge.refresh()
    s.state.pages = 3
    s.badge.refresh()
    s.state.pages = 0
    s.badge.refresh()
    expect(s.calls.overlay.mock.calls).toEqual([[s.image, 'unread'], [s.image, 'unread'], [null, '']])
    expect(s.calls.dot).toHaveBeenCalledTimes(1)
    expect(s.calls.count).not.toHaveBeenCalled()
  })

  it.each(['darwin', 'linux'] as const)('is the number on %s', (platform) => {
    const s = system(platform)
    s.state.pages = 4
    s.badge.refresh()
    s.badge.stop()
    expect(s.calls.count.mock.calls).toEqual([[4], [0]])
    expect(s.calls.overlay).not.toHaveBeenCalled()
  })

  it('touches no window that is gone', () => {
    const s = system('win32')
    s.state.destroyed = true
    s.state.pages = 1
    s.badge.refresh()
    expect(s.calls.overlay).not.toHaveBeenCalled()
  })

  it('logs a dot the system refuses, with its reason', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const s = system('win32')
    s.calls.overlay.mockImplementation(() => {
      throw new Error('no taskbar')
    })
    s.state.pages = 1
    s.badge.refresh()
    expect(warn).toHaveBeenCalledWith('[dock-badge] the dot over the taskbar button could not be set:', 'no taskbar')
  })

  it('draws a red disc with a white rim on a clear ground', () => {
    const pixels = unreadDotBitmap()
    const at = (x: number, y: number) => [...pixels.subarray((y * DOT_SIZE + x) * 4, (y * DOT_SIZE + x) * 4 + 4)]
    expect(pixels).toHaveLength(DOT_SIZE * DOT_SIZE * 4)
    expect(at(0, 0)).toEqual([0, 0, 0, 0])
    expect(at(16, 16)).toEqual([35, 17, 232, 255])
    expect(at(16, 1)).toEqual([255, 255, 255, 255])
  })
})
