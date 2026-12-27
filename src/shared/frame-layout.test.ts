import { MENU_BAR_HEIGHT } from './ipc-layout'
import { describe, expect, it } from 'vitest'
import { FLOATING_INSET, PAGE_MARGIN, SIDE_PANEL_HEADER_HEIGHT, TOOLBAR_BAR_HEIGHT, TOOLBAR_HEIGHT, TRAFFIC_LIGHTS, PANE_BAR_HEIGHT } from './ipc'
import { DOCK_WIDTH, FLOAT_SHADOW, LIGHTS_CLEARANCE, cardLeftUnderLights, cardRightGap, floatingBox, frameLayout, lightsRoom, pageInsets, paneRightInset, popoverRightInset, shownSidebarWidth, sidebarLeft, stageTop, toolbarLeading, trafficLightsAt , shownPanelWidth, PANEL_DRAWN_MIN, PANEL_PAGE_MIN, drawnSidebarWidth, floatingSidebarWidth } from './frame-layout'

/** The formulas the shell used before the layout was shared (browser.ts, `stageRect` and `layout`): the left layout must keep giving exactly these. */
function arcStage(width: number, height: number, sidebarInset: number, panelWidth: number | null, top: number) {
  const right = panelWidth === null ? 0 : panelWidth + PAGE_MARGIN
  return { x: sidebarInset, y: top, width: Math.max(0, width - sidebarInset - right - PAGE_MARGIN), height: Math.max(0, height - top - PAGE_MARGIN) }
}
function arcPanel(width: number, height: number, panelWidth: number) {
  return { x: width - PAGE_MARGIN - panelWidth, y: PAGE_MARGIN + SIDE_PANEL_HEADER_HEIGHT, width: panelWidth, height: Math.max(0, height - PAGE_MARGIN * 2 - SIDE_PANEL_HEADER_HEIGHT) }
}

describe('frameLayout, sidebar at the left (the default)', () => {
  const sizes: Array<[number, number]> = [[1680, 888], [900, 600], [300, 200]]
  const insets = [323, 200, 420, PAGE_MARGIN, 150]
  const panels: Array<number | null> = [null, 280, 400, 720]
  const tops = [PAGE_MARGIN, PAGE_MARGIN + TOOLBAR_BAR_HEIGHT, PAGE_MARGIN + TOOLBAR_HEIGHT]

  it('gives exactly the numbers of the layout before it was shared', () => {
    for (const [width, height] of sizes) {
      for (const sideInset of insets) {
        for (const panelWidth of panels) {
          for (const top of tops) {
            const frame = frameLayout({ width, height, sideInset, sidebarRight: false, panelWidth, top })
            expect(frame.stage, `${width}x${height} inset ${sideInset} panel ${panelWidth} top ${top}`).toEqual(arcStage(width, height, sideInset, panelWidth, top))
            if (panelWidth === null) {
              expect(frame.panel).toBeNull()
              expect(frame.panelHeader).toBeNull()
            } else {
              expect(frame.panel).toEqual(arcPanel(width, height, panelWidth))
              expect(frame.panelHeader).toEqual({ x: width - PAGE_MARGIN - panelWidth, y: PAGE_MARGIN, width: panelWidth, height: SIDE_PANEL_HEADER_HEIGHT })
            }
          }
        }
      }
    }
  })

  it('puts the card at the sidebar and leaves a margin on the other three sides (the card of a 1680 x 888 window)', () => {
    const { stage } = frameLayout({ width: 1680, height: 888, sideInset: 323, sidebarRight: false, panelWidth: null, top: 42 })
    expect(stage).toEqual({ x: 323, y: 42, width: 1680 - 323 - 10, height: 888 - 42 - 10 })
  })
})

