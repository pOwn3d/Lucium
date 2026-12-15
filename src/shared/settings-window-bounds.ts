// Where the Settings window opens (SPEC § 19.4): 920 x 760 the first time, as large as it was left afterwards, never larger than 85 % of the screen's height
// the first time and never smaller than 720 x 520. Pure rules: the file that keeps the bounds and the window itself are in src/main/shell.

import { fitToDisplays } from './window-session'
import type { Rect } from './window-layout'

export const SETTINGS_WINDOW_SIZE = { width: 920, height: 760 } as const
export const SETTINGS_WINDOW_MIN = { width: 720, height: 520 } as const
/** The default height is brought down to this share of the screen's work area when the screen is short. */
const HEIGHT_SHARE = 0.85

/** The default height on a screen whose work area is `areaHeight` tall: 760, or 85 % of the screen when that is less (never under the minimum). */
export function defaultSettingsHeight(areaHeight: number): number {
  return Math.max(SETTINGS_WINDOW_MIN.height, Math.min(SETTINGS_WINDOW_SIZE.height, Math.round(areaHeight * HEIGHT_SHARE)))
}

/** What a file may hold: four finite numbers, or nothing (a file edited by hand or cut short must not move the window off screen or give it no size). */
export function parseSettingsBounds(raw: unknown): Rect | null {
  if (typeof raw !== 'object' || raw === null) return null
  const record = raw as Record<string, unknown>
  const numbers = ['x', 'y', 'width', 'height'].map((key) => record[key])
  if (!numbers.every((value): value is number => typeof value === 'number' && Number.isFinite(value))) return null
  const [x, y, width, height] = numbers as [number, number, number, number]
  return { x, y, width, height }
}

/**
 * The saved bounds on the screens there are now: as saved when enough of the window is on one of them, otherwise centred on the first; the size is kept
 * between the minimum of this window and the screen's.
 */
export function restoredSettingsBounds(saved: Rect, workAreas: readonly Rect[]): Rect | null {
  const fitted = fitToDisplays(saved, workAreas)
  if (fitted === null) return null
  return { ...fitted, width: Math.max(fitted.width, SETTINGS_WINDOW_MIN.width), height: Math.max(fitted.height, SETTINGS_WINDOW_MIN.height) }
}
