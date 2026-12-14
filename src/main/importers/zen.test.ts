import { describe, expect, it } from 'vitest'
import { MAX_IMPORTED_FAVORITES, MAX_IMPORTED_FOLDERS, MAX_IMPORTED_LINKS, MAX_IMPORTED_SPACES } from '@shared/import-sources'
import type { Ctx } from '@shared/sidebar'
import { readMozLz4 } from './mozlz4'
import { convertZenSession, zenId } from './zen'
import { mozLz4, zenSession, zenTab } from './zen.test-support'

let n = 0
const ctx: Ctx = { now: 5000, newId: () => `id-${++n}` }
const convert = (raw: unknown) => convertZenSession(raw, ctx)!

const header = (size: number, ...block: number[]) => {
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32LE(size)
  return Buffer.concat([Buffer.from('mozLz40\0', 'latin1'), bytes, Buffer.from(block)])
}

describe('readMozLz4', () => {
  it('reads literals, long lengths and a match that overlaps what it writes', () => {
    const long = 'x'.repeat(700)
    expect(readMozLz4(mozLz4(long), 1000).toString()).toBe(long)
    // "ab", then 9 bytes copied from 2 back (token 0x25: 2 literals, match 5 + 4), then the 5 closing literals.
    const block = header(16, 0x25, 0x61, 0x62, 0x02, 0x00, 0x50, 0x63, 0x64, 0x65, 0x66, 0x67)
    expect(readMozLz4(block, 100).toString()).toBe('abababababacdefg')
  })

  it('refuses another magic number as an unknown format, not as a damaged file', () => {
    const other = mozLz4('{}')
    other[6] = '1'.charCodeAt(0)
    expect(() => readMozLz4(other, 100)).toThrow('format de session inconnu')
    expect(() => readMozLz4(Buffer.from('{}'), 100)).toThrow('format de session inconnu')
  })

  it('refuses a content over the limit before allocating it', () => {
    expect(() => readMozLz4(header(0xffffffff, 0x10, 0x61), 1024 * 1024)).toThrow('trop volumineux')
  })

  it('refuses a match longer than the content before copying it, however long it claims to be', () => {
    const file = Buffer.concat([header(8, 0x1f, 0x61, 0x01, 0x00), Buffer.alloc(16 * 1024 * 1024, 0xff), Buffer.from([0])])
    const start = performance.now()
    expect(() => readMozLz4(file, 100)).toThrow(SyntaxError)
    // A billion bytes would be copied one by one without the check: seconds, not milliseconds.
    expect(performance.now() - start).toBeLessThan(1500)
  })

  it.each([
    ['cut in the literals', header(5, 0x50, 0x61, 0x62)],
    ['shorter than it says', header(5, 0x10, 0x61)],
    ['longer than it says', header(1, 0x20, 0x61, 0x62)],
    ['a match before the start', header(9, 0x10, 0x61, 0x05, 0x00)],
    ['a zero offset', header(5, 0x10, 0x61, 0x00, 0x00)],
    ['a match past the end', header(3, 0x10, 0x61, 0x01, 0x00)],
    ['a length that never ends', header(20, 0xf0, 0xff)],
    ['an offset cut in two', header(5, 0x10, 0x61, 0x01)],
    // 1 literal and a match of 15 + 4 whose next length byte is missing: the sizes add up, the file is cut all the same.
    ['a match length cut off', header(20, 0x1f, 0x61, 0x01, 0x00)]
  ])('refuses a damaged block: %s', (_, file) => {
    expect(() => readMozLz4(file, 100)).toThrow(SyntaxError)
  })
})

