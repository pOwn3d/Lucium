import { describe, expect, it } from 'vitest'
import { OFFLINE_COPIES_MAX, OFFLINE_COPIES_TOTAL_MAX_BYTES, OFFLINE_COPY_MAX_BYTES, guardedSpaceIds, isCopyId, offlineCopyDocument, offlineCopyOf, offlineCopyRefusal, parseOfflineCopy } from './offline-copy'

const content = '<p>Some <a href="https://tracker.example/x">linked</a> text<img src="https://pixel.example/p.gif" alt="pix"></p><script>alert(1)</script>'
const origin = { spaceId: 's1', profileId: 'p1' }
const raw = { title: 'A title', content, textLength: 500, lang: 'en' }

describe('what a copy keeps of a page', () => {
  it('keeps the text and no picture, no address of a link, no script', () => {
    const copy = offlineCopyOf('https://example.org/a', origin, raw)!
    expect(copy.article.content).toBe('<p>Some <a>linked</a> text</p>')
    expect([copy.spaceId, copy.profileId]).toEqual(['s1', 'p1'])
  })

  it('shows it in a document that loads nothing and runs nothing, whatever the file was made to hold', () => {
    const tampered = JSON.stringify({ url: 'https://example.org/a', ...origin, article: raw })
    const document = offlineCopyDocument(parseOfflineCopy(tampered)!)
    expect(document).toContain("content=\"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\"")
    expect(document).not.toContain('pixel.example')
    expect(document).not.toContain('tracker.example')
    expect(document).not.toContain('<script')
    expect(document).not.toContain('Échap')
  })

  it('makes none of a page with no article, or whose address is no web page', () => {
    expect(offlineCopyOf('https://example.org/a', origin, { ...raw, textLength: 10 })).toBeNull()
    expect(offlineCopyOf('file:///etc/passwd', origin, raw)).toBeNull()
    // A copy that does not say where it was read could not be erased with its profile.
    expect(parseOfflineCopy(JSON.stringify({ url: 'https://example.org/a', spaceId: 's1', article: raw }))).toBeNull()
    expect(parseOfflineCopy('{')).toBeNull()
    expect(parseOfflineCopy('{"url":1}')).toBeNull()
  })
})

describe('the bounds', () => {
  it('refuses a copy that is too large on its own', () => {
    expect(offlineCopyRefusal([], OFFLINE_COPY_MAX_BYTES)).toBeNull()
    expect(offlineCopyRefusal([], OFFLINE_COPY_MAX_BYTES + 1)).toBe('too-big')
  })

  it('refuses one more copy than the number kept', () => {
    expect(offlineCopyRefusal(Array<number>(OFFLINE_COPIES_MAX - 1).fill(1), 1)).toBeNull()
    expect(offlineCopyRefusal(Array<number>(OFFLINE_COPIES_MAX).fill(1), 1)).toBe('full')
  })

  it('refuses what would take the copies past their room together', () => {
    expect(offlineCopyRefusal([OFFLINE_COPIES_TOTAL_MAX_BYTES - 10], 10)).toBeNull()
    expect(offlineCopyRefusal([OFFLINE_COPIES_TOTAL_MAX_BYTES - 10], 11)).toBe('full')
  })
})

describe('who may have a copy', () => {
  it('counts a space the lock keeps as guarded, only while the lock is on', () => {
    expect(guardedSpaceIds({ lockEnabled: true, lockedSpaces: ['s'] })).toEqual(['s'])
    expect(guardedSpaceIds({ lockEnabled: false, lockedSpaces: ['s'] })).toEqual([])
  })

  it('takes only an id that cannot walk out of the folder for a file name', () => {
    expect(isCopyId('a1-B_2')).toBe(true)
    for (const id of ['../state', 'a/b', '.', '', 'x'.repeat(65), 3]) expect(isCopyId(id), String(id)).toBe(false)
  })
})
