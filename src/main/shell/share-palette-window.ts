// The annotation palette of the window share is a popover of Lucium (docs/refonte/SPEC.md § 14), not a window with a title bar: no frame, a header the
// hand drags, a close button and Escape inside the page. This file holds what the window needs in order to behave as a popover, one system at a time.
// The palette has no title bar to find again, so each rule below keeps it reachable and out of the lists of windows.

import type { BrowserWindowConstructorOptions, Rectangle, WebContents } from 'electron'

/**
 * The window has two forms. Before a share it is a sheet that asks which window to share (560 px, the width of a sheet that holds a list, SPEC § 4.6);
 * while a window is shared it is the annotation palette (a popover of 280 px, § 14), as tall as its tools.
 */
export const SHEET_SIZE = { width: 560, height: 360 } as const
export const PALETTE_SIZE = { width: 280, height: 860 } as const
type Size = Pick<Rectangle, 'width' | 'height'>

/**
 * Where the window goes when it changes form: its top stays and its middle stays, unless that would put a part of it out of the work area. It has no title
 * bar, and a palette whose header or buttons are off the screen could not be brought back. A screen lower than the palette gives it its own height.
 */
export function boundsAfter(current: Rectangle, size: Size, area: Rectangle): Rectangle {
  const height = Math.min(size.height, area.height)
  const within = (at: number, start: number, room: number): number => Math.round(Math.max(start, Math.min(at, start + room)))
  return {
    x: within(current.x + (current.width - size.width) / 2, area.x, area.width - size.width),
    y: within(current.y, area.y, area.height - height),
    width: size.width,
    height
  }
}

/**
 * The options of the window, in the size of the form it opens in.
 *
 * - `frame: false` on every system: the page draws the header and the border (renderer/window-share-command.html). macOS rounds the corners and
 *   gives the shadow of a window itself; Windows 10 and Linux give a square window, which the 1 px border of the page outlines. On Windows 11 the
 *   corners are rounded by the system.
 * - It is moved by dragging its header (`-webkit-app-region: drag` in the page). That works on macOS, Windows and Linux under X11. Under Wayland the
 *   compositor must start the move: it is expected to work, and has not been seen.
 * - `skipTaskbar`: no button in the taskbar of Windows, and none in the taskbar or the pager of Linux where the window manager honours the hint
 *   (Wayland leaves it to the compositor). macOS has no taskbar: a window never makes a second icon in the Dock, and `hideFromSwitchers` does the rest.
 * - Not minimizable, so it cannot go to the Dock or the taskbar and be lost: it is closed by its button or Escape.
 * - Not resizable by the hand and not full-screenable: its size is the one of its form.
 */
export function paletteWindowOptions(size: Size): BrowserWindowConstructorOptions {
  return {
    width: size.width,
    height: size.height,
    frame: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    show: false
  }
}

/** The part of a window `hideFromSwitchers` and `keepAbove` touch. */
export interface PaletteWindow {
  setAlwaysOnTop(flag: boolean, level?: 'floating'): void
  setExcludedFromShownWindowsMenu?(excluded: boolean): void
  setHiddenInMissionControl?(hidden: boolean): void
}

/**
 * Keeps the palette above the shared window and the view. A palette without a title bar that went behind them could not be found again (no Dock
 * entry, no taskbar button), so it floats. Windows and macOS honour it; Linux X11 asks the window manager for it; under Wayland a client cannot ask
 * for it, so the palette may go behind the view there and is brought back by opening the share again (`WindowShare.open` shows the same window).
 */
export function keepAbove(win: PaletteWindow): void {
  win.setAlwaysOnTop(true, 'floating')
}

/**
 * Takes the palette out of the lists of windows. macOS only: out of the « Window » menu and out of Mission Control (the other systems have the taskbar
 * hint of `paletteWindowOptions`; Windows' Alt+Tab list is not changed by it, which is to be seen on a real machine).
 */
export function hideFromSwitchers(win: PaletteWindow, platform: NodeJS.Platform): void {
  if (platform !== 'darwin') return
  win.setExcludedFromShownWindowsMenu?.(true)
  win.setHiddenInMissionControl?.(true)
}

/** What had the keyboard when the palette was opened: the window, and the page or the shell inside it that was focused. */
export interface Opener {
  win: { isDestroyed(): boolean; focus(): void } | null
  contents: Pick<WebContents, 'isDestroyed' | 'focus'> | null
}

/**
 * Gives the keyboard back to what had it before the palette was opened (the window, then the page inside it), unless that was one of the windows of
 * the share, which are gone or going. Called when the palette is closed, whatever closed it (its button, Escape, the system).
 */
export function giveFocusBack(opener: Opener | null, own: ReadonlyArray<unknown>): void {
  if (!opener) return
  const { win, contents } = opener
  if (win && own.includes(win)) return
  if (win && !win.isDestroyed()) win.focus()
  if (contents && !contents.isDestroyed()) contents.focus()
}
