import { describe, expect, it } from 'vitest'
import type { Folder } from './model'
import { ARCHIVE_ALL_ICON_BELOW, isNarrowSidebar, todayCount } from './today-count'

const folder = (id: string, parentId?: string): Folder => ({ id, name: id, spaceId: 's1', collapsed: false, ...(parentId ? { parentId } : {}) }) as Folder

describe('the count of the header of Today', () => {
  it('is the number of the tabs of Today when no folder stands in it', () => {
    expect(todayCount([1, 2, 3], [], [], [])).toEqual({ total: 3, inFolders: 0 })
  })

  it('counts the tabs of the folders of Today as well: a folder of two tabs counts for two', () => {
    const folders = [folder('f')]
    const tabs = [{ folderId: 'f' }, { folderId: 'f' }, {}, {}]
    expect(todayCount([1, 2], folders, tabs, ['f'])).toEqual({ total: 4, inFolders: 2 })
  })

  it('counts the folders inside a folder of Today, and leaves out a folder of the pinned part', () => {
    const folders = [folder('f'), folder('inner', 'f'), folder('pinned')]
    const tabs = [{ folderId: 'f' }, { folderId: 'inner' }, { folderId: 'inner' }, { folderId: 'pinned' }, { folderId: 'pinned' }]
    expect(todayCount([1], folders, tabs, ['f'])).toEqual({ total: 4, inFolders: 3 })
  })

  it('counts a tab once even when two roots name the same folder, and nothing for a folder that is not there', () => {
    const folders = [folder('f')]
    expect(todayCount([], folders, [{ folderId: 'f' }], ['f', 'f'])).toEqual({ total: 1, inFolders: 1 })
    expect(todayCount([], folders, [{ folderId: 'gone' }], ['gone'])).toEqual({ total: 0, inFolders: 0 })
  })
})

describe('the narrow sidebar', () => {
  it('is under 240 px (spec § 5.4): « Tout archiver » is an icon button there, and the words again from 240 px', () => {
    expect(ARCHIVE_ALL_ICON_BELOW).toBe(240)
    expect([200, 220, 239].map(isNarrowSidebar)).toEqual([true, true, true])
    expect([240, 280, 420].map(isNarrowSidebar)).toEqual([false, false, false])
  })
})
