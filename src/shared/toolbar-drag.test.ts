import { describe, expect, it } from 'vitest'
import { dropTarget, placeSlot, slotPlace, stepSlot, type BarGeometry, type Box } from './toolbar-drag'
import { defaultToolbarLayout, type ToolbarButton } from './toolbar-layout'

const box = (left: number, width: number): Box => ({ left, right: left + width, top: 0, bottom: 40 })
const geometry: BarGeometry = {
  bar: box(0, 500),
  slots: [{ slot: 'nav', box: box(0, 30) }, { slot: 'address', box: box(100, 300) }, { slot: 'downloads', box: box(420, 28) }],
  fixed: [box(0, 30), box(100, 300)],
  palette: { left: 0, right: 500, top: 50, bottom: 70 }
}

describe('where a dragged button would land', () => {
  it('opens a place before the first neighbour whose middle is after the pointer', () => {
    expect(dropTarget(geometry, 60, 20)).toEqual({ kind: 'place', before: 'address' })
    expect(dropTarget(geometry, 410, 20)).toEqual({ kind: 'place', before: 'downloads' })
    expect(dropTarget(geometry, 480, 20)).toEqual({ kind: 'place', before: null })
  })

  it('opens none over what is fixed', () => {
    expect(dropTarget(geometry, 200, 20)).toEqual({ kind: 'forbidden' })
  })

  it('takes away past 40 px of the bar, or on the palette', () => {
    expect(dropTarget({ ...geometry, palette: undefined }, 60, 80)).toEqual({ kind: 'place', before: 'address' })
    expect(dropTarget({ ...geometry, palette: undefined }, 60, 81)).toEqual({ kind: 'remove' })
    expect(dropTarget(geometry, 60, 60)).toEqual({ kind: 'remove' })
  })
})

describe('the order after a drop or an arrow', () => {
  const layout = { ...defaultToolbarLayout(), hidden: ['capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] as ToolbarButton[] }

  it('puts the button there and shows it again, and leaves a fixed slot alone', () => {
    expect(placeSlot({ ...layout, hidden: ['downloads', ...layout.hidden] }, 'downloads', 'address')).toEqual({ order: ['nav', 'reload', 'purge', 'downloads', 'address', 'extensions', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'], hidden: ['capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] })
    expect(placeSlot(layout, 'reload', null).order).toEqual(['nav', 'purge', 'address', 'downloads', 'extensions', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share', 'reload'])
    expect(placeSlot(layout, 'address', 'nav')).toBe(layout)
    expect(stepSlot(layout, 'nav', 1)).toBe(layout)
  })

  it('steps over a hidden button, so that every arrow shows', () => {
    expect(stepSlot({ ...layout, hidden: ['downloads', ...layout.hidden] }, 'extensions', -1).order).toEqual(['nav', 'reload', 'purge', 'extensions', 'address', 'downloads', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'])
    expect(stepSlot(layout, 'reload', 1).order).toEqual(['nav', 'purge', 'reload', 'address', 'downloads', 'extensions', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'])
    expect(stepSlot(layout, 'extensions', 1)).toBe(layout)
  })

  it('counts the positions among the movable buttons shown, and names what stands before', () => {
    expect(slotPlace(layout, 'downloads')).toEqual({ position: 3, total: 4, after: 'address' })
    expect(slotPlace({ ...layout, hidden: ['reload', ...layout.hidden] }, 'downloads')).toEqual({ position: 2, total: 3, after: 'address' })
  })
})
