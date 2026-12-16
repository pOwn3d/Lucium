// « Dupliquer » of a space (planche A09): its look, its folders and its pinned tabs, all with ids of their own.

import { describe, expect, it } from 'vitest'
import { lockRefuses } from './lock'
import { createInitialState, reduce } from './sidebar'
import type { Ctx } from './sidebar-actions'

let n = 0
const ctx: Ctx = { now: 100, newId: () => `id${++n}` }
const start = createInitialState(ctx)
const space = start.spaces[0]!
const tab = (id: string, over: object) => ({ id, spaceId: space.id, url: `https://${id}.exemple/`, title: id, createdAt: 1, lastActiveAt: 1, pinned: true, ...over })
const state = {
  ...start,
  spaces: [{ ...space, webPanels: [{ id: 'p', url: 'https://panneau.exemple/', title: 'Panneau' }] }],
  folders: [
    { id: 'top', spaceId: space.id, name: 'Haut', collapsed: false },
    { id: 'sub', spaceId: space.id, name: 'Bas', collapsed: true, parentId: 'top' }
  ],
  tabs: [tab('pinned', { folderId: 'sub' }), tab('today', { pinned: false }), tab('secret', { private: true })]
}

describe('duplicating a space', () => {
  it('copies the folders and pinned tabs under new ids, and leaves today and the private tabs', () => {
    const next = reduce(state, { type: 'space/duplicate', id: space.id }, ctx)
    const copy = next.spaces[1]!
    expect(copy.name).toBe(`${space.name} (copie)`)
    expect([copy.profileId, copy.emoji, copy.theme]).toEqual([space.profileId, space.emoji, space.theme])
    expect(copy.webPanels![0]!.id).not.toBe('p')
    expect(next.activeSpaceId).toBe(state.activeSpaceId)
    const folders = next.folders.filter((f) => f.spaceId === copy.id)
    expect(folders.map((f) => f.name)).toEqual(['Haut', 'Bas'])
    expect(folders[1]!.parentId).toBe(folders[0]!.id)
    const tabs = next.tabs.filter((t) => t.spaceId === copy.id)
    expect(tabs.map((t) => [t.url, t.folderId])).toEqual([['https://pinned.exemple/', folders[1]!.id]])
    expect(new Set([...next.tabs, ...next.folders, ...next.spaces].map((item) => item.id)).size).toBe(next.tabs.length + next.folders.length + next.spaces.length)
  })

  it('does nothing for a space that is not there, and is refused on a locked space', () => {
    expect(reduce(state, { type: 'space/duplicate', id: 'none' }, ctx).spaces).toHaveLength(1)
    const action = { type: 'space/duplicate', id: space.id }
    expect(lockRefuses(action, [space.id], space.id)).toBe(true)
    expect(lockRefuses(action, ['another'], space.id)).toBe(false)
  })
})
