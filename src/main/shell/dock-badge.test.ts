import { afterEach, describe, expect, it, vi } from 'vitest'
import { DockBadge } from './dock-badge'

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
