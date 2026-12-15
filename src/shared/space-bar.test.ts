import { describe, expect, it } from 'vitest'
import { spaceIndicator, spaceListPlacement } from './space-bar'

describe('what stands at the right of the name of the space (§ 5.5)', () => {
  it('is a dot per space up to six spaces, the counter beyond', () => {
    for (const count of [1, 2, 5, 6]) expect(spaceIndicator(count), `${count} spaces`).toBe('dots')
    for (const count of [7, 10, 40]) expect(spaceIndicator(count), `${count} spaces`).toBe('counter')
  })
})

describe('where the list of the spaces hangs', () => {
  const win = { width: 1200, height: 800 }

  it('opens above a button of the sidebar at the left, its left edge on the button’s', () => {
    expect(spaceListPlacement({ x: 8, y: 724, width: 200, height: 32 }, win, 236)).toEqual({ left: 8, bottom: 800 - 724 + 6 })
  })

  it('opens towards the page from a button of the sidebar at the right: its right edge on the button’s', () => {
    expect(spaceListPlacement({ x: 1000, y: 724, width: 190, height: 32 }, win, 236)).toEqual({ left: 1000 + 190 - 236, bottom: 800 - 724 + 6 })
  })

  it('stays inside the window, 8 px from its edges', () => {
    expect(spaceListPlacement({ x: 0, y: 790, width: 40, height: 28 }, win, 236).left).toBe(8)
    expect(spaceListPlacement({ x: 1190, y: 790, width: 40, height: 28 }, win, 236).left).toBeLessThanOrEqual(1200 - 236 - 8)
    expect(spaceListPlacement({ x: 8, y: 2, width: 40, height: 28 }, win, 236).bottom).toBeGreaterThanOrEqual(8)
  })
})
