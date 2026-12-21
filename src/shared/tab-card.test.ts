import { describe, expect, it } from 'vitest'
import { TAB_CARD, TAB_CARD_ACTIONS, cleanTabCardActions, moveEntry, parseTabCardRequest, parseTabCardRun, parseTabCardSize, tabCardBounds, tabCardSlots } from './tab-card'

describe('the actions of the card', () => {
  it('gives the default to what is no list, keeps an empty list empty, and keeps known actions once each in their order', () => {
    expect(cleanTabCardActions(undefined)).toEqual(['pin', 'sleep', 'copy'])
    expect(cleanTabCardActions('pin')).toEqual(['pin', 'sleep', 'copy'])
    expect(cleanTabCardActions([])).toEqual([])
    expect(cleanTabCardActions(['share', 'close', 'format-disk', 'pin', 'share', 3])).toEqual(['share', 'pin'])
  })

  it('counts fourteen actions, close not being one of them', () => {
    expect(TAB_CARD_ACTIONS).toHaveLength(14)
    expect(TAB_CARD_ACTIONS as readonly string[]).not.toContain('close')
  })

  it('shows up to five, and beyond that four and the rest behind the fifth place', () => {
    expect(tabCardSlots([1, 2, 3, 4, 5])).toEqual({ shown: [1, 2, 3, 4, 5], more: [] })
    expect(tabCardSlots([1, 2, 3, 4, 5, 6])).toEqual({ shown: [1, 2, 3, 4], more: [5, 6] })
  })

  it('moves an entry, and changes nothing for a place outside the list', () => {
    expect(moveEntry(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    expect(moveEntry(['a', 'b'], 0, 2)).toEqual(['a', 'b'])
    expect(moveEntry(['a', 'b'], -1, 0)).toEqual(['a', 'b'])
  })
})

describe('what the surfaces say about the card', () => {
  const request = { tabId: 't1', top: 100, edge: 270, side: 'right' }

  it('takes a request whole, and refuses a wrong tab, number or side', () => {
    expect(parseTabCardRequest({ ...request, extra: 1 })).toEqual(request)
    for (const wrong of [null, 'x', { ...request, tabId: '' }, { ...request, tabId: 'a'.repeat(101) }, { ...request, top: NaN }, { ...request, edge: '270' }, { ...request, edge: 1e9 }, { ...request, side: 'up' }]) expect(parseTabCardRequest(wrong), JSON.stringify(wrong)).toBeNull()
  })

  it('takes the card of a closed folder, and a click that shows one of its tabs by name', () => {
    expect(parseTabCardRequest({ ...request, tabId: 'f1', folder: true })).toEqual({ ...request, tabId: 'f1', folder: true })
    expect(parseTabCardRequest({ ...request, folder: false })).toBeNull()
    expect(parseTabCardRun({ tabId: 'f1', command: 'open', target: 't9' })).toEqual({ tabId: 'f1', command: 'open', anchor: null, target: 't9' })
    // « open » without a tab, a tab without « open », and a tab that is no name are refused.
    for (const wrong of [{ tabId: 'f1', command: 'open' }, { tabId: 'f1', command: 'pin', target: 't9' }, { tabId: 'f1', command: 'open', target: '' }, { tabId: 'f1', command: 'open', target: 9 }]) expect(parseTabCardRun(wrong), JSON.stringify(wrong)).toBeNull()
  })

  it('takes a size in whole CSS pixels within the bounds of a card', () => {
    expect(parseTabCardSize({ width: 280, height: 200 })).toEqual({ width: 280, height: 200 })
    for (const wrong of [null, { width: 280 }, { width: 0, height: 200 }, { width: 280.5, height: 200 }, { width: 281 + 100, height: 200 }, { width: 280, height: TAB_CARD.maxHeight + 1 }]) expect(parseTabCardSize(wrong), JSON.stringify(wrong)).toBeNull()
  })

  it('takes a click on a known command, with or without the box of its button', () => {
    expect(parseTabCardRun({ tabId: 't1', command: 'close' })).toEqual({ tabId: 't1', command: 'close', anchor: null })
    expect(parseTabCardRun({ tabId: 't1', command: 'more', anchor: { x: 1, y: 2, width: 30, height: 30 } })?.anchor).toEqual({ x: 1, y: 2, width: 30, height: 30 })
    for (const wrong of [null, { tabId: 't1', command: 'quit' }, { tabId: 5, command: 'pin' }, { tabId: 't1', command: 'pin', anchor: 'here' }, { tabId: 't1', command: 'pin', anchor: { x: 1, y: 2, width: Infinity, height: 3 } }]) expect(parseTabCardRun(wrong), JSON.stringify(wrong)).toBeNull()
  })
})

describe('where the view of the card goes', () => {
  const window = { width: 1200, height: 800 }
  const size = { width: 280, height: 240 }
  const at = (patch: Partial<Parameters<typeof tabCardBounds>[0]['request']>, k = 1, origin = { x: 0, y: 0 }) => tabCardBounds({ request: { tabId: 't', top: 100, edge: 270, side: 'right', ...patch }, origin, k, size, window })

  it('starts at the edge of a left sidebar and never covers it, level with its row, with the room of the shadow', () => {
    expect(at({})).toEqual({ x: 270, y: 78, width: 300, height: 280 })
  })

  it('ends at the edge of a right sidebar', () => {
    const box = at({ side: 'left', edge: 930 })
    expect(box.x + box.width).toBe(930)
  })

  it('is lifted when it would run off the foot of the window, its bottom edge 6 px above it', () => {
    const box = at({ top: 790 })
    expect(box.y + box.height - TAB_CARD.shadow).toBe(window.height - TAB_CARD.margin)
  })

  it('keeps the card 6 px under the head of the window, the view never starting above it', () => {
    expect(at({ top: -50 })).toEqual({ x: 270, y: 0, width: 300, height: 266 })
  })

  it('follows the zoom of the interface and the place of the floating sidebar', () => {
    expect(at({}, 2)).toEqual({ x: 540, y: 156, width: 600, height: 560 })
    expect(at({}, 1, { x: 5, y: 5 }).x).toBe(275)
  })
})
