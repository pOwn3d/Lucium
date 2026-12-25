import { describe, expect, it } from 'vitest'
import { acceptsFile, middleCut, parseFileOfferAnswer, fileBadge, fileOfferAge } from './file-offer'

describe('the files a field accepts', () => {
  it('takes everything without an accept', () => {
    expect(acceptsFile('', 'a.bin')).toBe(true)
    expect(acceptsFile(undefined, 'a.bin')).toBe(true)
  })

  it('reads extensions, families and exact types', () => {
    expect(acceptsFile('.PDF, .doc', 'Rapport.pdf')).toBe(true)
    expect(acceptsFile('.pdf', 'photo.png')).toBe(false)
    expect(acceptsFile('image/*', 'photo.JPG')).toBe(true)
    expect(acceptsFile('image/*', 'rapport.pdf')).toBe(false)
    expect(acceptsFile('application/pdf', 'rapport.pdf')).toBe(true)
    expect(acceptsFile('image/png', 'photo.jpg')).toBe(false)
  })

  it('uses the type the server announced for an extension it does not know', () => {
    expect(acceptsFile('video/*', 'film.mkv', 'video/x-matroska; codecs=1')).toBe(true)
    expect(acceptsFile('video/*', 'film.mkv')).toBe(false)
  })
})

describe('a file name in a row', () => {
  it('is cut in the middle when long, keeping its beginning and its extension', () => {
    expect(middleCut('a & b.pdf')).toBe('a & b.pdf')
    const label = middleCut(`rapport-${'x'.repeat(100)}.pdf`)
    expect([...label]).toHaveLength(48)
    expect(label.startsWith('rapport-')).toBe(true)
    expect(label).toContain('…')
    expect(label.endsWith('.pdf')).toBe(true)
  })
})

describe('the answer of the sheet', () => {
  it('lets through the three answers and nothing added to them', () => {
    expect(parseFileOfferAnswer({ id: 'a', action: 'attach', keys: [0, 5], path: '/etc/passwd' })).toEqual({ id: 'a', action: 'attach', keys: [0, 5] })
    expect(parseFileOfferAnswer({ id: 'a', action: 'browse', keys: [1] })).toEqual({ id: 'a', action: 'browse' })
    expect(parseFileOfferAnswer({ id: 'a', action: 'cancel' })).toEqual({ id: 'a', action: 'cancel' })
  })

  it('refuses everything else', () => {
    const attach = (keys: unknown) => ({ id: 'a', action: 'attach', keys })
    for (const raw of [null, 'x', {}, { action: 'cancel' }, { id: '', action: 'cancel' }, { id: 'x'.repeat(65), action: 'cancel' }, { id: 'a', action: 'open' }, attach([]), attach('0'), attach([-1]), attach([6]), attach([1.5]), attach(['0']), attach([1, 1]), attach([0, 1, 2, 3, 4, 5, 0])]) {
      expect(parseFileOfferAnswer(raw), JSON.stringify(raw)).toBeNull()
    }
  })
})

describe('an extension in `accept`', () => {
  it('is matched on the last one only, so that a page cannot probe the names of the files', () => {
    expect(acceptsFile('.client-zzz.pdf', 'report.pdf')).toBe(true)
    expect(acceptsFile('.client-zzz.pdf', 'report.client-zzz.doc')).toBe(false)
  })
})

describe('the age of a row', () => {
  const now = new Date(2026, 11, 24, 15, 0).getTime()
  const at = (day: number, hour: number, minute = 0): number => new Date(2026, 11, day, hour, minute).getTime()

  it('counts minutes, then hours within the day, then « hier », then gives the date', () => {
    expect(fileOfferAge(now - 30_000, now)).toEqual({ unit: 'now' })
    expect(fileOfferAge(at(24, 14, 58), now)).toEqual({ unit: 'minutes', count: 2 })
    expect(fileOfferAge(at(24, 13, 50), now)).toEqual({ unit: 'hours', count: 1 })
    expect(fileOfferAge(at(23, 23), now)).toEqual({ unit: 'yesterday' })
    expect(fileOfferAge(at(20, 15), now)).toEqual({ unit: 'date' })
  })
})

describe('the box of a file type', () => {
  it('keeps four letters of the extension and names the family', () => {
    expect(fileBadge('a.pdf')).toEqual({ label: 'PDF', family: 'pdf' })
    expect(fileBadge('contrat v3.DOCX')).toEqual({ label: 'DOCX', family: 'document' })
    expect(fileBadge('sans-extension')).toEqual({ label: '', family: 'other' })
  })
})
