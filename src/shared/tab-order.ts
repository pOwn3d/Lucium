// The order of the tabs an extension reads (`tab.index`, `tabs.onMoved`): the one of the sidebar. Pure rules; the engine applies them to the
// tabs of a profile, window by window (engine/ece-router.ts, keepTabOrder).

import type { SidebarState } from './model'
import { isListedTab } from './model'
import { sidebarOrder } from './sidebar-selectors'

/** The place of every tab, by id: the pages of the favourites (their grid is on top), then each space in turn, row by row as the sidebar lists them. */
export function sidebarRanks(state: Pick<SidebarState, 'tabs' | 'folders' | 'spaces'>): Map<string, number> {
  const ordered = [...state.tabs.filter((tab) => !isListedTab(tab)), ...state.spaces.flatMap((space) => sidebarOrder(state, space.id))]
  return new Map(ordered.map((tab, index) => [tab.id, index]))
}

export interface TabMove {
  tabId: number
  fromIndex: number
  toIndex: number
}

/** The positions in `values` of one longest increasing run, which need not be contiguous: what stays where it is. */
function longestRising(values: readonly number[]): Set<number> {
  const tails: number[] = []
  const before: number[] = []
  values.forEach((value, at) => {
    let low = 0
    let high = tails.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (values[tails[middle]!]! < value) low = middle + 1
      else high = middle
    }
    before[at] = low > 0 ? tails[low - 1]! : -1
    tails[low] = at
  })
  const kept = new Set<number>()
  for (let at = tails.length > 0 ? tails[tails.length - 1]! : -1; at >= 0; at = before[at]!) kept.add(at)
  return kept
}

/**
 * The moves that turn the order `before` into the order `after`, as few as can be, one after the other as the platform tells them. A tab that
 * came or went is not a move (`tabs.onCreated`, `onRemoved`).
 */
export function tabMoves(before: readonly number[], after: readonly number[]): TabMove[] {
  const present = new Set(after)
  const known = new Set(before)
  const working = before.filter((id) => present.has(id))
  after.forEach((id, index) => {
    if (!known.has(id)) working.splice(index, 0, id)
  })
  const place = new Map(after.map((id, index) => [id, index]))
  const kept = longestRising(working.map((id) => place.get(id)!))
  const staying = new Set(working.filter((_id, at) => kept.has(at)))
  const moves: TabMove[] = []
  after.forEach((id, index) => {
    if (staying.has(id)) return
    const fromIndex = working.indexOf(id)
    working.splice(fromIndex, 1)
    const toIndex = index === 0 ? 0 : working.indexOf(after[index - 1]!) + 1
    working.splice(toIndex, 0, id)
    if (fromIndex !== toIndex) moves.push({ tabId: id, fromIndex, toIndex })
  })
  return moves
}
