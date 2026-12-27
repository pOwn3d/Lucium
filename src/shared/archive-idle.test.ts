// The automatic archive (`archive/sweep`): the delay runs from the moment a tab left the screen, and a tab the user set apart stays.

import { describe, expect, it } from 'vitest'
import { createInitialState, parseSavedState, reduce, type Action, type Ctx } from './sidebar'
import type { SidebarState, TabItem } from './model'

const HOUR = 3_600_000

function rig() {
  let n = 0
  const ctx: Ctx = { now: 1_000, newId: () => `t${++n}` }
  let state: SidebarState = createInitialState(ctx)
  const run = (action: Action, at: number): void => {
    state = reduce(state, action, { ...ctx, now: at })
  }
  const open = (url: string, at = 1_000): string => {
    run({ type: 'tab/open', url }, at)
    return state.tabs.at(-1)!.id
  }
  const patch = (id: string, fields: Partial<TabItem>): void => {
    state = { ...state, tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, ...fields } : tab)) }
  }
  return { run, open, patch, ids: () => state.tabs.map((tab) => tab.id), state: () => state }
}

describe('the delay of the automatic archive', () => {
  it('runs from the moment the tab was left, not from the moment it was selected', () => {
    const r = rig()
    const other = r.open('https://b.example/')
    const draft = r.open('https://a.example/')
    // Selected since yesterday evening; another tab is opened in the morning.
    r.run({ type: 'tab/select', id: other }, 1_000 + 15 * HOUR)
    r.run({ type: 'archive/sweep' }, 1_000 + 15 * HOUR + 60_000)
    expect(r.ids()).toContain(draft)
    r.run({ type: 'archive/sweep' }, 1_000 + 28 * HOUR)
    expect(r.ids()).not.toContain(draft)
  })

  it('leaves a tab kept awake and a tab that reloads itself', () => {
    const r = rig()
    const kept = r.open('https://a.example/')
    const reloading = r.open('https://b.example/')
    const plain = r.open('https://c.example/')
    r.open('https://d.example/')
    r.patch(kept, { keepAwake: true })
    r.patch(reloading, { autoReload: { seconds: 60 } as TabItem['autoReload'] })
    r.run({ type: 'archive/sweep' }, 1_000 + 24 * HOUR)
    expect(r.ids()).toEqual(expect.arrayContaining([kept, reloading]))
    expect(r.ids()).not.toContain(plain)
  })

  it('archives only the tabs the pass of the shell cleared, when it names them', () => {
    const r = rig()
    const busy = r.open('https://a.example/')
    const clear = r.open('https://b.example/')
    r.open('https://c.example/')
    r.run({ type: 'archive/sweep', only: [clear] }, 1_000 + 24 * HOUR)
    expect(r.ids()).toContain(busy)
    expect(r.ids()).not.toContain(clear)
  })
})

describe('the date a tab was left', () => {
  it('is kept in the saved state, so that a restart does not archive a tab just left', () => {
    const r = rig()
    const draft = r.open('https://a.example/')
    r.open('https://b.example/', 1_000 + 15 * HOUR)
    const read = parseSavedState(JSON.stringify(r.state()))
    expect(read.tabs.find((tab) => tab.id === draft)?.leftAt).toBe(1_000 + 15 * HOUR)
  })
})
