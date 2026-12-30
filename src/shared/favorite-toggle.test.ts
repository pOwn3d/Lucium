import { describe, expect, it } from 'vitest'
import { actionToDispatch } from './command-bar'
import { libraryActions } from './command-bar-sources'
import { canBeFavorite, favoriteToggle } from './favorite-scope'
import type { SidebarState } from './model'
import { menuKey } from './menu-state'
import { createInitialState, reduce } from './sidebar'

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const open = (url: string, over = {}): SidebarState => {
  const state = reduce(createInitialState(ctx), { type: 'tab/open', url }, ctx)
  return { ...state, tabs: state.tabs.map((tab) => ({ ...tab, title: 'A', ...over })) }
}

describe('« Ajouter aux favoris » and « Retirer des favoris »', () => {
  it('adds the page to the profile of its space, then takes it away', () => {
    const state = open('https://a.example/')
    const kept = reduce(state, favoriteToggle(state, state.tabs[0]!), ctx)
    expect(kept.favorites.map(({ url, title }) => [url, title])).toEqual([['https://a.example/', 'A']])
    expect(reduce(kept, favoriteToggle(kept, kept.tabs[0]!), ctx).favorites).toEqual([])
  })

  it('is for a web page only, and writes no address of a private tab', () => {
    expect(canBeFavorite({ url: 'https://a.example/' })).toBe(true)
    for (const tab of [undefined, { url: 'https://a.example/', private: true as const }, { url: 'lucium://aide/' }, { url: 'file:///x.html' }]) expect(canBeFavorite(tab), JSON.stringify(tab)).toBe(false)
  })

  it('is a command of the bar, under the name of what it does now', () => {
    const state = open('https://a.example/')
    const offered = (from: SidebarState): string | undefined => libraryActions(from, false).find((one) => one.id === 'action:favorite-toggle')?.label
    expect(offered(state)).toBe('Ajouter aux favoris')
    expect(offered(reduce(state, actionToDispatch('favorite-toggle', state)!, ctx))).toBe('Retirer des favoris')
    const secret = open('https://a.example/', { private: true })
    expect([offered(secret), actionToDispatch('favorite-toggle', secret)]).toEqual([undefined, null])
  })

  it('rebuilds the menu bar, whose entry changes its name', () => {
    const state = open('https://a.example/')
    expect(menuKey(reduce(state, favoriteToggle(state, state.tabs[0]!), ctx), [])).not.toBe(menuKey(state, []))
  })
})
