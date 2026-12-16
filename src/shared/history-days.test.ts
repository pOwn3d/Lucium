import { afterEach, describe, expect, it } from 'vitest'
import type { HistoryEntry } from './model'
import { setLanguage } from './i18n'
import { dayKey, historyList, isToday, shownFilter, visitTime, historyDays } from './history-days'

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

const visitOn = (day: number, hour: number): HistoryEntry => ({ url: `https://exemple.fr/${day}/${hour}`, title: 'Page', lastVisitAt: new Date(2026, 11, day, hour).getTime() }) as HistoryEntry

describe('the history by day', () => {
  it('puts the visits of one day under one heading, named for today and yesterday', () => {
    const days = historyDays([visitOn(16, 11), visitOn(16, 9), visitOn(15, 23), visitOn(3, 8)], new Date(2026, 11, 16, 12).getTime())
    expect(days.map((day) => [day.label, day.rows.length])).toEqual([
      ['Aujourd’hui', 2],
      ['Hier', 1],
      ['3 décembre 2026', 1]
    ])
  })
})

describe('pages that are not newest first (the results of a search just erased)', () => {
  const mixed = [page('https://a.fr/', at(27, 9)), page('https://b.fr/', at(28, 9)), page('https://c.fr/', at(27, 11))]

  it('has one group for a day, never two with the same key', () => {
    expect(historyDays(mixed, now).map((day) => [day.key, day.rows.length])).toEqual([['2026-10-27', 2], ['2026-10-28', 1]])
  })

  it('lists them as the headings draw them once no search is under way, so that a row keeps its place in `rows`', () => {
    const { rows } = historyList(mixed, new Set(), 'all', false, now)
    expect(rows.map((entry) => entry.url)).toEqual(['https://a.fr/', 'https://c.fr/', 'https://b.fr/'])
    expect(historyDays(rows, now).flatMap((day) => day.rows)).toEqual(rows)
  })

  it('leaves the order of the matches while a search is under way', () => {
    expect(historyList(mixed, new Set(), null, true, now).rows).toEqual(mixed)
  })
})
