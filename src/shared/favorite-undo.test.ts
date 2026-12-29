import { describe, expect, it } from 'vitest'
import { favoriteAddedUndo, favoriteRemovedUndo } from './favorite-undo'
import { interfaceMayDispatch } from './ipc-policy'
import { createInitialState, reduce } from './sidebar'

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }

describe('a favourite removed by mistake', () => {
  const start = ['a', 'b', 'c'].reduce((s, name) => reduce(s, { type: 'favorite/add', url: `https://${name}.example/`, title: name }, ctx), createInitialState(ctx))
  const id = start.favorites[1]!.id

  it('comes back where it was from the notice', () => {
    const action = { type: 'favorite/remove', id } as const
    const removed = reduce(start, action, ctx)
    const offered = favoriteRemovedUndo(start, removed, action)!
    expect(offered.notice).toContain('b')
    expect(reduce(removed, offered.undo, ctx).favorites).toEqual(start.favorites)
    // A second « Annuler » adds no double.
    expect(reduce(start, offered.undo, ctx)).toBe(start)
  })

  it('offers nothing when nothing went', () => {
    expect(favoriteRemovedUndo(start, start, { type: 'favorite/remove', id })).toBeUndefined()
  })

  it('is the main process’ alone: the interface cannot hand a tile of its own making to the state', () => {
    expect(interfaceMayDispatch({ type: 'favorite/restore', favorite: {}, index: 0 }, [])).toBe(false)
  })
})

describe('a profile handed over to another', () => {
  it('keeps one tile for a page both had as a favourite', () => {
    let state = reduce(createInitialState(ctx), { type: 'favorite/add', url: 'https://a.example/', title: 'a' }, ctx)
    state = { ...state, favorites: [...state.favorites, { ...state.favorites[0]!, id: 'other', profileId: 'work' }, { ...state.favorites[0]!, id: 'own', url: 'https://b.example/', profileId: 'work' }] }
    const after = reduce(state, { type: 'profile/hand-over', id: 'work', into: 'default' }, ctx)
    expect(after.favorites.map((f) => [f.url, f.profileId])).toEqual([['https://a.example/', 'default'], ['https://b.example/', 'default']])
  })
})

describe('a favourite that was added', () => {
  const start = createInitialState(ctx)
  const add = { type: 'favorite/add', url: 'https://a.example/', title: 'a' } as const

  it('says so, and « Annuler » takes that one away', () => {
    const after = reduce(start, add, ctx)
    const offered = favoriteAddedUndo(start, after, add)!
    expect(offered.notice).toBe('Ajouté aux favoris')
    expect(reduce(after, offered.undo, ctx).favorites).toEqual([])
  })

  it('says nothing for a page that was one already, nor for a tile dropped under the eyes', () => {
    const after = reduce(start, add, ctx)
    expect(favoriteAddedUndo(after, reduce(after, add, ctx), add)).toBeUndefined()
    const dropped = { ...add, toIndex: 0 }
    expect(favoriteAddedUndo(start, reduce(start, dropped, ctx), dropped)).toBeUndefined()
  })
})
