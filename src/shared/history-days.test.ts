import { afterEach, describe, expect, it } from 'vitest'
import type { HistoryEntry } from './model'
import { setLanguage } from './i18n'
import { dayBounds, dayKey, historyList, isHistoryDay, isToday, shownFilter, visitTime } from './history-days'

afterEach(() => setLanguage('fr'))

const at = (day: number, hour = 12): number => new Date(2026, 9, day, hour, 0).getTime()
const page = (url: string, time: number): HistoryEntry => ({ url, title: url, visitCount: 1, lastVisitAt: time })
// Wednesday 28 October 2026.
const now = at(28, 16)

describe('the days of the history', () => {
  it('keys a visit by its calendar day in local time: 23:59 and 00:01 are two days', () => {
    expect(dayKey(new Date(2026, 9, 28, 23, 59).getTime())).toBe('2026-10-28')
    expect(dayKey(new Date(2026, 9, 29, 0, 1).getTime())).toBe('2026-10-29')
  })

  it('tells the pages of today from the others by the calendar day', () => {
    expect(isToday(at(28, 0), now)).toBe(true)
    expect(isToday(at(28, 23), now)).toBe(true)
    expect(isToday(at(27, 23), now)).toBe(false)
  })
})

describe('the bounds of a day (the main process forgets a day between them, over the whole history)', () => {
  it('go from the midnight of the day to the next one, in local time, and hold every moment keyed to that day and no other', () => {
    const bounds = dayBounds('2026-10-28')!
    expect(bounds.from).toBe(new Date(2026, 9, 28).getTime())
    expect(bounds.to).toBe(new Date(2026, 9, 29).getTime())
    expect(dayKey(bounds.from)).toBe('2026-10-28')
    expect(dayKey(bounds.to - 1)).toBe('2026-10-28')
    expect(dayKey(bounds.to)).toBe('2026-10-29')
    expect(dayKey(bounds.from - 1)).toBe('2026-10-27')
  })

  it('are those of no day for what is not the key of a day: the column of every day, a date that does not exist', () => {
    for (const key of ['all', '', '2026-10', '2026-02-30', '2026-13-01', '2026-10-28T00:00', ' 2026-10-28']) expect(dayBounds(key), key).toBeNull()
  })

  it('are accepted by the main process as one day, the day the clocks go back included (25 hours), and nothing wider', () => {
    const { from, to } = dayBounds('2026-10-28')!
    expect(isHistoryDay(from, to)).toBe(true)
    expect(isHistoryDay(from, from + 25 * 3_600_000)).toBe(true)
    expect(isHistoryDay(from, from + 25 * 3_600_000 + 1)).toBe(false)
    // A year, everything, an empty or reversed span, what is not a moment.
    expect(isHistoryDay(from, from + 365 * 86_400_000)).toBe(false)
    expect(isHistoryDay(0, Number.MAX_SAFE_INTEGER)).toBe(false)
    expect(isHistoryDay(from, from)).toBe(false)
    expect(isHistoryDay(to, from)).toBe(false)
    expect(isHistoryDay(-1, 10)).toBe(false)
    expect(isHistoryDay(Number.NaN, to)).toBe(false)
    expect(isHistoryDay(from, Number.POSITIVE_INFINITY)).toBe(false)
    expect(isHistoryDay(String(from), to)).toBe(false)
    expect(isHistoryDay(from, undefined)).toBe(false)
  })
})

describe('the filter that is shown', () => {
  it('is today until the person picks « Tout », and the pick stays', () => {
    expect(shownFilter(2, null, false)).toBe('today')
    expect(shownFilter(2, 'today', false)).toBe('today')
    expect(shownFilter(2, 'all', false)).toBe('all')
  })

  it('is « Tout » when today holds no page, so that the panel does not open on an empty list', () => {
    expect(shownFilter(0, null, false)).toBe('all')
    expect(shownFilter(0, 'today', false)).toBe('all')
  })

  it('is « Tout » while a search is under way, so that no result hides behind an empty filter', () => {
    expect(shownFilter(2, null, true)).toBe('all')
    expect(shownFilter(2, 'today', true)).toBe('all')
  })
})

describe('the list of the panel', () => {
  const found = [page('a', at(26)), page('b', at(28, 9)), page('c', at(28, 15)), page('d', at(27))]

  it('holds the pages of today under « Aujourd’hui » and every page under « Tout », in the order of the search', () => {
    expect(historyList(found, new Set(), null, false, now).rows.map((entry) => entry.url)).toEqual(['b', 'c'])
    expect(historyList(found, new Set(), 'all', false, now).rows.map((entry) => entry.url)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('leaves out a page, or a span, that is waiting to be forgotten', () => {
    expect(historyList(found, new Set(['b']), null, false, now).rows.map((entry) => entry.url)).toEqual(['c'])
    expect(historyList(found, new Set(['range:today']), 'all', false, now).rows.map((entry) => entry.url)).toEqual(['a', 'd'])
  })
})

describe('the time of a visit', () => {
  it('is the hour of the day in a day column, and the date and the hour in the column of every day', () => {
    expect(visitTime(at(28, 15), false)).toBe('15:00')
    expect(visitTime(at(28, 15), true)).toBe('28 oct. 15:00')
  })
})