describe('frameLayout, sidebar at the right (mirrored)', () => {
  it('is the mirror image of the left layout: what was measured from the left is measured from the right', () => {
    for (const [width, sideInset, panelWidth] of [[1680, 323, null], [1680, 323, 400], [900, 200, 280], [900, 10, 400]] as Array<[number, number, number | null]>) {
      const left = frameLayout({ width, height: 800, sideInset, sidebarRight: false, panelWidth, top: 42 })
      const right = frameLayout({ width, height: 800, sideInset, sidebarRight: true, panelWidth, top: 42 })
      // The card's left edge in the mirror is the right margin of the original, and the other way round.
      expect(right.stage.x, `${width}/${sideInset}/${panelWidth}`).toBe(width - (left.stage.x + left.stage.width))
      expect(right.stage.x + right.stage.width).toBe(width - left.stage.x)
      expect(right.stage.width).toBe(left.stage.width)
      expect(right.stage.y).toBe(left.stage.y)
      expect(right.stage.height).toBe(left.stage.height)
      if (left.panel && right.panel) {
        expect(right.panel.x).toBe(width - (left.panel.x + left.panel.width))
        expect(right.panel.width).toBe(left.panel.width)
        expect(right.panel.y).toBe(left.panel.y)
        expect(right.panelHeader!.x).toBe(right.panel.x)
      }
    }
  })

  it('docks the panel at the left, a margin from the window and from the card', () => {
    const { stage, panel } = frameLayout({ width: 1680, height: 888, sideInset: 323, sidebarRight: true, panelWidth: 400, top: 42 })
    expect(panel).toEqual({ x: PAGE_MARGIN, y: PAGE_MARGIN + SIDE_PANEL_HEADER_HEIGHT, width: 400, height: 888 - PAGE_MARGIN * 2 - SIDE_PANEL_HEADER_HEIGHT })
    expect(stage.x).toBe(PAGE_MARGIN + 400 + PAGE_MARGIN)
    // The card ends where the sidebar starts.
    expect(stage.x + stage.width).toBe(1680 - 323)
  })

  it('never gives a negative size, however small the window', () => {
    const frame = frameLayout({ width: 200, height: 100, sideInset: 420, sidebarRight: true, panelWidth: 720, top: 52 })
    expect(frame.stage.width).toBe(0)
    expect(frame.stage.height).toBeGreaterThanOrEqual(0)
    expect(frame.panel!.height).toBeGreaterThanOrEqual(0)
  })
})

describe('stageTop', () => {
  it('keeps a row as high as the bars of the panes in a split view, wherever it keeps a row', () => {
    expect(stageTop({ showToolbar: true, toolbarLine: false, sidebarRight: false, split: true })).toBe(PAGE_MARGIN + PANE_BAR_HEIGHT)
    expect(stageTop({ showToolbar: false, toolbarLine: false, sidebarRight: true, split: true })).toBe(PAGE_MARGIN + PANE_BAR_HEIGHT)
    expect(stageTop({ showToolbar: false, toolbarLine: false, sidebarRight: false, split: true })).toBe(PAGE_MARGIN)
    // The row is the one of a window with a toolbar: the traffic lights sit the same in both.
    expect(PANE_BAR_HEIGHT).toBe(TOOLBAR_BAR_HEIGHT)
  })

  it('is the margin plus the toolbar row, one more under a light bar', () => {
    expect(stageTop({ showToolbar: true, toolbarLine: false, sidebarRight: false })).toBe(PAGE_MARGIN + TOOLBAR_BAR_HEIGHT)
    expect(stageTop({ showToolbar: true, toolbarLine: true, sidebarRight: false })).toBe(PAGE_MARGIN + TOOLBAR_HEIGHT)
    expect(stageTop({ showToolbar: false, toolbarLine: false, sidebarRight: false })).toBe(PAGE_MARGIN)
  })

  it('keeps a strip for the traffic lights in a mirrored window whose toolbar is hidden', () => {
    expect(stageTop({ showToolbar: false, toolbarLine: false, sidebarRight: true })).toBe(PAGE_MARGIN + TOOLBAR_BAR_HEIGHT)
    expect(stageTop({ showToolbar: true, toolbarLine: false, sidebarRight: true })).toBe(PAGE_MARGIN + TOOLBAR_BAR_HEIGHT)
  })
})

describe('floatingBox', () => {
  it('is at the left edge with the sidebar at the left, at the right edge when mirrored', () => {
    const width = 323 + FLOATING_INSET + FLOAT_SHADOW
    expect(floatingBox({ width: 1000, height: 700, sidebarWidth: 323, sidebarRight: false })).toEqual({ x: 0, y: 0, width, height: 700 })
    expect(floatingBox({ width: 1000, height: 700, sidebarWidth: 323, sidebarRight: true })).toEqual({ x: 1000 - width, y: 0, width, height: 700 })
  })
})

