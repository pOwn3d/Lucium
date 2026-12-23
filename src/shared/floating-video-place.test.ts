import { describe, expect, it } from 'vitest'
import { cleanFloatingPlace } from './floating-video-place'

describe('cleanFloatingPlace', () => {
  it('keeps a rectangle, rounded, on a screen left of the main one included', () => {
    expect(cleanFloatingPlace({ x: -1280.4, y: 25, width: 480, height: 270.2, extra: 1 })).toEqual({ x: -1280, y: 25, width: 480, height: 270 })
  })

  it('gives nothing for what is not a place', () => {
    const good = { x: 1, y: 2, width: 480, height: 270 }
    for (const raw of [undefined, null, 1, 'x', [], [1, 2, 3, 4], {}, { ...good, x: Number.NaN }, { ...good, y: Infinity }, { ...good, width: 0 }, { ...good, height: -1 }, { ...good, width: 0.4 }, { ...good, x: '1' }, { ...good, x: 1e9 }, { x: 1, y: 2, width: 3 }]) {
      expect(cleanFloatingPlace(raw), JSON.stringify(raw)).toBeNull()
    }
  })
})
