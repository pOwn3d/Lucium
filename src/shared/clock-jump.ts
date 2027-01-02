// The passes that take something away by date (the archive of idle tabs, the purge of the history, the answers of sites not visited) trust the clock of the
// computer. A clock set ahead makes everything look old at once: the tabs of the day go to the archive and, with « Garder l'historique : N jours », the
// history goes for good. Nothing on the machine tells a wrong clock from a long absence, so past these gaps since Lucium last ran, the person is asked.

import { featureRuns } from './features'
import type { Settings } from './model-settings'

const DAY_MS = 24 * 60 * 60 * 1000

/** What is lost for good waits after a gap of three days: longer than a weekend away begun on Friday evening. */
export const FINAL_PASS_GAP_MS = 3 * DAY_MS
/** The archive can be taken back from: it waits after a week only, so that a few days away ask nothing. */
export const ARCHIVE_PASS_GAP_MS = 7 * DAY_MS

/** How far the clock moved since Lucium last ran; 0 when that is not known, or when the clock went back (nothing looks old then). */
export const clockGapMs = (lastSeen: number | null, now: number): number => (lastSeen === null ? 0 : Math.max(0, now - lastSeen))

export const gapDays = (gapMs: number): number => Math.floor(gapMs / DAY_MS)

/** The smallest gap at which one of the passes that are on waits for the person; Infinity when none is on. */
export function heldGapMs(settings: Settings): number {
  if (featureRuns(settings, 'history-purge') || featureRuns(settings, 'forget-unused-permissions')) return FINAL_PASS_GAP_MS
  return featureRuns(settings, 'auto-archive') ? ARCHIVE_PASS_GAP_MS : Number.POSITIVE_INFINITY
}

/** The time a file keeps, or null for anything that is not one. */
export function parseLastSeen(text: string): number | null {
  const time = /^\d{1,16}$/.test(text.trim()) ? Number(text) : Number.NaN
  return Number.isSafeInteger(time) && time > 0 ? time : null
}
