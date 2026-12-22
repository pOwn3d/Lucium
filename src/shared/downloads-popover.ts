// Where the Downloads panel goes when the sidebar is at the right (mock-up O02): it opens towards the page, its right end just past the
// downloads button, and it never leaves the window. With the sidebar at the left the stylesheet places it, as before.
import { DOCK_WIDTH } from './frame-layout'

export const DOWNLOADS_POPOVER_WIDTH = 400
export const DOWNLOADS_POPOVER_MIN = 280
/** What the panel keeps clear of the window's sides. */
const EDGE = 8
/** How far past the middle of the button the panel ends. */
const PAST_BUTTON = 16
// The footer's row of tools (sidebar.css): 8 px of padding on each side, buttons of 30 px (24 at the least) that shrink when the row is full, 2 px apart.
const FOOT_PADDING = 8
const TOOL = 30
const TOOL_MIN = 24
const TOOL_GAP = 2

/** The width of a tool that can shrink, and of the downloads button: the chip keeps its 30 px, the plain button shrinks with the others. */
function footerTools(o: { sidebarWidth: number; privateWindow: boolean; downloadChip: boolean; resourceGauge: boolean }): { tool: number; button: number } {
  // A private window has two buttons and a label: there is room for them.
  if (o.privateWindow) return { tool: TOOL, button: TOOL }
  // Archive, history, read later, library, downloads, the ring when it is on, « Nouvel espace ». A proxy chip or a folded player is not counted.
  const tools = o.resourceGauge ? 7 : 6
  const fixed = o.downloadChip ? 1 : 0
  const room = o.sidebarWidth - 2 * FOOT_PADDING - fixed * TOOL - (tools - 1) * TOOL_GAP
  const tool = Math.min(TOOL, Math.max(TOOL_MIN, room / (tools - fixed)))
  return { tool, button: o.downloadChip ? TOOL : tool }
}

/** `right` is the distance from the window's right edge to the panel's. */
export function downloadsPopover(o: { windowWidth: number; sidebarWidth: number; sidebarVisible: boolean; docked: boolean; privateWindow: boolean; downloadChip: boolean; resourceGauge: boolean }): { right: number; width: number } {
  // A private window has only the archive before the downloads; another has the archive, the history, read later and the library.
  const before = o.privateWindow ? 1 : 4
  const { tool, button } = footerTools(o)
  const wanted = o.sidebarVisible
    ? o.docked
      ? DOCK_WIDTH + EDGE
      : o.sidebarWidth - (FOOT_PADDING + before * (tool + TOOL_GAP) + button / 2 + PAST_BUTTON)
    : EDGE
  if (!(o.windowWidth > 0)) return { right: Math.max(EDGE, wanted), width: DOWNLOADS_POPOVER_WIDTH }
  // It moves towards the right edge before it goes under the least width, and shrinks under that only in a window that cannot hold it.
  const right = Math.max(EDGE, Math.min(wanted, o.windowWidth - EDGE - DOWNLOADS_POPOVER_MIN))
  const width = Math.max(0, Math.min(DOWNLOADS_POPOVER_WIDTH, o.windowWidth - right - EDGE))
  return { right: Math.round(right), width: Math.round(width) }
}
