// The place and the size the floating video window had last (floating-video.ts), as the settings keep it across restarts
// (Settings.floatingVideoPlace). Kept apart from floating-video.ts so that the state can clean it without the rest of the feature.

import type { Rect } from './window-layout'

/** Farther than this is not a place on a screen: a damaged file cannot park the window out of reach. */
const PLACE_MAX = 100_000

/**
 * The rectangle a file or a patch holds, cleaned: four finite numbers (rounded), a width and a height above zero. A place may be negative (a screen
 * left of or above the main one). Anything else gives null, and the window opens at its default. `floatingBounds` then keeps it on a screen.
 */
export function cleanFloatingPlace(raw: unknown): Rect | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const { x, y, width, height } = raw as Record<string, unknown>
  const values = [x, y, width, height]
  if (!values.every((value): value is number => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= PLACE_MAX)) return null
  const [left, top, wide, tall] = values.map((value) => Math.round(value))
  return wide! > 0 && tall! > 0 ? { x: left!, y: top!, width: wide!, height: tall! } : null
}
