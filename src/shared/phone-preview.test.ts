import { describe, expect, it } from 'vitest'
import { phoneBounds } from './phone-preview'

const PANE = { x: 240, y: 50, width: 1000, height: 900 }

describe('the room of a page in the mobile preview', () => {
  it('is a phone of 390 × 844 in the middle of the pane', () => {
    expect(phoneBounds(PANE, 1)).toEqual({ x: 545, y: 78, width: 390, height: 844 })
  })

  // A page zoomed in reads fewer CSS pixels in the same room: without the factor, 390 points at 125 % are a 312 px phone.
  it('grows with the zoom of the page, so that the page still reads 390 CSS pixels', () => {
    expect(phoneBounds(PANE, 1.25)).toEqual({ x: 496, y: 50, width: 488, height: 900 })
    expect(phoneBounds(PANE, 0.5)).toEqual({ x: 642, y: 289, width: 195, height: 422 })
  })

  it('is cut to a pane smaller than a phone, never out of it', () => {
    expect(phoneBounds({ x: 10, y: 20, width: 300, height: 400 }, 1)).toEqual({ x: 10, y: 20, width: 300, height: 400 })
  })
})
