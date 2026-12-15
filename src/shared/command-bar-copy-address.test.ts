// « Copier l'adresse » in the command bar: found by its name, it carries the address of the tab on screen, and it is absent when there is none to copy.

import { describe, expect, it } from 'vitest'
import { rankCandidates } from './command-bar'
import { createInitialState, reduce, type Ctx } from './sidebar'
import type { SidebarState } from './model'

let n = 0
const ctx: Ctx = { now: 1, newId: () => `id${++n}` }
const withTab = (url: string): SidebarState => reduce(createInitialState(ctx), { type: 'tab/open', url }, ctx)
const copyLine = (state: SidebarState, query = 'copier l’adresse') =>
  rankCandidates(query, state, [], [], [], { platform: 'darwin' }).find((c) => c.kind === 'action' && c.action === 'copy-address')

describe('« Copier l’adresse » in the command bar', () => {
  it('is found by its name and carries the address of the active tab and the shortcut of the copy', () => {
    const line = copyLine(withTab('https://exemple.org/page'))
    expect(line).toMatchObject({ kind: 'action', url: 'https://exemple.org/page', detail: '', keys: '⇧⌘C' })
  })

  it('is absent for a blank tab', () => {
    expect(copyLine(withTab('about:blank'))).toBeUndefined()
  })
})
