import { describe, expect, it } from 'vitest'
import type { Folder } from './model'
import { archiveAllIconOnly, todayCount } from './today-count'

const folder = (id: string, parentId?: string): Folder => ({ id, name: id, spaceId: 's1', collapsed: false, ...(parentId ? { parentId } : {}) }) as Folder

describe('the count of the header of Today', () => {
  it('is the number of the tabs of Today when no folder stands in it', () => {
    expect(todayCount([{}, {}, {}], [], [], [])).toEqual({ total: 3, inFolders: 0 })
  })

  it('counts the tabs of the folders of Today as well: a folder of two tabs counts for two', () => {
    const folders = [folder('f')]
    const tabs = [{ folderId: 'f' }, { folderId: 'f' }, {}, {}]
    expect(todayCount([{}, {}], folders, tabs, ['f'])).toEqual({ total: 4, inFolders: 2 })
  })

  it('counts the folders inside a folder of Today, and leaves out a folder of the pinned part', () => {
    const folders = [folder('f'), folder('inner', 'f'), folder('pinned')]
    const tabs = [{ folderId: 'f' }, { folderId: 'inner' }, { folderId: 'inner' }, { folderId: 'pinned' }, { folderId: 'pinned' }]
    expect(todayCount([{}], folders, tabs, ['f'])).toEqual({ total: 4, inFolders: 3 })
  })

  it('counts a tab once even when two roots name the same folder, and nothing for a folder that is not there', () => {
    const folders = [folder('f')]
    expect(todayCount([], folders, [{ folderId: 'f' }], ['f', 'f'])).toEqual({ total: 1, inFolders: 1 })
    expect(todayCount([], folders, [{ folderId: 'gone' }], ['gone'])).toEqual({ total: 0, inFolders: 0 })
  })
})

describe('the private tabs', () => {
  it('are not counted in a normal window: they have their own section (spec § 19.10), the ones in folders included', () => {
    const folders = [folder('f')]
    const tabs = [{ folderId: 'f' }, { folderId: 'f', private: true }]
    expect(todayCount([{}, { private: true }, { private: true }], folders, tabs, ['f'])).toEqual({ total: 2, inFolders: 1 })
  })

  it('are all counted in a private window, which has no other kind', () => {
    expect(todayCount([{ private: true }, { private: true }], [], [], [], true)).toEqual({ total: 2, inFolders: 0 })
  })
})

describe('« Tout archiver » as an icon (spec § 20.3)', () => {
  it('turns into the icon when its words do not fit, and only then', () => {
    expect(archiveAllIconOnly(false, 200, 200, 0)).toBe(false)
    expect(archiveAllIconOnly(false, 200, 201, 0)).toBe(true)
  })

  it('goes back to its words once the room is as wide as the header was with them', () => {
    expect(archiveAllIconOnly(true, 239, 100, 240)).toBe(true)
    expect(archiveAllIconOnly(true, 240, 100, 240)).toBe(false)
  })
})
