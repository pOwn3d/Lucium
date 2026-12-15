// The commands of the bar that have no object in a private window are not offered there (SPEC § 20.6): no new space, no Today to empty, no space to edit, no theme.

import { describe, expect, it } from 'vitest'
import { rankCandidates } from './command-bar'
import { createInitialState, reduce, type Ctx } from './sidebar'

let n = 0
const ctx: Ctx = { now: 1, newId: () => `id${++n}` }
const state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://exemple.org/' }, ctx)
const actionsOf = (privateWindow: boolean): string[] => rankCandidates('', state, [], [], [], { private: privateWindow, platform: 'darwin' }).flatMap((c) => (c.kind === 'action' ? [c.action] : []))
const namedActions = (query: string, privateWindow: boolean): string[] => rankCandidates(query, state, [], [], [], { private: privateWindow }).flatMap((c) => (c.kind === 'action' ? [c.action] : []))

describe('the commands of the bar in a private window', () => {
  it('leave out the new space, the emptying of Today, the edit of the space and of its theme', () => {
    const inPrivate = actionsOf(true)
    for (const action of ['new-space', 'clear-today', 'edit-space', 'edit-theme']) expect(inPrivate, action).not.toContain(action)
    expect(inPrivate).toEqual(expect.arrayContaining(['settings', 'find', 'capture']))
  })

  it('keep them in a normal window', () => {
    const normal = actionsOf(false)
    for (const action of ['new-space', 'clear-today', 'edit-space', 'edit-theme']) expect(normal, action).toContain(action)
  })

  it('leave them out when they are asked for by name too, not only in the list that opens with the bar', () => {
    expect(namedActions('nouvel espace', true)).not.toContain('new-space')
    expect(namedActions('vider les onglets', true)).not.toContain('clear-today')
    expect(namedActions('nouvel espace', false)).toContain('new-space')
  })
})