describe('trafficLightsAt', () => {
  it('stays whatever the sidebar at the left does: at rest with it or without it, inset with the floating copy', () => {
    expect(trafficLightsAt({ sidebarVisible: true, floating: false, sidebarRight: false })).toEqual({ visible: true, position: { ...TRAFFIC_LIGHTS } })
    expect(trafficLightsAt({ sidebarVisible: false, floating: false, sidebarRight: false })).toEqual({ visible: true, position: { ...TRAFFIC_LIGHTS } })
    expect(trafficLightsAt({ sidebarVisible: false, floating: true, sidebarRight: false })).toEqual({ visible: true, position: { x: TRAFFIC_LIGHTS.x + FLOATING_INSET, y: TRAFFIC_LIGHTS.y + FLOATING_INSET } })
  })

  it('belong to the window when the sidebar is at the right: always shown, never moved', () => {
    for (const [sidebarVisible, floating] of [[true, false], [false, false], [false, true]] as const) {
      expect(trafficLightsAt({ sidebarVisible, floating, sidebarRight: true })).toEqual({ visible: true, position: { ...TRAFFIC_LIGHTS } })
    }
  })
})

describe('lightsRoom', () => {
  it('is nothing with the sidebar at the left', () => {
    expect(lightsRoom({ sidebarRight: false, x: 0 })).toBe(0)
    expect(lightsRoom({ sidebarRight: false, x: 10 })).toBe(0)
  })

  it('is what is left of the traffic lights\' room when the bar starts near the window edge, and nothing further in', () => {
    expect(lightsRoom({ sidebarRight: true, x: PAGE_MARGIN })).toBe(LIGHTS_CLEARANCE - PAGE_MARGIN)
    expect(lightsRoom({ sidebarRight: true, x: 60 })).toBe(LIGHTS_CLEARANCE - 60)
    expect(lightsRoom({ sidebarRight: true, x: LIGHTS_CLEARANCE })).toBe(0)
    expect(lightsRoom({ sidebarRight: true, x: 420 })).toBe(0)
  })
})

describe('popoverRightInset', () => {
  it('is 13 px, whatever the sidebar does, while it is at the left or hidden', () => {
    expect(popoverRightInset({ sidebarRight: false, sidebarVisible: true, sidebarWidth: 323 })).toBe(13)
    expect(popoverRightInset({ sidebarRight: true, sidebarVisible: false, sidebarWidth: 323 })).toBe(13)
  })

  it('stops 3 px inside the sidebar\'s edge when it is at the right', () => {
    expect(popoverRightInset({ sidebarRight: true, sidebarVisible: true, sidebarWidth: 323 })).toBe(326)
  })
})

// Seen once: the panel of the site, opened from the left pane of a split view, appeared over the right pane (it hung from the window's right edge).
// The way the anchor reaches the popover: renderer/site-anchor.test.ts.
describe('paneRightInset, the panel of the site opened from a pane of a split view', () => {
  it('hangs from the right edge of that pane, 13 px inside', () => {
    expect(paneRightInset({ x: 240, width: 600 }, 1440)).toBe(1440 - 840 + 13)
    expect(paneRightInset({ x: 840, width: 600 }, 1440)).toBe(13)
  })

  it('keeps the usual place for a pane that cannot be believed', () => {
    for (const bad of [undefined, { x: NaN, width: 600 }, { x: 0, width: Infinity }, { x: 0, width: 0 }, { x: 900, width: 0 }, { x: 900, width: -5 }, { x: 900, width: 900 }, { x: -50, width: 3000 }]) expect(paneRightInset(bad, 1440)).toBeNull()
    expect(paneRightInset({ x: 0, width: 600 }, NaN)).toBeNull()
  })
})

describe('sidebarLeft', () => {
  it('is 0 at the left and measured from the right edge when mirrored (the floating copy is inset)', () => {
    expect(sidebarLeft({ width: 1000, sidebarWidth: 323, sidebarRight: false, floating: false })).toBe(0)
    expect(sidebarLeft({ width: 1000, sidebarWidth: 323, sidebarRight: true, floating: false })).toBe(677)
    expect(sidebarLeft({ width: 1000, sidebarWidth: 323, sidebarRight: true, floating: true })).toBe(672)
  })
})

