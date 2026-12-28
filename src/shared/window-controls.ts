// The buttons the system draws over a window whose title bar the page draws (Windows: minimise, maximise, close, at the right). The page cannot paint
// them, so what Lucium owns is their height, the colour of their symbols and the room they take. The main process gives the first two to the window
// (`titleBarOverlay`, then `setTitleBarOverlay` whenever a theme, a page or the border changes what is behind them); the interface reads the third from
// the system itself (`env(titlebar-area-*)`, renderer/window-controls.css), never from a number written here: the width of the buttons depends on the
// system, on its scale and on its settings.
//
// Pure: no Electron, no DOM. The platform layer hands the result to the window (main/platform/index.ts, `syncControlsOverlay`).

import { APP_MENU_TITLES } from './app-menu-bar'
import { MENU_BAR_HEIGHT, PANE_BAR_HEIGHT, TOOLBAR_BAR_HEIGHT, WEB_APP_HEADER_HEIGHT } from './ipc-layout'
import type { Settings } from './model'
import { uiFactor } from './ui-scale'
import { pageMargin } from './window-look'

/** Colours and height of the buttons the system draws over a window whose title bar is hidden (the `titleBarOverlay` of Electron, in CSS pixels of the window). */
export interface ControlsOverlay {
  color: string
  symbolColor: string
  height: number
}

/**
 * The ink of the symbols: `--text-on-space` of tokens.css, the ink the interface writes on the window itself, in its light and its dark scheme. A test keeps
 * both equal to the tokens, so that the symbols and the glyphs of the toolbar next to them are the same two colours.
 */
export const CONTROLS_SYMBOL = { onLight: '#1a1d2b', onDark: '#f1f2f6' } as const

/**
 * The background of the buttons: none. The bar under them shows through, so it keeps the colour of the page, of the space or of the private window, and
 * this file never guesses a colour the stylesheets own.
 */
export const CONTROLS_BACKGROUND = 'rgba(0, 0, 0, 0)'

/** What is behind the buttons, as far as their symbols are concerned. */
export interface ControlsBackdrop {
  /** The scheme of the window (the space's, else the system's). */
  appearance: 'light' | 'dark'
  /** The toolbar is shown, above the page card: the buttons sit over it. Hidden, they sit over the window itself. */
  toolbar: boolean
  /** A split view: its strips follow the appearance of the window, whatever colour the page asked for. */
  split: boolean
  /** A private window's bar, which has the colour of the private theme (a blue) when the page has none. */
  privateBar: boolean
}

/** The colour of the symbols that reads on what is behind the buttons. */
export function controlsSymbolColor(back: ControlsBackdrop): string {
  const onScheme = (appearance: 'light' | 'dark'): string => (appearance === 'light' ? CONTROLS_SYMBOL.onLight : CONTROLS_SYMBOL.onDark)
  if (!back.toolbar) return onScheme(back.appearance)
  if (back.split) return onScheme(back.appearance)
  return back.privateBar ? CONTROLS_SYMBOL.onDark : onScheme(back.appearance)
}

/**
 * The height of the buttons. With the menu bar drawn in the window (`menuBar`) they cover its row, which is the first one, and the border above it.
 * Otherwise, in a browser window they cover the row of the toolbar (in a split view, of the bars of the panes, as high) and the border
 * above it (the card starts under them, at `stageTop`); in an application window, the header the page draws (`WEB_APP_HEADER_HEIGHT`). In CSS pixels; the caller scales it with the interface.
 */
export function controlsHeight(o: { kind: 'browser' | 'app'; margin: number; split?: boolean; menuBar?: boolean }): number {
  if (o.kind === 'app') return WEB_APP_HEADER_HEIGHT
  return o.margin + (o.menuBar === true ? MENU_BAR_HEIGHT : o.split === true ? PANE_BAR_HEIGHT : TOOLBAR_BAR_HEIGHT)
}

/** What the window is given: the buttons over the bar, no background of their own, their symbols in the ink that reads there. */
export function controlsOverlay(o: ControlsBackdrop & { kind: 'browser' | 'app'; margin: number; scale?: number; menuBar?: boolean }): ControlsOverlay {
  // The row of the menu bar is the window itself, whatever is under it.
  const symbolColor = controlsSymbolColor(o.menuBar === true ? { ...o, toolbar: false } : o)
  return { color: CONTROLS_BACKGROUND, symbolColor, height: Math.round(controlsHeight(o) * (o.scale ?? 1)) }
}

/**
 * The buttons a browser window is made with, before any page or theme has told what is behind them: the window's own settings, the system's scheme.
 * The window then follows what it shows (main/shell/browser-layout.ts, `syncControlsOverlay`).
 */
