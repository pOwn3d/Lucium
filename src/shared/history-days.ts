// The history panel: one list of pages under the filter « Aujourd'hui · Tout » (SPEC § 9). The pages come from one search (the profile's history,
// newest first, or the best matches); « today » is worked out here from their last visit, in the person's own time zone.
// Pure, so that "which pages are today's" and "which filter is shown" are measured without a window.

import type { HistoryEntry } from './model'
import { formatLocale, t } from './i18n'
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

/** The time of a visit, and with `withDay` its date before it (the list of every page). */
/** « aujourd’hui, 09:14 », « hier », « 28 novembre »: the date of a line of the search in the text of the pages. */
export function visitLabel(time: number, now: number = Date.now()): string {
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  if (time >= midnight) return t('page-text.aujourd-hui', { time: visitTime(time, false) })
  if (time >= new Date(midnight - 1).setHours(0, 0, 0, 0)) return t('page-text.hier')
  return new Date(time).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })
}

export function visitTime(time: number, withDay: boolean): string {
  const clock = new Date(time).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
  return withDay ? `${new Date(time).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })} ${clock}` : clock
}

export interface HistoryDay {
  /** The calendar day of the group, the key of its section. */
  key: string
  /** « Aujourd’hui », « Hier », else the date. */
  label: string
  rows: HistoryEntry[]
}

/**
 * The pages under one heading per day, never two for one day (the key of its section), in the order they came: given newest first, the index of a row in
 * the list is its index in `rows` (`historyList` sees to it for any order).
 */
export function historyDays(rows: readonly HistoryEntry[], now: number): HistoryDay[] {
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  const days = new Map<string, HistoryDay>()
  for (const entry of rows) {
    const key = dayKey(entry.lastVisitAt)
    const day = days.get(key)
    if (day) {
      day.rows.push(entry)
      continue
    }
    const label = key === dayKey(now) ? t('archive.aujourd-hui') : key === dayKey(yesterday.getTime()) ? t('archive.hier') : new Date(entry.lastVisitAt).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })
    days.set(key, { key, label, rows: [entry] })
  }
  return [...days.values()]
}

/** The visits of one site within a day. */
export interface HistorySite {
  host: string
  rows: HistoryEntry[]
  first: number
  last: number
}

/** The pages of a day gathered by site, in the order the first of each came; a page with no host (a file) stays on its own. */
export function historySites(rows: readonly HistoryEntry[], hostOf: (url: string) => string): HistorySite[] {
  const sites: HistorySite[] = []
  const byHost = new Map<string, HistorySite>()
  for (const entry of rows) {
    const host = hostOf(entry.url)
    const site = host ? byHost.get(host) : undefined
    if (site) {
      site.rows.push(entry)
      site.first = Math.min(site.first, entry.lastVisitAt)
      site.last = Math.max(site.last, entry.lastVisitAt)
      continue
    }
    const made = { host, rows: [entry], first: entry.lastVisitAt, last: entry.lastVisitAt }
    if (host) byHost.set(host, made)
    sites.push(made)
  }
  return sites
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
  const rows = filter === 'all' ? alive : alive.filter((entry) => isToday(entry.lastVisitAt, now))
  // Just after a search is erased its results, ordered by match, are still there, one day here and there: the rows are put in the order the headings
  // draw them, since the keys of the panel count the rows on screen.
  return { alive, filter, rows: searching ? rows : historyDays(rows, now).flatMap((day) => day.rows) }
}