describe('a sidebar docked to a column of icons (« barre collée »)', () => {
  it('keeps the traffic lights at the window’s top left corner, shown, on either side of the column (a column is a shown sidebar)', () => {
    expect(trafficLightsAt({ sidebarVisible: true, floating: false, sidebarRight: false })).toEqual({ visible: true, position: { ...TRAFFIC_LIGHTS } })
    expect(trafficLightsAt({ sidebarVisible: true, floating: false, sidebarRight: true })).toEqual({ visible: true, position: { ...TRAFFIC_LIGHTS } })
    // Hidden, the column is not on screen: the lights stay, over the toolbar of the page.
    expect(trafficLightsAt({ sidebarVisible: false, floating: false, sidebarRight: false }).visible).toBe(true)
  })

  it('keeps a bare strip above the page for the lights when the toolbar is hidden, as a mirrored window does', () => {
    expect(stageTop({ showToolbar: false, toolbarLine: false, sidebarRight: false, docked: true })).toBe(PAGE_MARGIN + TOOLBAR_BAR_HEIGHT)
    expect(stageTop({ showToolbar: false, toolbarLine: false, sidebarRight: false, docked: false })).toBe(PAGE_MARGIN)
    expect(stageTop({ showToolbar: true, toolbarLine: false, sidebarRight: false, docked: true })).toBe(PAGE_MARGIN + TOOLBAR_BAR_HEIGHT)
  })

  it('starts the page card at the column’s edge: the card takes the rest of the window', () => {
    const frame = frameLayout({ width: 1200, height: 800, sideInset: DOCK_WIDTH, sidebarRight: false, panelWidth: null, top: 42 })
    expect(frame.stage).toEqual({ x: DOCK_WIDTH, y: 42, width: 1200 - DOCK_WIDTH - PAGE_MARGIN, height: 800 - 42 - PAGE_MARGIN })
    const mirrored = frameLayout({ width: 1200, height: 800, sideInset: DOCK_WIDTH, sidebarRight: true, panelWidth: null, top: 42 })
    expect(mirrored.stage).toEqual({ x: PAGE_MARGIN, y: 42, width: 1200 - DOCK_WIDTH - PAGE_MARGIN, height: 800 - 42 - PAGE_MARGIN })
  })

  it('makes the toolbar leave room for the lights where the card starts under them, whichever side the column is on', () => {
    // The column at the left: the card starts at 56, the lights reach 76.
    expect(cardLeftUnderLights({ sidebarRight: false, docked: true, outer: PAGE_MARGIN })).toBe(DOCK_WIDTH)
    expect(toolbarLeading({ sidebarRight: false, docked: true, outer: PAGE_MARGIN })).toBe(LIGHTS_CLEARANCE - DOCK_WIDTH)
    // At the right (docked or not): the card starts at the window border, or after the panel docked at the left.
    expect(toolbarLeading({ sidebarRight: true, docked: true, outer: PAGE_MARGIN })).toBe(LIGHTS_CLEARANCE - PAGE_MARGIN)
    expect(toolbarLeading({ sidebarRight: true, docked: false, outer: PAGE_MARGIN })).toBe(LIGHTS_CLEARANCE - PAGE_MARGIN)
    expect(toolbarLeading({ sidebarRight: true, docked: false, outer: 400 })).toBe(0)
    // The full sidebar at the left holds the lights: nothing to leave.
    expect(cardLeftUnderLights({ sidebarRight: false, docked: false, outer: PAGE_MARGIN })).toBeNull()
    expect(toolbarLeading({ sidebarRight: false, docked: false, outer: PAGE_MARGIN })).toBe(0)
  })

  it('measures the side of the window the sidebar takes: the column, else the sidebar', () => {
    expect(shownSidebarWidth({ docked: true, sidebarWidth: 323 })).toBe(DOCK_WIDTH)
    expect(shownSidebarWidth({ docked: false, sidebarWidth: 323 })).toBe(323)
    expect(popoverRightInset({ sidebarRight: true, sidebarVisible: true, sidebarWidth: shownSidebarWidth({ docked: true, sidebarWidth: 323 }) })).toBe(DOCK_WIDTH + 3)
  })
})

