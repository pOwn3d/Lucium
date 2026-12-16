// @vitest-environment happy-dom
// ⌥↑ / ⌥↓ on a focused favourite tile, in the full sidebar and in the docked column: the tile moves one place and keeps the focus.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { useFavoriteMoveKeys } from './favorite-move'
import { mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ dispatched: [] as unknown[] }))
vi.mock('./api', () => ({ api: () => ({ dispatch: (action: unknown) => (holder.dispatched.push(action), Promise.resolve()) }) }))

let redraw: (ids: string[]) => void = () => undefined
function Tiles({ ids }: { ids: string[] }) {
  const moveKey = useFavoriteMoveKeys(ids)
  return createElement('div', null, ids.map((id) => createElement('button', { key: id, 'data-id': id, onKeyDown: (event) => void moveKey(event as never, id) }, id)))
}

let mounted: Mounted | null = null
beforeEach(() => {
  setLanguage('fr')
  holder.dispatched = []
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

function draw(ids: string[]): (id: string) => HTMLButtonElement {
  mounted = mount(createElement(Tiles, { ids }))
  const { container } = mounted
  redraw = (next) => mounted!.rerender(createElement(Tiles, { ids: next }))
  return (id) => container.querySelector<HTMLButtonElement>(`[data-id="${id}"]`)!
}
const press = (tile: HTMLElement, key: string, modifiers: KeyboardEventInit = { altKey: true }): boolean => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers })
  act(() => void tile.dispatchEvent(event))
  return event.defaultPrevented
}

describe('the keys that move a favourite tile', () => {
  it('asks for one place up or down, and takes the press', () => {
    const tile = draw(['a', 'b', 'c'])
    expect(press(tile('b'), 'ArrowUp')).toBe(true)
    expect(press(tile('b'), 'ArrowDown')).toBe(true)
    expect(holder.dispatched).toEqual([{ type: 'favorite/move', id: 'b', direction: -1 }, { type: 'favorite/move', id: 'b', direction: 1 }])
  })

  it('leaves every other press alone', () => {
    const tile = draw(['a', 'b'])
    for (const modifiers of [{}, { altKey: true, metaKey: true }, { altKey: true, ctrlKey: true }, { altKey: true, shiftKey: true }]) expect(press(tile('a'), 'ArrowDown', modifiers)).toBe(false)
    expect(press(tile('a'), 'ArrowLeft')).toBe(false)
    expect(holder.dispatched).toEqual([])
  })

  it('gives the focus back to the moved tile once the new order is drawn', () => {
    const tile = draw(['a', 'b'])
    press(tile('a'), 'ArrowDown')
    // What a browser does to a node that is moved.
    tile('a').blur()
    redraw(['b', 'a'])
    expect(document.activeElement).toBe(tile('a'))
  })
})
