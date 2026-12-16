// Where the menu of a menu button goes: always whole in the window, whatever box its button sits in.

import { describe, expect, it } from 'vitest'
import { menuPlacement } from './ui-logic'

const view = { width: 1000, height: 700 }
const size = { width: 200, height: 180 }

describe('menuPlacement', () => {
  it('goes under the button from its left edge', () => {
    expect(menuPlacement({ left: 100, right: 132, top: 100, bottom: 128 }, view, size)).toEqual({ left: 100, top: 132, maxHeight: 560 })
  })

  it('goes over a button at the bottom of the window, and stays under one with room', () => {
    expect(menuPlacement({ left: 100, right: 132, top: 640, bottom: 668 }, view, size).top).toBe(456)
    expect(menuPlacement({ left: 100, right: 132, top: 300, bottom: 328 }, view, size, { above: true }).top).toBe(116)
  })

  it('ends at the button when it would leave the window', () => {
    expect(menuPlacement({ left: 950, right: 982, top: 100, bottom: 128 }, view, size).left).toBe(782)
  })

  it('takes the height there is in a short window, on the larger side', () => {
    expect(menuPlacement({ left: 10, right: 40, top: 60, bottom: 90 }, { width: 400, height: 200 }, size)).toEqual({ left: 10, top: 94, maxHeight: 98 })
  })
})
