import { describe, expect, it } from 'vitest'
import { CAPTURE_BAND_MAX_HEIGHT, CAPTURE_MAX_HEIGHT, CAPTURE_MAX_PIXELS, CAPTURE_MAX_WIDTH, captureMaxHeight, planCapture } from './capture-bands'

describe('the strips of a full-page capture', () => {
  it('takes a usual page in one strip', () => {
    expect(planCapture({ width: 1280.4, height: 5000 })).toEqual({ width: 1281, height: 5000, strips: [{ y: 0, height: 5000 }], cutAt: null })
  })

  it('takes a page taller than 16 000 px whole, in strips that follow each other with no gap', () => {
    const plan = planCapture({ width: 1280, height: 40_000 })
    expect(plan.height).toBe(40_000)
    expect(plan.cutAt).toBeNull()
    expect(plan.strips).toEqual([
      { y: 0, height: 16_000 },
      { y: 16_000, height: 16_000 },
      { y: 32_000, height: 8000 }
    ])
    expect(plan.strips.every((strip) => strip.height <= CAPTURE_BAND_MAX_HEIGHT)).toBe(true)
  })

  it('gives a very wide page lower strips, so that none holds more than its share of memory', () => {
    const plan = planCapture({ width: CAPTURE_MAX_WIDTH, height: 10_000 })
    expect(plan.strips.length).toBeGreaterThan(1)
    expect(plan.strips.reduce((sum, strip) => sum + strip.height, 0)).toBe(10_000)
    expect(Math.max(...plan.strips.map((strip) => strip.height)) * CAPTURE_MAX_WIDTH).toBeLessThanOrEqual(24_000_000)
  })

  it('cuts only at the safety bound, and says where', () => {
    const plan = planCapture({ width: 1280, height: 1_000_000 })
    expect(plan.height).toBe(CAPTURE_MAX_HEIGHT)
    expect(plan.cutAt).toBe(CAPTURE_MAX_HEIGHT)
    expect(plan.strips.at(-1)!.y + plan.strips.at(-1)!.height).toBe(CAPTURE_MAX_HEIGHT)
  })

  it('bounds the whole picture in pixels: a wide page is cut lower than a narrow one', () => {
    const plan = planCapture({ width: CAPTURE_MAX_WIDTH, height: 100_000 })
    expect(plan.width * plan.height).toBeLessThanOrEqual(CAPTURE_MAX_PIXELS)
    expect(plan.cutAt).toBe(captureMaxHeight(CAPTURE_MAX_WIDTH))
  })

  it('asks for at least one pixel each way, whatever size the page says', () => {
    expect(planCapture({ width: 0, height: Number.NaN })).toMatchObject({ width: 1, height: 1, strips: [{ y: 0, height: 1 }] })
    expect(planCapture({ width: -50, height: Number.POSITIVE_INFINITY })).toMatchObject({ width: 1, height: 1 })
  })
})
