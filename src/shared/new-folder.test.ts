import { describe, expect, it } from 'vitest'
import type { Folder } from './model'
import { freshDefaultFolder } from './new-folder'
import sidebarSource from '../renderer/Sidebar.tsx?raw'

const folder = (id: string, name: string, extra: Partial<Folder> = {}): Folder => ({ id, spaceId: 's', name, collapsed: false, ...extra }) as Folder

describe('the folder that opens its name', () => {
  it('is the new folder wearing the default name', () => {
    expect(freshDefaultFolder(new Set(['a']), [folder('a', 'Docs'), folder('b', 'Nouveau dossier')], 'Nouveau dossier')).toBe('b')
  })

  it('is none on the first state seen, nor for a folder that was already there', () => {
    expect(freshDefaultFolder(null, [folder('b', 'Nouveau dossier')], 'Nouveau dossier')).toBeNull()
    expect(freshDefaultFolder(new Set(['b']), [folder('b', 'Nouveau dossier')], 'Nouveau dossier')).toBeNull()
  })

  it('is none for a new folder with a name of its own (made with tabs, imported, synchronised) and for a live folder', () => {
    expect(freshDefaultFolder(new Set(), [folder('b', 'Lectures')], 'Nouveau dossier')).toBeNull()
    expect(freshDefaultFolder(new Set(), [folder('b', 'Nouveau dossier', { live: { kind: 'feed' } as never })], 'Nouveau dossier')).toBeNull()
  })
})

describe('the sidebar', () => {
  it('hands the new folder to its row to open the name (spec § 20.7)', () => {
    expect(sidebarSource).toContain('freshDefaultFolder(')
    expect(sidebarSource).toContain('autoEdit={folder.id === renameFolderId}')
  })
})
