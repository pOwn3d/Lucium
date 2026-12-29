import { describe, expect, it } from 'vitest'
import { createInitialState, reduce } from './sidebar'
import { retiredSettings } from './profile-retire'
import type { SidebarState } from './model'

let n = 0
const ctx = { now: 1, newId: () => `n${++n}` }

describe('handing a profile over before it is deleted', () => {
  // Guard: the favourites and the work views of a deleted profile are pruned; handed over first, they stay.
  it('keeps the favourites and the work views of the profile with the spaces', () => {
    const base = createInitialState(ctx)
    const state: SidebarState = {
      ...base,
      spaces: base.spaces.map((space) => ({ ...space, profileId: 'work' })),
      favorites: [{ id: 'f', url: 'https://intranet.example/', title: 'Intranet', profileId: 'work' }],
      workViews: [{ id: 'v', name: 'Vue', profileId: 'work', sites: [] } as unknown as SidebarState['workViews'][number]],
      settings: { ...base.settings, profileNames: { work: 'Travail' } }
    }
    const moved = reduce(state, { type: 'profile/hand-over', id: 'work', into: 'default' }, ctx)
    const after = reduce(moved, { type: 'settings/update', patch: retiredSettings(moved.settings, 'work') }, ctx)
    expect(after.spaces.every((space) => space.profileId === 'default')).toBe(true)
    expect(after.favorites.map((favorite) => [favorite.id, favorite.profileId])).toEqual([['f', 'default']])
    expect(after.workViews.map((view) => view.profileId)).toEqual(['default'])
  })

  // Guard: without the pruning, the addresses learnt in a profile nobody lists any more stay in the state file.
  it('drops the addresses the command bar learnt in a profile that only its spaces kept known', () => {
    const base = createInitialState(ctx)
    const state: SidebarState = { ...base, spaces: base.spaces.map((space) => ({ ...space, profileId: 'work' })), commandBarUsage: { default: { 'url:https://a.example/': 1 }, work: { 'url:https://b.example/': 2 } } }
    expect(reduce(state, { type: 'profile/hand-over', id: 'work', into: 'default' }, ctx).commandBarUsage).toEqual({ default: { 'url:https://a.example/': 1 } })
  })

  it('hands nothing over from the default profile', () => {
    const base = createInitialState(ctx)
    expect(reduce(base, { type: 'profile/hand-over', id: 'default', into: 'work' }, ctx)).toBe(base)
  })
})
