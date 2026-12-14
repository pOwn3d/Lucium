import { describe, expect, it } from 'vitest'
import { sidebarRanks, tabMoves } from './tab-order'

const tab = (id: string, spaceId: string, over: object = {}) => ({ id, spaceId, pinned: false, ...over })

describe('sidebarRanks', () => {
  it('follows the sidebar, space after space, pinned rows first', () => {
    const tabs = [tab('b1', 'b'), tab('a1', 'a'), tab('a2', 'a', { pinned: true }), tab('a3', 'a')]
    const ranks = sidebarRanks({ tabs, folders: [], spaces: [{ id: 'a' }, { id: 'b' }] } as never)
    expect([...ranks.keys()]).toEqual(['a2', 'a1', 'a3', 'b1'])
  })
})

/** Applies the moves one after the other, as an extension that follows `tabs.onMoved` does. */
function replay(before: number[], after: number[]): number[] {
  const list = before.filter((id) => after.includes(id))
  after.forEach((id, index) => {
    if (!before.includes(id)) list.splice(index, 0, id)
  })
  for (const { tabId, fromIndex, toIndex } of tabMoves(before, after)) {
    expect(list[fromIndex]).toBe(tabId)
    list.splice(fromIndex, 1)
    list.splice(toIndex, 0, tabId)
  }
  return list
}

describe('tabMoves', () => {
  it('tells one move for one tab dragged, whichever way', () => {
    expect(tabMoves([1, 2, 3, 4], [4, 1, 2, 3])).toEqual([{ tabId: 4, fromIndex: 3, toIndex: 0 }])
    expect(tabMoves([1, 2, 3, 4], [2, 3, 4, 1])).toEqual([{ tabId: 1, fromIndex: 0, toIndex: 3 }])
  })

  it('tells nothing for a tab that came or went', () => {
    expect(tabMoves([1, 2, 3], [1, 3])).toEqual([])
    expect(tabMoves([1, 3], [1, 2, 3])).toEqual([])
    expect(tabMoves([], [3, 1, 2])).toEqual([])
  })

  it('leads from any order to any other', () => {
    for (const after of [[3, 1, 2, 5, 4], [5, 4, 3, 2, 1], [2, 4, 9, 1], [1, 2, 3, 4, 5]]) expect(replay([1, 2, 3, 4, 5], after)).toEqual(after)
  })
})
