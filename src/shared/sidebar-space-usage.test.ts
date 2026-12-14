import { describe, expect, it } from 'vitest'
import { createInitialState, reduce, type Ctx } from './sidebar'

describe('a space that changes profile', () => {
  it('takes with it the ranking of a profile no space uses any more', () => {
    let n = 0
    const ctx: Ctx = { now: 1, newId: () => `id-${++n}` }
    const start = createInitialState(ctx)
    const id = start.spaces[0]!.id
    const moved = reduce(start, { type: 'space/update', id, patch: { profileId: 'perso' } }, ctx)
    const ranked = { ...moved, commandBarUsage: { perso: { 'url:https://a.example/': 1 } } }
    expect(reduce(ranked, { type: 'space/update', id, patch: { profileId: 'default' } }, ctx).commandBarUsage).toEqual({})
    expect(reduce(ranked, { type: 'space/update', id, patch: { name: 'x' } }, ctx).commandBarUsage).toBe(ranked.commandBarUsage)
  })
})
