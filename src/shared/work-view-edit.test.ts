import { describe, expect, it } from 'vitest'
import { addSite, clampShare, dragPercents, moveItem, wholePercents } from './work-view-edit'

describe('the preview of a work view', () => {
  it('moves only the two panes a divider separates', () => {
    expect(dragPercents([50, 50], 0, 60)).toEqual([60, 40])
    expect(dragPercents([34, 33, 33], 1, 80)).toEqual([34, 46, 20])
  })

  it('leaves no pane under 12 %', () => {
    expect(dragPercents([50, 50], 0, 2)).toEqual([12, 88])
    expect(dragPercents([50, 50], 0, 99)).toEqual([88, 12])
    expect(dragPercents([34, 33, 33], 1, 0)).toEqual([34, 12, 54])
    expect(clampShare(3)).toBe(12)
    expect(clampShare(97)).toBe(88)
    expect(clampShare(60.4)).toBe(60)
  })

  it('says parts that make 100', () => {
    expect(wholePercents([33, 33, 33])).toEqual([33, 34, 33])
    expect(wholePercents([3, 2])).toEqual([60, 40])
  })
})

describe('the sites of a work view', () => {
  it('moves a site to another place, and nowhere outside the list', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b'])
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
    expect(moveItem(['a', 'b'], 1, 2)).toEqual(['a', 'b'])
  })

  it('fills the first empty field, else adds at the end, four at most', () => {
    const sites = (...texts: string[]) => texts.map((text) => ({ text }))
    expect(addSite(sites('a', ''), { text: 'b' })).toEqual(sites('a', 'b'))
    expect(addSite(sites('a', 'b'), { text: 'c' })).toEqual(sites('a', 'b', 'c'))
    expect(addSite(sites('a', 'b', 'c', 'd'), { text: 'e' })).toEqual(sites('a', 'b', 'c', 'd'))
  })
})
