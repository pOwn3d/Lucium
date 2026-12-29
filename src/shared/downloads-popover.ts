// Where the Downloads panel goes when the sidebar is at the right (mock-up O02): it opens towards the page, its right end just past the
// downloads button, and it never leaves the window. With the sidebar at the left the stylesheet places it, as before.
import { DOCK_WIDTH } from './frame-layout'

export const DOWNLOADS_POPOVER_WIDTH = 400
export const DOWNLOADS_POPOVER_MIN = 280
/** What the panel keeps clear of the window's sides. */
const EDGE = 8
/** How far past the middle of the button the panel ends. */
const PAST_BUTTON = 16
// The footer's row of tools (sidebar.css): 8 px of padding, then buttons of 30 px, 2 px apart. There are four of them at most: they never shrink.
const FOOT_PADDING = 8
const TOOL = 30
const TOOL_GAP = 2

/** `right` is the distance from the window's right edge to the panel's. */
export function downloadsPopover(o: { windowWidth: number; sidebarWidth: number; sidebarVisible: boolean; docked: boolean; privateWindow: boolean }): { right: number; width: number } {
  // « Bibliothèque » comes before the downloads; a private window has none, and its downloads come first (Sidebar.tsx, `footer-tools`).
  const before = o.privateWindow ? 0 : 1
  const wanted = o.sidebarVisible
    ? o.docked
      ? DOCK_WIDTH + EDGE
      : o.sidebarWidth - (FOOT_PADDING + before * (TOOL + TOOL_GAP) + TOOL / 2 + PAST_BUTTON)
    : EDGE
  if (!(o.windowWidth > 0)) return { right: Math.max(EDGE, wanted), width: DOWNLOADS_POPOVER_WIDTH }
  // It moves towards the right edge before it goes under the least width, and shrinks under that only in a window that cannot hold it.
  const right = Math.max(EDGE, Math.min(wanted, o.windowWidth - EDGE - DOWNLOADS_POPOVER_MIN))
  const width = Math.max(0, Math.min(DOWNLOADS_POPOVER_WIDTH, o.windowWidth - right - EDGE))
  return { right: Math.round(right), width: Math.round(width) }
}