describe('convertZenSession', () => {
  it('brings spaces, essentials as favorites, pinned tabs and folders', () => {
    const result = convert(zenSession())
    expect(result.spaces.map((s) => [s.id, s.name, s.emoji])).toEqual([[zenId('space', '{work}'), 'Work', '💼'], [zenId('space', '{home}'), 'Home', '✨']])
    expect(result.spaces[0]!.theme).toMatchObject({ baseColors: ['#ff0000', '#0000ff'], intensity: 0.6, noise: 0.25, overlay: 'grain' })
    expect(result.favorites.map((f) => [f.url, f.title, f.profileId])).toEqual([['https://mail.example/', 'Mail', 'default']])
    expect(result.folders.map((f) => [f.name, f.collapsed, f.parentId, f.spaceId])).toEqual([
      ['Docs', true, undefined, zenId('space', '{work}')],
      ['Nested', false, zenId('folder', 'f1'), zenId('space', '{work}')]
    ])
    expect(result.tabs.map((t) => [t.url, t.anchorUrl, t.title, t.folderId])).toEqual([
      ['https://pinned.example/now', 'https://pinned.example/', 'Title of pinned', undefined],
      ['https://renamed.example/', 'https://renamed.example/', 'My name', undefined],
      ['https://docs.example/', 'https://docs.example/', 'Title of in-folder', zenId('folder', 'f1')],
      ['https://left.example/', 'https://left.example/', 'Title of split-a', zenId('folder', 'f2')],
      ['https://right.example/', 'https://right.example/', 'Title of split-b', zenId('folder', 'f2')]
    ])
    expect(result.tabs.every((t) => t.pinned)).toBe(true)
    expect(result.tabs[1]!.spaceId).toBe(zenId('space', '{home}'))
    expect(result.report).toEqual({ unpinned: 1, splits: 1, tabGroups: 1, skipped: 1, overLimit: 0 })
  })

  it('shows the page of the history entry the tab was on', () => {
    const tab = zenTab('t', 'https://a.example/', { entries: [{ url: 'https://a.example/', title: 'A' }, { url: 'https://b.example/', title: 'B' }, { url: 'https://c.example/', title: 'C' }], index: 2 })
    expect(convert({ ...zenSession(), tabs: [tab] }).tabs[0]).toMatchObject({ url: 'https://b.example/', title: 'B' })
  })

  it('names the same things the same way twice', () => {
    expect(convert(zenSession()).tabs.map((t) => t.id)).toEqual(convert(zenSession()).tabs.map((t) => t.id))
  })

  it('refuses what is not a session of the known shape', () => {
    for (const raw of [null, [], {}, { spaces: [] }, { tabs: [] }, { spaces: [{ id: 1 }], tabs: [] }, { version: 2, windows: [] }]) expect(convertZenSession(raw, ctx), JSON.stringify(raw)).toBeNull()
  })

  it('never opens an address that is not a web page', () => {
    const tabs = [zenTab('a', 'javascript:alert(1)'), zenTab('b', 'file:///etc/passwd', { zenEssential: true })]
    const result = convert({ ...zenSession(), tabs })
    expect([result.tabs, result.favorites]).toEqual([[], []])
    expect(result.report.skipped).toBe(2)
  })

  it('keeps one of two tabs of the same id, and one favorite per address', () => {
    const tabs = [zenTab('same', 'https://a.example/'), zenTab('same', 'https://b.example/'), zenTab('e1', 'https://e.example/', { zenEssential: true }), zenTab('e2', 'https://e.example/', { zenEssential: true })]
    const result = convert({ ...zenSession(), tabs })
    expect([result.tabs.length, result.favorites.length, result.report.skipped]).toEqual([1, 1, 1])
  })

  it('stops at the limits of an import and says how much it left out', () => {
    const spaces = Array.from({ length: MAX_IMPORTED_SPACES + 1 }, (_, i) => ({ uuid: `u${i}` }))
    expect(convert({ spaces, tabs: [] })).toMatchObject({ spaces: { length: MAX_IMPORTED_SPACES }, report: { overLimit: 1 } })
    const tabs = Array.from({ length: MAX_IMPORTED_LINKS + 2 }, (_, i) => zenTab(`t${i}`, `https://x.example/${i}`))
    expect(convert({ ...zenSession(), tabs })).toMatchObject({ tabs: { length: MAX_IMPORTED_LINKS }, report: { overLimit: 2 } })
    const essentials = Array.from({ length: MAX_IMPORTED_FAVORITES + 3 }, (_, i) => zenTab(`e${i}`, `https://e.example/${i}`, { zenEssential: true }))
    expect(convert({ ...zenSession(), tabs: essentials })).toMatchObject({ favorites: { length: MAX_IMPORTED_FAVORITES }, report: { overLimit: 3 } })
    const folders = Array.from({ length: MAX_IMPORTED_FOLDERS + 1 }, (_, i) => ({ id: `f${i}` }))
    expect(convert({ ...zenSession(), folders, tabs: [] })).toMatchObject({ folders: { length: MAX_IMPORTED_FOLDERS }, report: { overLimit: 1 } })
  })
})
