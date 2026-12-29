// Where things sit in a window, as pure geometry: the shell places the native views with it and the interface lays out its CSS from the
// same numbers, so that the two cannot drift apart. The sidebar is at the left (the default side) unless `sidebarRight` mirrors the window:
// then the sidebar, the panel docked beside the page, the floating sidebar and the popovers all swap sides. `sidebarRight` is the side of the
// window being laid out: its own choice, else the setting (window-sidebar.ts, `sidebarPlacement`). A docked sidebar is a column `DOCK_WIDTH` wide.

import { SHIELD_INSET } from './permissions'
import { PANEL_PLACEMENT } from './panel-scale'
import { FLOATING_INSET, MENU_BAR_HEIGHT, PAGE_MARGIN, PANE_BAR_HEIGHT, SIDE_PANEL_HEADER_HEIGHT, TOOLBAR_BAR_HEIGHT, TOOLBAR_HEIGHT, TRAFFIC_LIGHTS } from './ipc'
import { SIDEBAR_WIDTH_MIN } from './model-defaults'

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** The transparent margin on the outer side of the floating sidebar, for its shadow. */
export const FLOAT_SHADOW = 12

/**
 * The part of the window's left edge the native traffic lights take, measured from the edge (three 14 px lights 20 px apart from x = 16, plus a
 * gap). macOS keeps them on the left whatever the layout, so a mirrored window leaves this room at the start of whatever sits under them.
 */
export const LIGHTS_CLEARANCE = 76

/** The docked sidebar (« barre collée », window-sidebar.ts; the bar in icons only, SPEC § 5.7): a column of site icons this wide (52 px) takes the place of the sidebar, at its side. */
export const DOCK_WIDTH = 52

/**
 * Distance from the top of the window to the page card. The toolbar takes a row above it (one more under a light bar, for its line). In a
 * mirrored window the traffic lights sit above the page, not in the sidebar, and so they do beside a docked column (narrower than they are):
 * a bare strip keeps them off the page when the toolbar is hidden. With `controls` (the buttons of the system over the right end of the window,
 * Windows) the strip is there whatever the side of the sidebar: the buttons are always over the card's top right. In a split view (`split`) the row
 * holds the bars of the panes and is exactly as high as them, so that they touch the window's border as they touch their pages.
 */
export function stageTop(o: { showToolbar: boolean; toolbarLine: boolean; sidebarRight: boolean; docked?: boolean; margin?: number; controls?: boolean; split?: boolean; menuBar?: boolean; /** The traffic lights are over the page: the sidebar is at the left and hidden. */ lightsOverPage?: boolean }): number {
  // The menu bar of the window (Linux) takes its row above everything else.
  const margin = (o.margin ?? PAGE_MARGIN) + (o.menuBar === true ? MENU_BAR_HEIGHT : 0)
  const row = o.split === true ? PANE_BAR_HEIGHT : TOOLBAR_BAR_HEIGHT
  if (o.showToolbar) return margin + (o.toolbarLine ? TOOLBAR_HEIGHT : row)
  return margin + (o.controls === true || o.sidebarRight || o.docked === true || o.lightsOverPage === true ? row : 0)
}

export interface FrameInput {
  /** The window's content size. */
  width: number
  height: number
  /**
   * How much of the window the sidebar side of the card gives up: the sidebar's width, PAGE_MARGIN while it is hidden, or a value in
   * between while it slides in or out.
   */
  sideInset: number
  /** The sidebar is at the right. */
  sidebarRight: boolean
  /** Width of the panel docked at the side opposite to the sidebar; null when there is none. */
  panelWidth: number | null
  /** Distance from the top of the window to the page card (`stageTop`). */
  top: number
  /** The margin around the card (Settings › window border); `PAGE_MARGIN`, the default, when absent. */
  margin?: number
  /** Height of the strip above the docked panel; `SIDE_PANEL_HEADER_HEIGHT` when absent. */
  panelHeaderHeight?: number
}

export interface Frame {
  /** The page card. */
  stage: Box
  /** The native page of the docked panel, under its header strip; null without a panel. */
  panel: Box | null
  /** The strip above the panel (its name and its close button), drawn by the interface. */
  panelHeader: Box | null
}

/**
 * The page card and the docked panel. At the left (the default layout) the card starts at the sidebar's edge and the panel sits at the right,
 * a margin away from the card and from the window; mirrored, the sidebar is at the right and the panel at the left.
 */
