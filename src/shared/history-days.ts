// The history panel: one list of pages under the filter « Aujourd'hui · Tout » (SPEC § 9). The pages come from one search (the profile's history,
// newest first, or the best matches); « today » is worked out here from their last visit, in the person's own time zone.
// Pure, so that "which pages are today's" and "which filter is shown" are measured without a window.

import type { HistoryEntry } from './model'
import { formatLocale } from './i18n'
import { historyRangeBounds, HISTORY_RANGES } from './history-range'

const pad = (n: number): string => String(n).padStart(2, '0')

/** The calendar day (local time) of a moment. */
export function dayKey(time: number): string {
  const date = new Date(time)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const locale = (): string => (formatLocale('en-US'))

/** The filter of the panel: the pages of today, or every page found. */
export type HistoryFilter = 'today' | 'all'

/** Whether a visit is on the same calendar day as `now`. */
export const isToday = (time: number, now: number): boolean => dayKey(time) === dayKey(now)

/**
 * The filter shown. The person's own choice stays while today holds a page; otherwise today, or every page when today is empty and while a search is
 * under way (a search must not hide its results behind a filter that has none).
 */
export function shownFilter(todayCount: number, chosen: HistoryFilter | null, searching: boolean): HistoryFilter {
  if (searching || todayCount === 0 || chosen === 'all') return 'all'
  return 'today'
}

/** The bounds of a calendar day (local time) given by its key: from its midnight (included) to the next one (excluded). Null for what is not a day's key. */
export function dayBounds(key: string): { from: number; to: number } | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!parts) return null
  const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])]
  const from = new Date(year, month - 1, day)
  // A date that does not exist (the 31st of a month of 30 days) rolls over to another day: it is no day's key.
  if (from.getFullYear() !== year || from.getMonth() !== month - 1 || from.getDate() !== day) return null
  return { from: from.getTime(), to: new Date(year, month - 1, day + 1).getTime() }
}

/** The longest a day lasts: 25 hours, when the clocks go back. */
const DAY_MAX_MS = 25 * 3_600_000

/** Whether `from` and `to` can be the bounds of one day: two moments in order, no further apart than a day is long. */
export function isHistoryDay(from: unknown, to: unknown): boolean {
  return typeof from === 'number' && typeof to === 'number' && Number.isFinite(from) && Number.isFinite(to) && from >= 0 && to > from && to - from <= DAY_MAX_MS
}

/** The time of a visit, and with `withDay` its date before it (the list of every page). */
export function visitTime(time: number, withDay: boolean): string {
  const clock = new Date(time).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
  return withDay ? `${new Date(time).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })} ${clock}` : clock
}

/** The id under which the undo queue hides every page of a span (« Dernière heure », « Tout »…) that was forgotten at once. */
export const RANGE_UNDO = 'range:'

/** Whether a page is in a span the undo queue is hiding for now. */
const inHiddenRange = (entry: HistoryEntry, hidden: ReadonlySet<string>, now: number): boolean =>
  HISTORY_RANGES.some((range) => {
    if (!hidden.has(RANGE_UNDO + range)) return false
    const { from, to } = historyRangeBounds(range, now)
    return entry.lastVisitAt >= from && entry.lastVisitAt < to
  })

export interface HistoryList {
  /** The pages left once the ones forgotten for now (the undo queue's ids: a page's address, or `RANGE_UNDO` and a span) are taken away. */
  alive: HistoryEntry[]
  /** The filter shown. */
  filter: HistoryFilter
  /** Its pages. */
  rows: HistoryEntry[]
}

/** What the panel draws from what the search found: the filter shown and its pages. */
export function historyList(entries: readonly HistoryEntry[], hidden: ReadonlySet<string>, chosen: HistoryFilter | null, searching: boolean, now: number): HistoryList {
  const alive = entries.filter((entry) => !hidden.has(entry.url) && !inHiddenRange(entry, hidden, now))
  const filter = shownFilter(alive.filter((entry) => isToday(entry.lastVisitAt, now)).length, chosen, searching)
  return { alive, filter, rows: filter === 'all' ? alive : alive.filter((entry) => isToday(entry.lastVisitAt, now)) }
}