describe('the buttons of the system over the right end of the window (Windows)', () => {
  it('keep a bare strip above the page card when the toolbar is hidden, on either side of the sidebar and docked or not', () => {
    for (const sidebarRight of [false, true]) {
      for (const docked of [false, true]) {
        expect(stageTop({ showToolbar: false, toolbarLine: false, sidebarRight, docked, controls: true }), `${sidebarRight} ${docked}`).toBe(PAGE_MARGIN + TOOLBAR_BAR_HEIGHT)
      }
    }
    // Without them (every other window) nothing changes: the card starts at the margin with the sidebar at the left.
    expect(stageTop({ showToolbar: false, toolbarLine: false, sidebarRight: false, controls: false })).toBe(PAGE_MARGIN)
    expect(stageTop({ showToolbar: false, toolbarLine: false, sidebarRight: false })).toBe(PAGE_MARGIN)
  })

  it('leave the toolbar row as it is when it is shown, with the line of a light bar too', () => {
    expect(stageTop({ showToolbar: true, toolbarLine: false, sidebarRight: false, controls: true })).toBe(PAGE_MARGIN + TOOLBAR_BAR_HEIGHT)
    expect(stageTop({ showToolbar: true, toolbarLine: true, sidebarRight: true, controls: true })).toBe(PAGE_MARGIN + TOOLBAR_HEIGHT)
  })

  it('measure how far the card ends from the window edge: the border, the docked panel, or the sidebar at the right', () => {
    const base = { sidebarWidth: 323, margin: PAGE_MARGIN }
    // The sidebar at the left: what the card gives up at its right, the border or the panel docked there with its margins.
    expect(cardRightGap({ ...base, sidebarRight: false, sidebarVisible: true, docked: false, outer: PAGE_MARGIN })).toBe(PAGE_MARGIN)
    expect(cardRightGap({ ...base, sidebarRight: false, sidebarVisible: true, docked: false, outer: 280 + PAGE_MARGIN * 2 })).toBe(280 + PAGE_MARGIN * 2)
    // The sidebar at the right and shown: the card ends at its edge, the column's when docked.
    expect(cardRightGap({ ...base, sidebarRight: true, sidebarVisible: true, docked: false, outer: PAGE_MARGIN })).toBe(323)
    expect(cardRightGap({ ...base, sidebarRight: true, sidebarVisible: true, docked: true, outer: PAGE_MARGIN })).toBe(DOCK_WIDTH)
    // Hidden, it is the border again.
    expect(cardRightGap({ ...base, sidebarRight: true, sidebarVisible: false, docked: false, outer: PAGE_MARGIN })).toBe(PAGE_MARGIN)
  })
})

describe('the room for the traffic lights on a system that has none', () => {
  it('is nothing: no strip of the toolbar starts under lights that are not there, whichever side the sidebar is on', () => {
    for (const docked of [false, true]) {
      expect(cardLeftUnderLights({ sidebarRight: true, docked, outer: PAGE_MARGIN, lights: false })).toBeNull()
      expect(toolbarLeading({ sidebarRight: true, docked, outer: PAGE_MARGIN, lights: false })).toBe(0)
      expect(toolbarLeading({ sidebarRight: false, docked, outer: PAGE_MARGIN, lights: false })).toBe(0)
    }
    expect(lightsRoom({ sidebarRight: true, x: 8, lights: false })).toBe(0)
  })

  it('is the same as ever on macOS, said or not', () => {
    expect(lightsRoom({ sidebarRight: true, x: 8 })).toBe(LIGHTS_CLEARANCE - 8)
    expect(lightsRoom({ sidebarRight: true, x: 8, lights: true })).toBe(LIGHTS_CLEARANCE - 8)
    expect(toolbarLeading({ sidebarRight: true, docked: false, outer: PAGE_MARGIN, lights: true })).toBe(LIGHTS_CLEARANCE - PAGE_MARGIN)
  })
})

describe('pageInsets', () => {
  it('measures what the card leaves at each side, for a sidebar open at the left, closed, and at the right', () => {
    const open = frameLayout({ width: 1200, height: 800, sideInset: 260, sidebarRight: false, panelWidth: null, top: 50 })
    expect(pageInsets({ width: 1200 }, open.stage)).toEqual({ left: 260, right: PAGE_MARGIN, top: 50 })
    const closed = frameLayout({ width: 1200, height: 800, sideInset: PAGE_MARGIN, sidebarRight: false, panelWidth: null, top: 50 })
    expect(pageInsets({ width: 1200 }, closed.stage)).toEqual({ left: PAGE_MARGIN, right: PAGE_MARGIN, top: 50 })
    const right = frameLayout({ width: 1200, height: 800, sideInset: 260, sidebarRight: true, panelWidth: null, top: 50 })
    expect(pageInsets({ width: 1200 }, right.stage)).toEqual({ left: PAGE_MARGIN, right: 260, top: 50 })
  })
  it('centres on the window when the page area is narrower than 560 px, and still on the page at 560 (SPEC § 19.6)', () => {
    expect(pageInsets({ width: 800 }, { x: 260, y: 50, width: 559 })).toEqual({ left: 0, right: 0, top: 50 })
    expect(pageInsets({ width: 840 }, { x: 260, y: 50, width: 560 })).toEqual({ left: 260, right: 20, top: 50 })
  })
  it('never goes negative', () => {
    expect(pageInsets({ width: 100 }, { x: -5, y: -3, width: 200 })).toEqual({ left: 0, right: 0, top: 0 })
  })
})

