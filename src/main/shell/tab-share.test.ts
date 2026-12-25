import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TAB_SHARE_START_MS, TAB_SHARE_TICK_MS, watchTabShare } from './tab-share'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('the watch over a shared tab', () => {
  it('leaves the mark while the tab is captured, and takes it away once when the capture stops', () => {
    let captured = true
    const ended = vi.fn()
    watchTabShare({ captured: () => captured, ended })
    vi.advanceTimersByTime(TAB_SHARE_START_MS + 5 * TAB_SHARE_TICK_MS)
    expect(ended).not.toHaveBeenCalled()
    captured = false
    vi.advanceTimersByTime(5 * TAB_SHARE_TICK_MS)
    expect(ended).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('gives the capture time to start, and takes the mark away when it never does', () => {
    const ended = vi.fn()
    watchTabShare({ captured: () => false, ended })
    vi.advanceTimersByTime(TAB_SHARE_START_MS - 1)
    expect(ended).not.toHaveBeenCalled()
    vi.advanceTimersByTime(TAB_SHARE_TICK_MS + 1)
    expect(ended).toHaveBeenCalledTimes(1)
  })
})