export function frameLayout(input: FrameInput): Frame {
  const { width, height, sideInset, sidebarRight, panelWidth, top } = input
  const margin = input.margin ?? PAGE_MARGIN
  const headerHeight = input.panelHeaderHeight ?? SIDE_PANEL_HEADER_HEIGHT
  // What the card gives up on the side away from the sidebar: the margin, or the panel with a margin on each side of it.
  const outer = panelWidth === null ? margin : panelWidth + margin * 2
  const x = sidebarRight ? outer : sideInset
  const right = sidebarRight ? sideInset : outer
  const stage: Box = { x, y: top, width: Math.max(0, width - x - right), height: Math.max(0, height - top - margin) }
  if (panelWidth === null) return { stage, panel: null, panelHeader: null }
  const panelX = sidebarRight ? margin : width - margin - panelWidth
  const header: Box = { x: panelX, y: margin, width: panelWidth, height: headerHeight }
  const panel: Box = { x: panelX, y: margin + headerHeight, width: panelWidth, height: Math.max(0, height - margin * 2 - headerHeight) }
  return { stage, panel, panelHeader: header }
}

/** Under this width of the page area, sheets, dialogs and the command bar are centred on the window instead (SPEC § 19.6). */
export const PAGE_AREA_MIN_WIDTH = 560

/**
 * What the page card leaves of the window at each side (CSS pixels), so that a card centred in the page area (the command bar) is centred on the page and
 * not on the window: the sidebar's column (or the docked panel) at one side, the margin at the other. Never negative, whole pixels.
 */
export function pageInsets(window: { width: number }, stage: { x: number; y: number; width: number }): { left: number; right: number; top: number } {
  // Where the page area starts: a sheet hangs under the toolbar, whatever the width of the page.
  const top = Math.max(0, Math.round(stage.y))
  // A page area narrower than a sheet gives it no room to be centred in: the window is the reference then (SPEC § 19.6).
  if (stage.width < PAGE_AREA_MIN_WIDTH) return { left: 0, right: 0, top }
  const left = Math.max(0, Math.round(stage.x))
  return { left, right: Math.max(0, Math.round(window.width - stage.x - stage.width)), top }
}

/**
 * The centred panels that are NOT centred on the page area: the full-window grid of tabs, the small form still on the old `tk-panel` frame, and the HTTP login, which is a popover hung from the toolbar. Each has its reason; moving one onto the shared
 * Sheet takes it off this table (`sheets-page-centre.test.ts` fails while it stays).
 */
export const NOT_PAGE_CENTRED_PANELS: Readonly<Record<string, string>> = {
  tabgrid: 'full panel on the old frame',
  shortcut: 'small form on the old frame'
}

/**
 * The panels drawn with the shared Sheet or Dialog over the window: they are centred on the page area (`pageInsets`), not on the window. It is every centred panel
 * (`PANEL_PLACEMENT`) but the ones of `NOT_PAGE_CENTRED_PANELS`, so that a panel added to the table is covered unless it is named there. The editors that can hang from
 * an anchor (`tab`, `favorite`, `workview`, `windowname`, `autoreload`) are in: with no anchor they are the shared Sheet, and with one the insets touch nothing
 * (`page` only moves the scrim, the sheet and the dialog, not the Popover). The panels that hang from a button are not centred, so not in.
 */
export const PAGE_CENTRED_PANELS: ReadonlySet<string> = new Set(
  (Object.keys(PANEL_PLACEMENT) as Array<keyof typeof PANEL_PLACEMENT>).filter((panel) => PANEL_PLACEMENT[panel] === 'centred' && !(panel in NOT_PAGE_CENTRED_PANELS))
)

/** The floating sidebar's view: the panel (inset FLOATING_INSET from the edges) and the transparent margin its shadow needs, at the sidebar's side. */
export function floatingBox(o: { width: number; height: number; sidebarWidth: number; sidebarRight: boolean }): Box {
  const width = o.sidebarWidth + FLOATING_INSET + FLOAT_SHADOW
  return { x: o.sidebarRight ? o.width - width : 0, y: 0, width, height: o.height }
}

/**
 * Where the traffic lights sit. They always show: a hidden sidebar leaves them at the window's top left corner, over the toolbar of the page card (which keeps
 * clear of them), so that the window can always be closed. With the floating copy of the sidebar they are inset with it.
 */