describe('the row of the menu bar drawn in the window (Linux)', () => {
  it('lowers the page card by its height, with the toolbar and without it', () => {
    for (const showToolbar of [true, false]) {
      const base = { showToolbar, toolbarLine: false, sidebarRight: false }
      expect(stageTop({ ...base, menuBar: true }) - stageTop(base), String(showToolbar)).toBe(MENU_BAR_HEIGHT)
    }
  })
})

describe('the width a docked panel is drawn at', () => {
  it('is the chosen one where the window holds it', () => {
    expect(shownPanelWidth({ wanted: 720, windowWidth: 1440, sideWidth: 280, margin: 10 })).toBe(720)
  })

  it('is narrowed in a small window, never under the floor, so that it does not run over the sidebar', () => {
    expect(shownPanelWidth({ wanted: 360, windowWidth: 720, sideWidth: 280, margin: 10 })).toBe(300)
    expect(shownPanelWidth({ wanted: 720, windowWidth: 600, sideWidth: 420, margin: 10 })).toBe(PANEL_DRAWN_MIN)
    expect(shownPanelWidth({ wanted: 360, windowWidth: 0, sideWidth: 280, margin: 10 })).toBe(360)
  })
})

describe('the width the sidebar is drawn at', () => {
  it('is the chosen one where the window holds it, or where the width of the window is not known', () => {
    expect(drawnSidebarWidth(420, 900, PAGE_MARGIN)).toBe(420)
    expect(drawnSidebarWidth(420, 1440, PAGE_MARGIN)).toBe(420)
    expect(drawnSidebarWidth(420, 0, PAGE_MARGIN)).toBe(420)
    expect(drawnSidebarWidth(200, 600, PAGE_MARGIN)).toBe(200)
  })

  it('is narrowed in a small window, never under the narrowest width', () => {
    expect(drawnSidebarWidth(420, 899, PAGE_MARGIN)).toBe(200)
    expect(drawnSidebarWidth(340, 640, PAGE_MARGIN)).toBe(200)
    expect(drawnSidebarWidth(420, 420, PAGE_MARGIN)).toBe(200)
  })

  it('counts the window border that is set, on both sides of the panel', () => {
    expect(drawnSidebarWidth(420, 600, 20)).toBe(200)
    expect(drawnSidebarWidth(420, 600, 0)).toBe(200)
  })

  it('leaves the page its strip beside a docked panel in the smallest window, whatever the chosen width', () => {
    for (const chosen of [200, 280, 300, 340, 380, 420]) {
      const side = drawnSidebarWidth(chosen, 600, PAGE_MARGIN)
      const panel = shownPanelWidth({ wanted: 720, windowWidth: 600, sideWidth: side, margin: PAGE_MARGIN })
      expect(600 - side - panel - PAGE_MARGIN * 2, String(chosen)).toBeGreaterThanOrEqual(PANEL_PAGE_MIN)
      expect(panel).toBeGreaterThanOrEqual(PANEL_DRAWN_MIN)
    }
  })

  it('fits the floating copy, whose view is as wide as the sidebar, its inset and its shadow', () => {
    expect(floatingSidebarWidth(420, 300 + FLOATING_INSET + FLOAT_SHADOW)).toBe(300)
    expect(floatingSidebarWidth(280, 280 + FLOATING_INSET + FLOAT_SHADOW)).toBe(280)
    expect(floatingSidebarWidth(420, 0)).toBe(420)
  })
})

describe('a docked panel with a taller header', () => {
  it('starts its page under the header it is given', () => {
    const { panel, panelHeader } = frameLayout({ width: 1680, height: 888, sideInset: 323, sidebarRight: false, panelWidth: 380, top: 42, panelHeaderHeight: 68 })
    expect(panelHeader?.height).toBe(68)
    expect(panel?.y).toBe(PAGE_MARGIN + 68)
    expect(panel?.height).toBe(888 - PAGE_MARGIN * 2 - 68)
  })
})
