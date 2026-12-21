import { describe, expect, it } from 'vitest'
import type { Folder, TabItem } from './model'
import { filterFolderCardRows, folderCardRows, folderCardTabToSelect, folderHoldsTab, highlightParts, tabRows } from './folder-hover-card'

const tab = (id: string, title: string, url: string, folderId: string | undefined, extra: Partial<TabItem> = {}): TabItem => ({ id, spaceId: 's', url, title, pinned: true, ...(folderId ? { folderId } : {}), ...extra }) as TabItem
const folder = (id: string, name: string, parentId?: string): Folder => ({ id, spaceId: 's', name, collapsed: true, ...(parentId ? { parentId } : {}) }) as Folder

const folders = [folder('f1', 'Lectures'), folder('f2', 'Romans', 'f1'), folder('f9', 'Autre')]
const tabs = [
  tab('a', 'Le phare et la marée', 'https://lemonde.fr/phare', 'f1'),
  tab('x', 'Hors dossier', 'https://example.com', 'f9'),
  tab('r', 'Romans maritimes', 'https://babelio.com/r', 'f2'),
  tab('b', 'Été au bord de l’eau', 'https://shom.fr/b', 'f1'),
  tab('loose', 'Libre', 'https://libre.fr', undefined),
  tab('today', 'Pas épinglé', 'https://today.fr', 'f1', { pinned: false })
]

describe('folderCardRows', () => {
  it('lists the tabs of the folder then those of its sub-folders, with title and host', () => {
    const rows = folderCardRows({ tabs, folders }, 'f1')
    expect(rows.map((row) => (row.kind === 'folder' ? `#${row.name}` : row.id))).toEqual(['a', 'b', '#Romans', 'r'])
    expect(rows[0]).toEqual({ kind: 'tab', id: 'a', title: 'Le phare et la marée', host: 'lemonde.fr', url: 'https://lemonde.fr/phare' })
  })

  it('answers an empty list for an empty folder', () => {
    expect(folderCardRows({ tabs, folders: [...folders, folder('e', 'Vide')] }, 'e')).toEqual([])
  })

  it('does not loop on a folder that is its own ancestor', () => {
    const loop = [folder('p', 'P', 'q'), folder('q', 'Q', 'p')]
    expect(folderCardRows({ tabs: [], folders: loop }, 'p').map((row) => row.kind)).toEqual(['folder'])
  })

  it('prefers the name the user gave to a tab', () => {
    const rows = folderCardRows({ tabs: [tab('c', 'Titre', 'https://a.fr', 'f1', { customTitle: 'Mon nom' })], folders }, 'f1')
    expect(tabRows(rows)[0]?.title).toBe('Mon nom')
  })
})

describe('filterFolderCardRows', () => {
  const rows = folderCardRows({ tabs, folders }, 'f1')

  it('finds « Été » with « ete », without case or accents', () => {
    expect(tabRows(filterFolderCardRows(rows, 'ete')).map((r) => r.id)).toEqual(['b'])
    expect(tabRows(filterFolderCardRows(rows, 'ÉTÉ')).map((r) => r.id)).toEqual(['b'])
  })

  it('finds by address as well as by title', () => {
    expect(tabRows(filterFolderCardRows(rows, 'babelio')).map((r) => r.id)).toEqual(['r'])
  })

  it('keeps a sub-folder heading only above a tab that stays', () => {
    expect(filterFolderCardRows(rows, 'babelio').map((r) => r.kind)).toEqual(['folder', 'tab'])
    expect(filterFolderCardRows(rows, 'phare').map((r) => r.kind)).toEqual(['tab'])
  })

  it('keeps everything for an empty or blank query, and nothing for a word that is nowhere', () => {
    expect(filterFolderCardRows(rows, '  ')).toEqual(rows)
    expect(filterFolderCardRows(rows, 'gardienne')).toEqual([])
  })
})

describe('highlightParts', () => {
  it('marks the match without touching the accents of the text', () => {
    expect(highlightParts('Le phare et la marée', 'mare')).toEqual([
      { text: 'Le phare et la ', match: false },
      { text: 'marée'.slice(0, 4), match: true },
      { text: 'e', match: false }
    ])
  })

  it('marks every occurrence and returns the whole text when nothing matches', () => {
    expect(highlightParts('mar à mar', 'mar').filter((p) => p.match)).toHaveLength(2)
    expect(highlightParts('abc', 'z')).toEqual([{ text: 'abc', match: false }])
    expect(highlightParts('abc', '')).toEqual([{ text: 'abc', match: false }])
  })
})

describe('folderHoldsTab', () => {
  it('holds the tabs of the folder and of the folders inside it, and no other tab', () => {
    expect(folderHoldsTab({ tabs, folders }, 'f1', 'a')).toBe(true)
    expect(folderHoldsTab({ tabs, folders }, 'f1', 'r')).toBe(true)
    expect(folderHoldsTab({ tabs, folders }, 'f1', 'x')).toBe(false)
    expect(folderHoldsTab({ tabs, folders }, 'f1', 'loose')).toBe(false)
    expect(folderHoldsTab({ tabs, folders }, 'f1', 'nope')).toBe(false)
    expect(folderHoldsTab({ tabs, folders }, 'gone', 'a')).toBe(false)
  })
})

describe('folderCardTabToSelect', () => {
  it('picks a tab of the folder or of a folder inside it, and the tab of no other folder', () => {
    expect(folderCardTabToSelect({ tabs, folders }, 'f1', 'a', () => false)).toBe('a')
    expect(folderCardTabToSelect({ tabs, folders }, 'f1', 'r', () => false)).toBe('r')
    expect(folderCardTabToSelect({ tabs, folders }, 'f1', 'x', () => false)).toBeNull()
    expect(folderCardTabToSelect({ tabs, folders }, 'f1', 'loose', () => false)).toBeNull()
    expect(folderCardTabToSelect({ tabs, folders }, 'f1', 'nope', () => false)).toBeNull()
  })

  it('refuses a tab of a locked space, and asks about that tab alone', () => {
    const asked: string[] = []
    expect(folderCardTabToSelect({ tabs, folders }, 'f1', 'a', (one) => (asked.push(one.id), true))).toBeNull()
    expect(asked).toEqual(['a'])
  })
})
