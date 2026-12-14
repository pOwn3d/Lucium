import { describe, expect, it } from 'vitest'
import { parseCsv } from './password-csv'
import { HISTORY_CSV_HEADER, historyCsv, safeCsvCell } from './history-csv'

const entry = (url: string, title: string, visitCount = 1, lastVisitAt = 1_700_000_000_000) => ({ url, title, visitCount, lastVisitAt })
/** The rows a spreadsheet would read back. */
const rows = (csv: string): string[][] => {
  const parsed = parseCsv(csv)
  if (!parsed.ok) throw new Error(parsed.error)
  return parsed.rows
}

describe('historyCsv', () => {
  it('writes a UTF-8 file with a byte order mark, a header and one CRLF line per page', () => {
    const csv = historyCsv([entry('https://a.example/', 'Titre A', 3, Date.UTC(2026, 11, 6, 10, 30, 0)), entry('https://b.example/', 'B')])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv.slice(1)).toBe(
      'title,url,visit_count,last_visit\r\n' + 'Titre A,https://a.example/,3,2026-12-06T10:30:00.000Z\r\n' + 'B,https://b.example/,1,2023-11-14T22:13:20.000Z\r\n'
    )
    expect(HISTORY_CSV_HEADER).toEqual(['title', 'url', 'visit_count', 'last_visit'])
  })

  it('is only the header when there is nothing', () => {
    expect(rows(historyCsv([]))).toEqual([['title', 'url', 'visit_count', 'last_visit']])
  })

  it('quotes commas, quotes and line breaks so that a spreadsheet reads the same cells back', () => {
    const title = 'a, "b"\nsecond line\r\nthird'
    const back = rows(historyCsv([entry('https://c.example/?x=1,2', title)]))
    expect(back[1]).toEqual([title, 'https://c.example/?x=1,2', '1', '2023-11-14T22:13:20.000Z'])
  })

  it('keeps unicode and emoji as they are', () => {
    expect(rows(historyCsv([entry('https://e.example/é', 'Été à Zürich 日本語 🚀')]))[1]![0]).toBe('Été à Zürich 日本語 🚀')
  })

  it('neutralises a cell that a spreadsheet would run as a formula', () => {
    for (const evil of ['=HYPERLINK("http://evil.example","x")', '+1+1', '-2+3', '@SUM(A1)', '\tcmd', '\rcmd']) {
      const back = rows(historyCsv([entry('https://f.example/', evil)]))[1]![0]!
      expect(back).toBe(`'${evil}`)
    }
    // The address is a cell like any other.
    expect(rows(historyCsv([entry('=1+1', 'ok')]))[1]![1]).toBe("'=1+1")
  })

  it('leaves an ordinary cell alone, even one that holds an equal sign or a dash later on', () => {
    expect(safeCsvCell('a=b - c@d')).toBe('a=b - c@d')
    expect(safeCsvCell('')).toBe('')
  })

  it('writes an empty date for a visit time that is not a date, rather than failing', () => {
    expect(rows(historyCsv([entry('https://g.example/', 'G', 1, Number.NaN)]))[1]).toEqual(['G', 'https://g.example/', '1', ''])
  })
})
