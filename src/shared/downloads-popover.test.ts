import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { downloadsPopover } from './downloads-popover'

const at = (over: Partial<Parameters<typeof downloadsPopover>[0]> = {}) => downloadsPopover({ windowWidth: 1360, sidebarWidth: 280, sidebarVisible: true, docked: false, privateWindow: false, ...over })

describe('downloadsPopover, sidebar at the right', () => {
  it('ends 16 px past the middle of the downloads button and is 400 px wide', () => {
    // Button: 8 + 32 = 40 from the sidebar's left edge (1080), middle at 1135.
    expect(at()).toEqual({ right: 1360 - (1080 + 55 + 16), width: 400 })
  })

  it('follows the button of a private window, the first of its row', () => {
    expect(at({ privateWindow: true }).right).toBe(280 - (8 + 15 + 16))
  })

  it('counts the buttons the footer draws before the downloads', () => {
    const footer = readFileSync(join(__dirname, '../renderer/Sidebar.tsx'), 'utf8').split('className="footer-tools"')[1]!.split('<FooterDownloads')[0]!
    expect(footer.match(/className="footer-side/g)).toHaveLength(1)
    expect(footer).toMatch(/\{!snapshot\.private && \(\s*<button className="footer-side footer-library"/)
  })

  it('shrinks with the window down to 280 px, then moves right instead, and never leaves the window', () => {
    // right = 209: the room is windowWidth - 217.
    expect(at({ windowWidth: 617 })).toEqual({ right: 209, width: 400 })
    expect(at({ windowWidth: 616 })).toEqual({ right: 209, width: 399 })
    expect(at({ windowWidth: 497 })).toEqual({ right: 209, width: 280 })
    expect(at({ windowWidth: 496 })).toEqual({ right: 208, width: 280 })
    expect(at({ windowWidth: 296 })).toEqual({ right: 8, width: 280 })
    expect(at({ windowWidth: 295 })).toEqual({ right: 8, width: 279 })
    expect(at({ windowWidth: 10 })).toEqual({ right: 8, width: 0 })
  })

  it('stays inside the window in a narrow sidebar, beside a docked column and with no sidebar', () => {
    expect(at({ sidebarWidth: 70 }).right).toBe(8)
    expect(at({ docked: true, sidebarWidth: 52 }).right).toBe(60)
    expect(at({ sidebarVisible: false }).right).toBe(8)
    expect(at({ windowWidth: 0 })).toEqual({ right: 209, width: 400 })
  })
})
