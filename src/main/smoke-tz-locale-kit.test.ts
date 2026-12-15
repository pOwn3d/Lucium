import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FRAME_PAGE, NAV_PAGE, READ_SOURCE, SW_PAGE, SW_SOURCE, WORKER_SOURCE, classify, headerRows, pagePage, swRows, type Reading, type SeenRequest } from './smoke-tz-locale-kit'

const REAL: Partial<Reading> = { tz: 'Europe/Paris', locale: 'fr-FR', lang: 'fr', offsetNow: -60 }
const FORCED: Partial<Reading> = { tz: 'UTC', locale: 'en-US', lang: 'en-US', offsetNow: 0 }

describe('classify, the verdict of one reading of the probe of the time zone and the language', () => {
  it('tells what the commands ask for from the real value and from a mix of both', () => {
    expect(classify(FORCED, REAL)).toBe('override')
    expect(classify(REAL, REAL)).toBe('real')
    // The zone followed the commands and the language did not (a worker that got only one of them).
    expect(classify({ ...FORCED, locale: 'fr-FR', lang: 'fr' }, REAL)).toBe('mixed')
    // UTC by name but the offset of Paris: the zone name alone proves nothing.
    expect(classify({ ...FORCED, offsetNow: -60 }, REAL)).toBe('mixed')
  })

  it('does not call a surface unread when it read only the fields it has, and calls it so when it read nothing', () => {
    expect(classify({ tz: 'UTC', locale: 'en-US', lang: 'en-US', offsetNow: 0 }, REAL)).toBe('override')
    expect(classify(null, REAL)).toBe('unread')
    expect(classify({}, REAL)).toBe('unread')
  })
})

describe('the rows of the report', () => {
  const seen: SeenRequest[] = [
    { phase: 'a', path: '/page', src: 'x', host: '127.0.0.1:1', dest: 'document', acceptLanguage: 'fr', said: null },
    { phase: 'a', path: '/page', src: 'x', host: '127.0.0.1:1', dest: 'document', acceptLanguage: 'en-US,en', said: null },
    { phase: 'a', path: '/worker.js', src: '', host: '127.0.0.1:1', dest: 'worker', acceptLanguage: null, said: null },
    { phase: 'SW-B', path: '/probe', src: 'sw-start', host: '127.0.0.1:1', dest: 'empty', acceptLanguage: 'fr', said: FORCED }
  ]

  it('joins the distinct headers of one kind of request and says when there was none', () => {
    const rows = headerRows(seen)
    expect(rows).toContain('a | /page [x] | 127.0.0.1 | document => fr ; en-US,en')
    expect(rows).toContain('a | /worker.js | 127.0.0.1 | worker => (no header)')
  })

  it('keeps the starts of a service worker apart, with what it read', () => {
    expect(headerRows(seen).some((row) => row.includes('sw-start'))).toBe(false)
    expect(swRows(seen)).toEqual(['SW-B | sw-start | UTC 0 en-US en-US | Accept-Language fr'])
  })
})

describe('the scripts the probe serves', () => {
  it('give the function every surface runs the same text, and no surface a copy of its own', () => {
    for (const source of [pagePage('http://localhost:1'), FRAME_PAGE, NAV_PAGE, WORKER_SOURCE, SW_SOURCE, SW_PAGE]) expect(source).toContain(READ_SOURCE)
  })

  it('never lets an exported name shadow the function it calls (the stringifying wrapper once had the name of the reader)', () => {
    for (const source of [pagePage('http://localhost:1'), FRAME_PAGE, NAV_PAGE, SW_PAGE]) expect(source).not.toMatch(/window\.__read\s*=/)
  })

  it('gives the service worker a fetch handler, without which Chromium does not start it for a navigation', () => {
    expect(SW_SOURCE).toContain(`addEventListener('fetch'`)
  })

  it('is loaded by the table of the suites under the name LUCIUM_SMOKE_ONLY takes', () => {
    expect(readFileSync(join(__dirname, 'smoke-suites.ts'), 'utf8')).toContain(`run: async (context) => (await import('./smoke-tz-locale')).runTzLocaleSmoke(context)`)
  })
})
