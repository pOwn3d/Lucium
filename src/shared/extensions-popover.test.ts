// The rows of the popover of the « Extensions » button: which extensions are listed, each once, which are pinned, and the icon address the page may load.

import { describe, expect, it } from 'vitest'
import { extensionInitial, extensionRows, pinPatch } from './extensions-popover'

const A = 'a'.repeat(32)
const B = 'b'.repeat(32)
const C = 'c'.repeat(32)
const ext = (id: string, profileId = 'default', enabled = true) => ({ id, name: `Ext ${id[0]}`, profileId, enabled })

describe('extensionRows', () => {
  it('lists the extensions of the profile on screen, each once, in the order of the list', () => {
    const rows = extensionRows([ext(A), ext(B, 'travail'), ext(C), ext(A)], 'default', [])
    expect(rows.map((row) => row.id)).toEqual([A, C])
  })

  it('says which icon is pinned: the ones that are not in the list of the unpinned', () => {
    const rows = extensionRows([ext(A), ext(B)], 'default', [B])
    expect(rows.map((row) => [row.id, row.pinned])).toEqual([[A, true], [B, false]])
  })

  it('keeps a switched-off extension in the list, marked', () => {
    expect(extensionRows([ext(A, 'default', false)], 'default', [])[0]).toMatchObject({ id: A, enabled: false })
  })

  it('gives the strict address of the extension library as the icon, for the profile of the row', () => {
    const [row] = extensionRows([ext(A, 'travail')], 'travail', [])
    expect(row!.iconUrl).toBe(`crx://extension-icon/${A}/32/2?partition=persist%3Aprofile-travail`)
  })

  it('gives no icon address when the id or the profile cannot make a strict one (the row draws the initial)', () => {
    expect(extensionRows([ext('not-an-id')], 'default', [])[0]!.iconUrl).toBeUndefined()
    expect(extensionRows([ext(A, 'a/b?c=d')], 'a/b?c=d', [])[0]!.iconUrl).toBeUndefined()
  })
})

describe('pinPatch', () => {
  it('takes a pinned icon out of the bar: its id goes on the list of the unpinned', () => {
    expect(pinPatch([B], { id: A, pinned: true })).toEqual({ unpinnedExtensions: [B, A] })
  })

  it('pins an unpinned icon again: its id leaves the list', () => {
    expect(pinPatch([A, B], { id: A, pinned: false })).toEqual({ unpinnedExtensions: [B] })
  })

  it('writes nothing for an id that is not an extension id', () => {
    expect(pinPatch([B], { id: 'x', pinned: true })).toEqual({ unpinnedExtensions: [B] })
  })
})

describe('extensionInitial', () => {
  it('is the first letter, in capital, and a dot for a name with none', () => {
    expect(extensionInitial('  vimium')).toBe('V')
    expect(extensionInitial('émoji')).toBe('É')
    expect(extensionInitial('   ')).toBe('·')
  })
})
