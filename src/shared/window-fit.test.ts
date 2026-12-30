import { describe, expect, it } from 'vitest'
import { DOCK_WIDTH, cardLeftUnderLights, drawnSidebarWidth, stageTop, toolbarLeading, trafficLightsAt } from './frame-layout'
import { permissionLayerX } from './permissions'
import { roundedBounds } from './rounded-window'
import { BROWSER_WINDOW_MIN } from './ui-scale'
import { columnFromWidth, narrowWindowSidebar } from './window-sidebar'
import { appMenuRequest, menuBarShown, menuButtonNeeded } from './window-controls'

describe('a sidebar hidden at the left keeps the traffic lights', () => {
  it('shows them, and the toolbar of the card keeps clear of them', () => {
    expect(trafficLightsAt({ sidebarVisible: false, floating: false, sidebarRight: false }).visible).toBe(true)
    expect(cardLeftUnderLights({ sidebarRight: false, docked: false, outer: 8, hiddenAt: 8 })).toBe(8)
    expect(toolbarLeading({ sidebarRight: false, docked: false, outer: 8, hiddenAt: 8 })).toBeGreaterThan(0)
    expect(toolbarLeading({ sidebarRight: false, docked: false, outer: 8, hiddenAt: null })).toBe(0)
  })

  it('keeps a strip for them with the toolbar hidden', () => {
    const bare = { showToolbar: false, toolbarLine: false, sidebarRight: false }
    expect(stageTop({ ...bare, lightsOverPage: true })).toBeGreaterThan(stageTop(bare))
  })
})

describe('a narrow window', () => {
  it('draws the sidebar at its narrowest under 900 px', () => {
    expect(drawnSidebarWidth(320, 899, 8)).toBe(200)
    expect(drawnSidebarWidth(320, 900, 8)).toBe(320)
  })

  it('folds it into icons under 800 px, without touching the choice', () => {
    const own = { side: 'right' as const }
    expect(narrowWindowSidebar(own, 799)).toEqual({ side: 'right', docked: true })
    expect(narrowWindowSidebar(own, 800)).toBe(own)
    expect(narrowWindowSidebar(own, 0)).toBe(own)
    expect(own).toEqual({ side: 'right' })
  })
})

describe('the column of icons that comes from the width alone', () => {
  const shown = { sidebarVisible: true }
  it('is told apart from the one a person chose, and from a hidden sidebar', () => {
    expect(columnFromWidth(shown, {}, 620)).toBe(true)
    expect(columnFromWidth(shown, {}, 800)).toBe(false)
    expect(columnFromWidth(shown, { docked: true }, 620)).toBe(false)
    expect(columnFromWidth({ sidebarVisible: false }, {}, 620)).toBe(false)
  })
})

describe('the smallest window', () => {
  it('is half of a 1366 px screen or less, a third of a 1920 px one or less, and keeps a page beside the column', () => {
    expect(BROWSER_WINDOW_MIN.width).toBeLessThanOrEqual(1920 / 3)
    expect(BROWSER_WINDOW_MIN.width - DOCK_WIDTH).toBeGreaterThanOrEqual(400)
  })
})

describe('the rounded window', () => {
  it('takes the nearest size under the pane, in steps of 200 x 100, centred', () => {
    expect(roundedBounds({ x: 0, y: 0, width: 1070, height: 802 }, 1)).toEqual({ x: 35, y: 1, width: 1000, height: 800 })
  })

  it('counts the steps in the pixels of the page, whatever its zoom', () => {
    // 1070 points at 150 % are 713 pixels of the page: 600, that is 900 points.
    expect(roundedBounds({ x: 10, y: 20, width: 1070, height: 802 }, 1.5)).toEqual({ x: 95, y: 46, width: 900, height: 750 })
  })

  it('keeps a side shorter than a step', () => {
    expect(roundedBounds({ x: 0, y: 0, width: 150, height: 90 }, 1)).toEqual({ x: 0, y: 0, width: 150, height: 90 })
  })
})

describe('where a question of a page hangs', () => {
  const stage = { x: 210, width: 800 }
  it('hangs under the shield, inside the card', () => {
    expect(permissionLayerX(stage, 392, 438)).toBe(404)
    expect(permissionLayerX(stage, 392, 0)).toBe(210)
    expect(permissionLayerX(stage, 392, 5000)).toBe(618)
  })
  it('is centred when the toolbar told of no shield', () => expect(permissionLayerX(stage, 392, null)).toBe(414))
})

describe('the menus where no bar of the system exists', () => {
  const linux = { drawnMenuBar: true }
  it('hides the drawn bar unless it is asked for, and then the button stands for it', () => {
    expect([menuBarShown(linux, { showMenuBar: false }), menuButtonNeeded(linux, { showMenuBar: false })]).toEqual([false, true])
    expect([menuBarShown(linux, { showMenuBar: true }), menuButtonNeeded(linux, { showMenuBar: true })]).toEqual([true, false])
    expect([menuBarShown({ drawnMenuBar: false }, { showMenuBar: true }), menuButtonNeeded({ drawnMenuBar: false }, { showMenuBar: false })]).toEqual([false, false])
  })
  it('has a switch of its own on Windows, the system whose buttons lie over the window', () => {
    const windows = { drawnMenuBar: true, controlsOverlay: true }
    expect(menuBarShown(windows, { showMenuBar: false, windowsMenuBar: true })).toBe(true)
    expect([menuBarShown(windows, { showMenuBar: true, windowsMenuBar: false }), menuButtonNeeded(windows, { showMenuBar: true, windowsMenuBar: false })]).toEqual([false, true])
    expect(menuBarShown(linux, { showMenuBar: false, windowsMenuBar: true })).toBe(false)
  })
  it('reads the request of the button, and refuses a short form that is no boolean', () => {
    const window = { width: 800, height: 600 }
    expect(appMenuRequest({ x: 1, y: 2, short: true }, window)).toMatchObject({ short: true })
    expect(appMenuRequest({ x: 1, y: 2, short: 'yes' }, window)).toBeNull()
  })
})