export function firstControlsOverlay(settings: Pick<Settings, 'windowBorder' | 'showToolbar' | 'uiScale' | 'windowsMenuBar'>, o: { dark: boolean; privateBar?: boolean }): ControlsOverlay {
  return controlsOverlay({
    kind: 'browser',
    margin: pageMargin(settings),
    scale: uiFactor(settings.uiScale),
    toolbar: settings.showToolbar,
    split: false,
    menuBar: settings.windowsMenuBar,
    appearance: o.dark ? 'dark' : 'light',
    privateBar: o.privateBar === true
  })
}

/**
 * Where the button ☰ opens the menu of the application: the point of the window the interface names (the lower left corner of the button), in CSS pixels.
 * What the interface sends is not trusted: two finite numbers inside the window, rounded; anything else opens nothing.
 */
export function appMenuAnchor(value: unknown, window: { width: number; height: number }): { x: number; y: number } | null {
  if (typeof value !== 'object' || value === null) return null
  const { x, y } = value as { x?: unknown; y?: unknown }
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null
  if (x < 0 || y < 0 || x > window.width || y > window.height) return null
  return { x: Math.round(x), y: Math.round(y) }
}

/**
 * What the interface asks of the menu of the application: where (`appMenuAnchor`), which menu of the bar drawn in the window (absent: the whole bar, as
 * the button ☰ asks), whether a text field of the interface has the keyboard, and whether a title of that bar has it. Anything that is not that opens nothing.
 */
export function appMenuRequest(value: unknown, window: { width: number; height: number }): { x: number; y: number; menu?: number; field: boolean; title?: true; short?: true } | null {
  const at = appMenuAnchor(value, window)
  if (!at) return null
  const { menu, field, title, short } = value as { menu?: unknown; field?: unknown; title?: unknown; short?: unknown }
  if (field !== undefined && typeof field !== 'boolean') return null
  if (title !== undefined && typeof title !== 'boolean') return null
  if (short !== undefined && typeof short !== 'boolean') return null
  const onTitle = title === true ? { title: true as const } : {}
  if (menu === undefined) return { ...at, field: field === true, ...onTitle, ...(short === true ? { short: true as const } : {}) }
  if (typeof menu !== 'number' || !Number.isInteger(menu) || menu < 0 || menu >= APP_MENU_TITLES.length) return null
  return { ...at, menu, field: field === true, ...onTitle }
}

/**
 * Where the button ☰ stands (spec § 14, Windows): at the head of the sidebar whenever the full sidebar is on screen, or when there is no toolbar to hold it;
 * in the toolbar (the strip at the window's top left in a split view) when the sidebar is hidden or folded into its column of icons.
 */
export const sidebarHoldsMenu = (o: { sidebarVisible: boolean; docked: boolean; showToolbar: boolean }): boolean => !o.showToolbar || (o.sidebarVisible && !o.docked)

type MenuFacts = { drawnMenuBar: boolean; controlsOverlay?: boolean }
type MenuSettings = { showMenuBar: boolean; windowsMenuBar?: boolean }

/**
 * Whether the window keeps its bar of menus (Réglages › « Toujours afficher la barre des menus »). Each system has its own switch: off by default on Linux
 * (`showMenuBar`), on by default on Windows, the system whose buttons lie over the window (`windowsMenuBar`). False where no bar is drawn in the window.
 */
export const menuBarShown = (facts: MenuFacts, settings: MenuSettings): boolean =>
  facts.drawnMenuBar && (facts.controlsOverlay === true ? settings.windowsMenuBar === true : settings.showMenuBar)

/** A window that draws its menus but not their bar (Linux, Windows): they are under the button ☰. */
export const menuButtonNeeded = (facts: MenuFacts, settings: MenuSettings): boolean => facts.drawnMenuBar && !menuBarShown(facts, settings)

/** A strip of a split view, in the stage's coordinates (the strip of a pane is as wide as the pane and sits above it). */
interface Strip {
  x: number
  y: number
  width: number
}

/** The strip that starts the top row of the stage holds the button ☰ (the window has no menu bar). A strip of a lower row, in a stack or a grid, is not at the window's top. */
export const stripHoldsMenu = (pane: Strip): boolean => pane.y <= 0 && pane.x <= 0

/** The strip that ends the top row, at the stage's right edge, is under the buttons of the system and leaves them room. */
export const stripUnderControls = (pane: Strip, stage: { width: number }): boolean => pane.y <= 0 && pane.x + pane.width >= stage.width - 1
