import { describe, expect, it } from 'vitest'
import { downloadsPopover } from './downloads-popover'

const at = (over: Partial<Parameters<typeof downloadsPopover>[0]> = {}) => downloadsPopover({ windowWidth: 1360, sidebarWidth: 280, sidebarVisible: true, docked: false, privateWindow: false, downloadChip: true, resourceGauge: true, ...over })

describe('downloadsPopover, sidebar at the right', () => {
  it('ends 16 px past the middle of the downloads button and is 400 px wide', () => {
    // Button: 8 + 4 × 32 = 136 from the sidebar's left edge (1080), middle at 1231.
    expect(at()).toEqual({ right: 1360 - (1080 + 151 + 16), width: 400 })
  })

  it('follows the button of a private window, the second of its row', () => {
    expect(at({ privateWindow: true }).right).toBe(280 - (8 + 32 + 15 + 16))
  })

  it('follows the button when a narrow footer draws its tools under 30 px', () => {
    // 200 px: the four tools before the downloads are 24 px, the chip stays at 30: 8 + 4 × 26 + 15 + 16.
    expect(at({ windowWidth: 500, sidebarWidth: 200 }).right).toBe(200 - 143)
    // 220 px: (204 - 30 of the chip - 12 of gaps) / 6 tools = 27.
    expect(at({ sidebarWidth: 220 }).right).toBe(220 - (8 + 4 * 29 + 15 + 16))
    // With the plain button, the downloads shrink with the others: 7 tools share 172 px.
    expect(at({ sidebarWidth: 200, downloadChip: false }).right).toBe(Math.round(200 - (8 + 4 * (172 / 7 + 2) + 172 / 14 + 16)))
    // Without the ring there is one tool less, and each has more room: (184 - 30 - 10) / 5 = 28.8.
    expect(at({ sidebarWidth: 200, resourceGauge: false }).right).toBe(Math.round(200 - (8 + 4 * 30.8 + 15 + 16)))
  })

  it('shrinks with the window down to 280 px, then moves right instead, and never leaves the window', () => {
    // right = 113: the room is windowWidth - 121.
    expect(at({ windowWidth: 521 })).toEqual({ right: 113, width: 400 })
    expect(at({ windowWidth: 520 })).toEqual({ right: 113, width: 399 })
    expect(at({ windowWidth: 401 })).toEqual({ right: 113, width: 280 })
    expect(at({ windowWidth: 400 })).toEqual({ right: 112, width: 280 })
    expect(at({ windowWidth: 296 })).toEqual({ right: 8, width: 280 })
    expect(at({ windowWidth: 295 })).toEqual({ right: 8, width: 279 })
    expect(at({ windowWidth: 10 })).toEqual({ right: 8, width: 0 })
  })

  it('stays inside the window in a narrow sidebar, beside a docked column and with no sidebar', () => {
    expect(at({ sidebarWidth: 140 }).right).toBe(8)
    expect(at({ docked: true, sidebarWidth: 52 }).right).toBe(60)
    expect(at({ sidebarVisible: false }).right).toBe(8)
    expect(at({ windowWidth: 0 })).toEqual({ right: 113, width: 400 })
  })
})