export function trafficLightsAt(o: { sidebarVisible: boolean; floating: boolean; sidebarRight: boolean }): { visible: boolean; position: { x: number; y: number } } {
  const inset = !o.sidebarRight && o.floating ? FLOATING_INSET : 0
  return { visible: true, position: { x: TRAFFIC_LIGHTS.x + inset, y: TRAFFIC_LIGHTS.y + inset } }
}

/**
 * How much a bar that starts at `x` (window coordinates) must leave empty on its left for the traffic lights; always 0 with the sidebar at the left, and
 * on a system that has no traffic lights (`lights: false`: Windows and Linux put their buttons at the right, or leave them to the system's own title bar).
 */
export function lightsRoom(o: { sidebarRight: boolean; x: number; lights?: boolean }): number {
  return o.sidebarRight && o.lights !== false ? Math.max(0, LIGHTS_CLEARANCE - o.x) : 0
}

/**
 * Where the page card starts, in window coordinates, when the traffic lights are over its toolbar: the sidebar at the right (the card starts after
 * `outer`, what it gives up on the side away from the sidebar: the margin, or the docked panel and its margins), or a column docked at the left (the
 * card starts at its edge), or the sidebar hidden at the left (`hiddenAt`: the card then starts a margin from the window's edge). Null when the lights are
 * not over the card: the full sidebar at the left holds them.
 */
export function cardLeftUnderLights(o: { sidebarRight: boolean; docked: boolean; outer: number; lights?: boolean; hiddenAt?: number | null }): number | null {
  if (o.lights === false) return null
  if (o.sidebarRight) return o.outer
  if (o.docked) return DOCK_WIDTH
  return o.hiddenAt ?? null
}

/** The room the toolbar of the page card leaves at its start for the traffic lights (see `cardLeftUnderLights`); 0 when they are not over it. */
export function toolbarLeading(o: { sidebarRight: boolean; docked: boolean; outer: number; lights?: boolean; hiddenAt?: number | null }): number {
  const left = cardLeftUnderLights(o)
  return left === null ? 0 : lightsRoom({ sidebarRight: true, x: left })
}

/** How much of the window the sidebar's side takes while it is shown: the column of a docked sidebar, else the sidebar's width. */
export const shownSidebarWidth = (o: { docked: boolean; sidebarWidth: number }): number => (o.docked ? DOCK_WIDTH : o.sidebarWidth)

/** What the page keeps beside a docked panel in a narrow window, and the least a panel is drawn at (CSS pixels). */
export const PANEL_PAGE_MIN = 120
export const PANEL_DRAWN_MIN = 160

/**
 * The width the panel docked beside the page is drawn at: the chosen one, narrowed in a window too small to hold it with the sidebar's side and a strip
 * of page, so that it never runs over the sidebar. The choice itself is kept. A window of no known width changes nothing.
 */
export function shownPanelWidth(o: { wanted: number; windowWidth: number; sideWidth: number; margin: number }): number {
  if (!(o.windowWidth > 0)) return o.wanted
  return Math.min(o.wanted, Math.max(PANEL_DRAWN_MIN, Math.round(o.windowWidth - o.sideWidth - o.margin * 2 - PANEL_PAGE_MIN)))
}

/** Under these window widths (CSS pixels) the full sidebar is drawn at its narrowest, then as the column of icons (`narrowWindowSidebar`, window-sidebar.ts). */
export const NARROW_SIDEBAR_BELOW = 900
export const ICON_SIDEBAR_BELOW = 800

/** The smallest window of Lucium, in points: half of a 1366 px screen, a third of a 1920 px one. The column of icons leaves the page 428 px of it. */
export const WINDOW_MIN_WIDTH = 480
export const WINDOW_MIN_HEIGHT = 480

/**
 * The width the full sidebar is drawn at: the chosen one, narrowed in a window too small to hold it with a docked panel and a strip of page, never under
 * the narrowest sidebar. A panel open or not, so that opening one does not move the sidebar. `margin` is the window border that is set, on both sides of
 * the panel. The choice itself is kept. A window of no known width changes nothing.
 */
