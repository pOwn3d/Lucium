import { describe, expect, it } from 'vitest'
import { CAPTURE_MAX_HEIGHT, CAPTURE_MAX_PIXELS, CAPTURE_MAX_WIDTH, CAPTURE_TEXTURE_MAX, captureBandMaxHeight, captureMaxHeight, planCapture, zoomedSize } from './capture-bands'

/** No hole, no overlap: each strip starts where the one before ends, and together they cover the planned height. */
const expectContiguous = (plan: ReturnType<typeof planCapture>): void => {
  let next = 0
  for (const strip of plan.strips) {
    expect(strip.y).toBe(next)
    expect(strip.height).toBeGreaterThanOrEqual(1)
    next += strip.height
  }
  expect(next).toBe(plan.height)
}

describe('the strips of a full-page capture', () => {
  it('takes a usual page in one strip', () => {
    expect(planCapture({ width: 1280.4, height: 5000 }, 1)).toEqual({ width: 1281, height: 5000, strips: [{ y: 0, height: 5000 }], cutAt: null })
  })

  it('takes a page taller than one strip whole, in strips that follow each other with no gap (screen scale 1)', () => {
    const plan = planCapture({ width: 1280, height: 40_000 }, 1)
    expect(plan.height).toBe(40_000)
    expect(plan.cutAt).toBeNull()
    expect(plan.strips).toEqual([
      { y: 0, height: 16_384 },
      { y: 16_384, height: 16_384 },
      { y: 32_768, height: 7232 }
    ])
    expectContiguous(plan)
  })

  // A strip is drawn at the screen scale: 8 000 CSS px are 16 000 device px at ×2. Chromium refuses more than 16 384 device px.
  it.each([
    [1, 400, 2, 16_384],
    [2, 400, 5, 8192],
    [3, 400, 8, 5461]
  ])('at screen scale ×%i, no strip is taller than the texture in device pixels (%i px wide page, %i strips)', (scale, width, count, band) => {
    expect(captureBandMaxHeight(scale)).toBe(band)
    const plan = planCapture({ width, height: 30_000 }, scale)
    expect(plan.cutAt).toBeNull()
    expect(plan.height).toBe(30_000)
    expect(plan.strips).toHaveLength(count === 2 ? Math.ceil(30_000 / 16_384) : Math.ceil(30_000 / band))
    for (const strip of plan.strips) expect(Math.ceil(strip.height * scale)).toBeLessThanOrEqual(CAPTURE_TEXTURE_MAX)
    expectContiguous(plan)
  })

  it('gives a wide page lower strips, so that none holds more than its share of memory in device pixels', () => {
    for (const scale of [1, 2, 3]) {
      const plan = planCapture({ width: 1280, height: 40_000 }, scale)
      expectContiguous(plan)
      for (const strip of plan.strips) {
        expect(Math.ceil(strip.height * scale)).toBeLessThanOrEqual(CAPTURE_TEXTURE_MAX)
        expect(Math.ceil(plan.width * scale) * Math.ceil(strip.height * scale)).toBeLessThanOrEqual(24_000_000 * 1.01)
      }
    }
    const wide = planCapture({ width: CAPTURE_MAX_WIDTH, height: 10_000 }, 1)
    expect(wide.strips.length).toBeGreaterThan(1)
    expect(Math.max(...wide.strips.map((strip) => strip.height)) * CAPTURE_MAX_WIDTH).toBeLessThanOrEqual(24_000_000)
  })

  it('cuts only at the safety bound, in device pixels, and says where (in CSS px of the page)', () => {
    for (const scale of [1, 2, 3]) {
      const plan = planCapture({ width: 400, height: 1_000_000 }, scale)
      expect(plan.cutAt).toBe(Math.floor(CAPTURE_MAX_HEIGHT / scale))
      expect(plan.height).toBe(plan.cutAt)
      expect(Math.ceil(plan.height * scale)).toBeLessThanOrEqual(CAPTURE_MAX_HEIGHT)
      expectContiguous(plan)
    }
  })

  it('bounds the whole picture in device pixels: a wide page is cut lower than a narrow one, and lower again on a Retina screen', () => {
    for (const scale of [1, 2, 3]) {
      const plan = planCapture({ width: 1280, height: 1_000_000 }, scale)
      expect(Math.ceil(plan.width * scale) * Math.ceil(plan.height * scale)).toBeLessThanOrEqual(CAPTURE_MAX_PIXELS)
      expect(plan.cutAt).toBe(captureMaxHeight(1280, scale))
    }
    expect(captureMaxHeight(1280, 2)).toBeLessThan(captureMaxHeight(1280, 1))
    expect(planCapture({ width: CAPTURE_MAX_WIDTH, height: 100_000 }, 1).cutAt).toBe(captureMaxHeight(CAPTURE_MAX_WIDTH, 1))
  })

  it('keeps the picture under the widest the texture allows once drawn at the screen scale', () => {
    expect(planCapture({ width: 100_000, height: 10 }, 1).width).toBe(CAPTURE_MAX_WIDTH)
    expect(planCapture({ width: 100_000, height: 10 }, 2).width * 2).toBeLessThanOrEqual(CAPTURE_MAX_WIDTH)
  })

  it('asks for at least one pixel each way, whatever size or scale the page says', () => {
    expect(planCapture({ width: 0, height: Number.NaN }, 1)).toMatchObject({ width: 1, height: 1, strips: [{ y: 0, height: 1 }] })
    expect(planCapture({ width: -50, height: Number.POSITIVE_INFINITY }, 1)).toMatchObject({ width: 1, height: 1 })
    // An unreadable scale is read as 1; a scale under 1 never makes strips taller.
    expect(planCapture({ width: 400, height: 30_000 }, Number.NaN).strips[0]!.height).toBe(16_384)
    expect(planCapture({ width: 400, height: 30_000 }, 0.5).strips[0]!.height).toBe(16_384)
  })
})

// The page measures itself in CSS px; the capture and the window of the capture are asked for in device independent px, `zoom` times as many.
describe('the size of a zoomed page', () => {
  it('is as many times larger as the zoom, rounded up', () => {
    expect(zoomedSize({ width: 800, height: 475 }, 1.5)).toEqual({ width: 1200, height: 713 })
  })

  it('is the size of the page at 100 %, and when the zoom cannot be read', () => {
    for (const zoom of [1, 0, Number.NaN]) expect(zoomedSize({ width: 800, height: 475 }, zoom)).toEqual({ width: 800, height: 475 })
  })

  it('gets no extra pixel from the rounding of the multiplication', () => {
    // 1000 × 1.1 is 1100.0000000000002 in floating point.
    expect(zoomedSize({ width: 1000, height: 3000 }, 1.1)).toEqual({ width: 1100, height: 3300 })
  })
})
