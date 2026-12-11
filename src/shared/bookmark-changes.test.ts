// What `chrome.bookmarks` says of the passage from one tree to another.

import { describe, expect, it } from 'vitest'
import { bookmarkChanges, type BookmarkNode } from './extension-data'

/** A tree written as names: `['a', ['f', ['b']]]` is `a` then a folder `f` holding `b`. */
type Written = string | [string, Written[]]
function tree(written: Written[]): BookmarkNode {
  const node = (item: Written, parentId: string, index: number): BookmarkNode => {
    const [id, children] = typeof item === 'string' ? [item, undefined] : item
    return { id, parentId, index, title: id, ...(children ? { children: children.map((child, at) => node(child, id, at)) } : {}) }
  }
  return { id: '0', title: '', children: written.map((item, at) => node(item, '0', at)) }
}

const said = (before: Written[], after: Written[]) => bookmarkChanges(tree(before), tree(after)).map(({ event, args }) => [event, args[0]])

describe('bookmarkChanges', () => {
  it('calls no move what only shifted because something came or went', () => {
    expect(said(['a', 'b'], ['n', 'a', 'b'])).toEqual([['onCreated', 'n']])
    expect(said(['a', 'b', 'c'], ['b', 'c'])).toEqual([['onRemoved', 'a']])
    expect(said(['a'], ['a'])).toEqual([])
  })

  it('tells a folder that goes once, and one that comes before what it holds', () => {
    expect(said([['f', ['a', 'b']]], [])).toEqual([['onRemoved', 'f']])
    expect(said([], [['f', ['a']]])).toEqual([['onCreated', 'f'], ['onCreated', 'a']])
  })

  it('tells a reordering and a change of folder, with the old and the new place', () => {
    expect(bookmarkChanges(tree(['a', 'b', 'c']), tree(['c', 'a', 'b']))).toEqual([{ event: 'onMoved', args: ['c', { parentId: '0', index: 0, oldParentId: '0', oldIndex: 2 }] }])
    expect(bookmarkChanges(tree([['f', []], 'a']), tree([['f', ['a']]]))).toEqual([{ event: 'onMoved', args: ['a', { parentId: 'f', index: 0, oldParentId: '0', oldIndex: 1 }] }])
  })
})
