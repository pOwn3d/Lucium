// The foot of the sidebar, row of the space (docs/refonte/SPEC.md § 5.5): what stands at the right of the name of the space, and where the list of the spaces
// hangs from. Pure: the sidebar and its tests read the same numbers.

/** Up to this many spaces each has its dot; with more, a counter « 1 / 10 » takes the place of the dots. (The dots themselves are measured in sidebar.css.) */
const SPACE_DOTS_MAX = 6

type SpaceIndicator = 'dots' | 'counter'

/** Dots for up to six spaces, the counter beyond. */
export function spaceIndicator(count: number): SpaceIndicator {
  return count > SPACE_DOTS_MAX ? 'counter' : 'dots'
}

interface Rectangle {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Where the list of the spaces sits: above its button (the foot of the window has no room below), its edge on the button's. A button in the right half
 * of the window (the sidebar at the right) gives the list its right edge, so that the card opens towards the page, not out of the window (§ 5.7).
 * `bottom` is the distance from the foot of the window to the foot of the card.
 */
export function spaceListPlacement(anchor: Rectangle, win: { width: number; height: number }, menuWidth: number): { left: number; bottom: number } {
  const GAP = 6
  const MARGIN = 8
  const atRight = anchor.x + anchor.width / 2 > win.width / 2
  const wanted = atRight ? anchor.x + anchor.width - menuWidth : anchor.x
  return { left: Math.max(MARGIN, Math.min(wanted, win.width - menuWidth - MARGIN)), bottom: Math.max(MARGIN, win.height - anchor.y + GAP) }
}