export function drawnSidebarWidth(wanted: number, windowWidth: number, margin: number): number {
  if (!(windowWidth > 0)) return wanted
  // A narrow window: the sidebar takes its narrowest width, so that the page fits.
  if (windowWidth < NARROW_SIDEBAR_BELOW) return Math.min(wanted, SIDEBAR_WIDTH_MIN)
  return Math.min(wanted, Math.max(SIDEBAR_WIDTH_MIN, Math.round(windowWidth - PANEL_DRAWN_MIN - margin * 2 - PANEL_PAGE_MIN)))
}

/** The same width, read by the floating copy from its own view, which is as `floatingBox` sized it: the sidebar, its inset and its shadow. */
export function floatingSidebarWidth(wanted: number, viewWidth: number): number {
  if (!(viewWidth > 0)) return wanted
  return Math.min(wanted, Math.max(SIDEBAR_WIDTH_MIN, Math.round(viewWidth - FLOATING_INSET - FLOAT_SHADOW)))
}

/**
 * Distance from the right edge of the window to the right edge of the page card, and so of its toolbar: the window border, the panel docked at that side
 * (`outer`, with its margins), or the sidebar shown at the right (the column of a docked one). The buttons of the system lie over the last stretch of the
 * window's right end: the toolbar leaves empty whatever of them is not already outside the card, that is the width of the buttons less this gap
 * (the stylesheet takes that width from the system, `--controls-w`).
 */
export function cardRightGap(o: { sidebarRight: boolean; sidebarVisible: boolean; docked: boolean; sidebarWidth: number; outer: number; margin: number }): number {
  if (!o.sidebarRight) return o.outer
  return o.sidebarVisible ? shownSidebarWidth(o) : o.margin
}

/** The popover of the site control centre ends this far from the window's right edge, 3 px inside the page card. */
const POPOVER_RIGHT = PAGE_MARGIN + 3

/**
 * Distance from the right edge of the window to the right end of a popover that hangs from the toolbar (the site control centre): 3 px
 * inside the card's right edge, which is the sidebar's edge when the sidebar is at the right and shown.
 */
export function popoverRightInset(o: { sidebarRight: boolean; sidebarVisible: boolean; sidebarWidth: number }): number {
  return o.sidebarRight && o.sidebarVisible ? o.sidebarWidth + POPOVER_RIGHT - PAGE_MARGIN : POPOVER_RIGHT
}

/** The width of the card of the site (site-panel.css says the same), and how close to its ends the middle of its arrow may come: a 12 px corner, half of a 30 px arrow. */
export const SITE_POPOVER_WIDTH = 420
const SITE_ARROW_MIN = 27

/**
 * Where the popover of the site goes when the address shows its shield: it hangs from it as the bubbles of permission do, never past the right end it has
 * without a shield (`rightInset`: a sidebar shown at the right stays clear) nor past the left one. `left` is the card's, `arrow` the middle of its arrow
 * from that end. All in CSS pixels of the interface.
 */
export function sitePopoverAtShield(o: { shield: number; windowWidth: number; rightInset: number }): { left: number; arrow: number } {
  const width = Math.min(SITE_POPOVER_WIDTH, o.windowWidth - POPOVER_RIGHT * 2)
  const left = Math.max(POPOVER_RIGHT, Math.min(Math.round(o.shield) - SHIELD_INSET, o.windowWidth - o.rightInset - width))
  return { left, arrow: Math.max(SITE_ARROW_MIN, Math.min(Math.round(o.shield) - left, width - SITE_ARROW_MIN)) }
}

/**
 * The popover of the site hangs from the strip of the pane it was opened from in a split view: its right end is the strip's (13 px inside), not the
 * window's, which would put it over the other pane. `windowWidth` is the width of the window; null when there is no strip to hang from (the usual place).
 */
export function paneRightInset(strip: { x: number; width: number } | undefined, windowWidth: number): number | null {
  if (!strip || !Number.isFinite(strip.x) || !Number.isFinite(strip.width) || !Number.isFinite(windowWidth) || strip.width <= 0) return null
  const inset = windowWidth - (strip.x + strip.width) + POPOVER_RIGHT
  return inset >= POPOVER_RIGHT && inset < windowWidth ? Math.round(inset) : null
}

/** Left end of the sidebar in window coordinates (a card that must stay inside the sidebar, such as the hover card, needs it). */
export function sidebarLeft(o: { width: number; sidebarWidth: number; sidebarRight: boolean; floating: boolean }): number {
  if (!o.sidebarRight) return 0
  return o.width - o.sidebarWidth - (o.floating ? FLOATING_INSET : 0)
}
