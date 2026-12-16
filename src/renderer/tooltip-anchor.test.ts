// Where the capsule of a control is asked for (mock-up W01): centred under it, or beside it for a tile of the collapsed sidebar. Never over the control
// itself, whatever the height of the pointer in it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TOOLTIP, type TooltipRequest } from '@shared/ipc'

const shown = vi.hoisted(() => ({ requests: [] as Array<unknown> }))
vi.mock('./api', () => ({ api: () => ({ tooltip: (request: unknown) => void shown.requests.push(request) }) }))

import { hideTooltip, tipPoint, tipProps } from './tooltip'

/** A control of this width, from x 20, its bottom edge at y 136 (36 px tall). */
const box = (width: number) => ({ left: 20, right: 20 + width, top: 100, bottom: 136 })

/** Rests the pointer at (x, y) on the control and gives back what is asked for. */
function restOn(width: number, x: number, y: number, side?: 'left' | 'right'): TooltipRequest {
  const props = tipProps('Une ligne', undefined, undefined, side)
  props.onMouseEnter({ clientX: x, clientY: y, currentTarget: { getBoundingClientRect: () => box(width) } } as never)
  vi.advanceTimersByTime(TOOLTIP.delayMs)
  return shown.requests.at(-1) as TooltipRequest
}

let clock = Date.now()
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime((clock += 60_000))
  shown.requests.length = 0
})
afterEach(() => {
  hideTooltip()
  vi.useRealTimers()
})

describe('where the capsule of a control opens', () => {
  it('is centred under the control, wide or narrow, wherever the pointer rests in it', () => {
    for (const [width, middle] of [[28, 34], [300, 170]] as const) {
      for (const y of [101, 135]) {
        expect(restOn(width, 25, y)).toEqual({ text: 'Une ligne', x: middle, y: 136, side: 'under', top: 100 })
        hideTooltip()
      }
    }
  })

  it('is beside a tile of the collapsed sidebar, at the middle of its height, on the side of the page', () => {
    expect(restOn(32, 25, 101, 'right')).toEqual({ text: 'Une ligne', x: 52, y: 118, side: 'right' })
    hideTooltip()
    expect(restOn(32, 25, 101, 'left')).toEqual({ text: 'Une ligne', x: 20, y: 118, side: 'left' })
  })

  it('stays at the pointer when there is no box to measure', () => {
    expect(tipPoint({ x: 7, y: 8 }, null)).toEqual({ x: 7, y: 8 })
  })
})
