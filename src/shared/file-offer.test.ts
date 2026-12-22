import { describe, expect, it } from 'vitest'
import { acceptsFile, middleCut, parseFileOfferAnswer } from './file-offer'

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
