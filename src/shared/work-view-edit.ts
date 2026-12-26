// What the hand does in the sheet of a work view: dragging a divider of the preview, reordering the sites, adding one.

import { SPLIT_MIN_RATIO } from './split'
import { WORK_VIEW_PANES_MAX } from './work-views'

const MIN_PERCENT = Math.round(SPLIT_MIN_RATIO * 100)

/** The percent of one divider of a grid, between 12 and 88. */
export const clampShare = (percent: number): number => Math.min(100 - MIN_PERCENT, Math.max(MIN_PERCENT, Math.round(percent)))

/**
 * The parts of the panes of a row or a column after the divider that follows pane `divider` is moved to `at`, in percent of the whole: only the two panes
 * it separates change, and neither goes under 12 %.
 */
export function dragPercents(percents: readonly number[], divider: number, at: number): number[] {
  const before = percents.slice(0, divider).reduce((sum, p) => sum + p, 0)
  const pair = percents[divider]! + percents[divider + 1]!
  const first = Math.round(Math.min(pair - MIN_PERCENT, Math.max(MIN_PERCENT, at - before)))
  return percents.map((p, i) => (i === divider ? first : i === divider + 1 ? pair - first : p))
}

/** The parts as whole percents that make 100 (three equal panes are typed 33 each). */
export function wholePercents(percents: readonly number[]): number[] {
  const sum = percents.reduce((total, p) => total + p, 0)
  let before = 0
  return percents.map((p) => {
    const start = Math.round((before / sum) * 100)
    before += p
    return Math.round((before / sum) * 100) - start
  })
}

/** `list` with the entry at `from` put at `to`; the same list when either is outside it. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list]
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return next
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/** The sites with `site` in the first field left empty, else at the end; the same sites when there is room for none. */
export function addSite<S extends { text: string }>(sites: readonly S[], site: S): S[] {
  const empty = sites.findIndex((each) => each.text.trim() === '')
  // « Saisir une adresse » adds a field: an empty one already there serves.
  if (empty >= 0) return sites.map((each, i) => (i === empty ? site : each))
  return sites.length >= WORK_VIEW_PANES_MAX ? [...sites] : [...sites, site]
}
