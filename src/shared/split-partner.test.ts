import { describe, expect, it } from 'vitest'
import type { SidebarState } from './model'
import { activeTab, createInitialState, reduce, splitFor, type Action } from './sidebar'
import { splitPartnerFor } from './split-partner'

/** A window run by the real reducer: the first tab on screen. */
function window_() {
  let n = 0
  const ctx = { now: 0, newId: () => `id-${n++}` }
  let state: SidebarState = createInitialState(ctx)
  const run = (action: Action): void => {
    state = reduce(state, action, ctx)
  }
  const open = (url: string, extra: Partial<Extract<Action, { type: 'tab/open' }>> = {}): string => {
    run({ type: 'tab/open', url, background: true, ...extra } as Action)
    return state.tabs.at(-1)!.id
  }
  run({ type: 'tab/open', url: 'https://on-screen.example/' })
  return { run, open, state: () => state, onScreen: () => activeTab(state)!.id }
}

describe('the right pane picked among the open tabs', () => {
  it('pairs a plain tab of this space as it is', () => {
    const w = window_()
    const plain = w.open('https://plain.example/')
    const how = splitPartnerFor(w.state(), w.onScreen(), plain)
    expect(how).toEqual({ how: 'pair', tabId: plain })
    w.run({ type: 'split/create', tabId: w.onScreen(), withTabId: plain })
    expect(splitFor(w.state(), plain)?.tabIds).toEqual([w.onScreen(), plain])
  })

  it('opens a copy of a pinned tab, which the original stays pinned', () => {
    const w = window_()
    const pinned = w.open('https://homeassistant.local:8123/')
    w.run({ type: 'tab/pin', id: pinned })
    expect(splitPartnerFor(w.state(), w.onScreen(), pinned)).toEqual({ how: 'copy', url: 'https://homeassistant.local:8123/' })
  })

  it('opens a copy of a tab of another space', () => {
    const w = window_()
    const first = w.state().activeSpaceId
    const elsewhere = w.open('https://school.example/login')
    w.run({ type: 'space/create', name: 'Other', emoji: 'x', hue: 10 })
    w.run({ type: 'tab/move-to-space', id: elsewhere, spaceId: first })
    w.run({ type: 'tab/open', url: 'https://on-the-new-space.example/' })
    expect(w.state().tabs.find((t) => t.id === elsewhere)!.spaceId).not.toBe(activeTab(w.state())!.spaceId)
    // The reducer alone refuses it, silently: this is what the copy is for.
    const refused = reduce(w.state(), { type: 'split/create', tabId: w.onScreen(), withTabId: elsewhere }, { now: 1, newId: () => 'x' })
    expect(refused.splits).toEqual([])
    expect(splitPartnerFor(w.state(), w.onScreen(), elsewhere)).toEqual({ how: 'copy', url: 'https://school.example/login' })
  })

  it('opens a copy of a tab that already belongs to another split view, and ⌘↩ copies a plain one too', () => {
    const w = window_()
    const a = w.open('https://a.example/')
    const b = w.open('https://b.example/')
    w.run({ type: 'split/create', tabId: a, withTabId: b })
    w.run({ type: 'tab/select', id: w.state().tabs[0]!.id })
    expect(splitPartnerFor(w.state(), w.onScreen(), a)).toEqual({ how: 'copy', url: 'https://a.example/' })
    const plain = w.open('https://plain.example/')
    expect(splitPartnerFor(w.state(), w.onScreen(), plain, true)).toEqual({ how: 'copy', url: 'https://plain.example/' })
  })

  it('opens a copy of a private tab (the main process keeps it private) and says none for a pinned page with no address', () => {
    const w = window_()
    const secret = w.open('https://secret.example/', { private: true })
    expect(splitPartnerFor(w.state(), w.onScreen(), secret)).toEqual({ how: 'copy', url: 'https://secret.example/' })
    const blank = w.open('view-source:https://a.example/')
    w.run({ type: 'tab/pin', id: blank })
    expect(splitPartnerFor(w.state(), w.onScreen(), blank)).toEqual({ how: 'none' })
    expect(splitPartnerFor(w.state(), w.onScreen(), 'gone')).toEqual({ how: 'none' })
  })
})
