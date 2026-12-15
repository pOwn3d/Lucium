// The veil under the text of the sidebar (sidebar-veil.ts, handoff § 15.3).

import { describe, expect, it } from 'vitest'
import { AA_TEXT } from './contrast'
import { THUMBNAIL_WIDTH, VEIL_BLUR_PX, VEIL_MAX, VEIL_MIN, VEIL_STEP, measureZone, shouldMeasureVideo, sidebarVeil, thumbnailSize, veilOpacity, veiledContrast } from './sidebar-veil'

const DARK = { texte: '#F2F2F6', fenetre: '#1E1E25' }
const LIGHT = { texte: '#1B1A24', fenetre: '#F5F4F8' }

/** A frame of one colour, `count` pixels. */
const flat = (rgb: [number, number, number], count = 4, alpha = 255) => ({ width: count, height: 1, data: Array.from({ length: count }, () => [...rgb, alpha]).flat() })

describe('the zone under the text', () => {
  it('is measured by the mean and the deviation of the relative luminance', () => {
    const grey = measureZone(flat([255, 255, 255]))!
    expect(grey.mean).toBeCloseTo(1, 6)
    expect(grey.deviation).toBeCloseTo(0, 6)
    const halves = measureZone({ width: 2, height: 1, data: [0, 0, 0, 255, 255, 255, 255, 255] })!
    expect(halves.mean).toBeCloseTo(0.5, 6)
    expect(halves.deviation).toBeCloseTo(0.5, 6)
  })

  it('leaves out the pixels that are mostly transparent, and gives nothing when none is left', () => {
    expect(measureZone(flat([255, 255, 255], 4, 0))).toBeNull()
    const mixed = measureZone({ width: 2, height: 1, data: [0, 0, 0, 255, 255, 255, 255, 10] })!
    expect(mixed.mean).toBeCloseTo(0, 6)
  })

  it('is read on a thumbnail 32 px wide, of the shape of the picture', () => {
    expect(thumbnailSize(1920, 1080)).toEqual({ width: THUMBNAIL_WIDTH, height: 18 })
    expect(thumbnailSize(0, 100)).toBeNull()
    expect(thumbnailSize(Number.NaN, 100)).toBeNull()
  })

  it('is read again for a video once a second, not before', () => {
    expect(shouldMeasureVideo(null, 0)).toBe(true)
    expect(shouldMeasureVideo(1000, 1999)).toBe(false)
    expect(shouldMeasureVideo(1000, 2000)).toBe(true)
  })
})

describe('the opacity of the veil', () => {
  it('stays at the floor over a picture the text reads on already', () => {
    expect(veilOpacity({ mean: 0, deviation: 0 }, DARK.texte, DARK.fenetre)).toBe(VEIL_MIN)
    expect(veilOpacity({ mean: 1, deviation: 0 }, LIGHT.texte, LIGHT.fenetre)).toBe(VEIL_MIN)
  })

  it('is the least step at which the text reaches 4.5:1 over the worst pixel, and the one under it does not', () => {
    for (const roles of [DARK, LIGHT]) {
      for (const zone of [{ mean: 0.9, deviation: 0.05 }, { mean: 0.5, deviation: 0.2 }, { mean: 0.1, deviation: 0.1 }]) {
        const opacity = veilOpacity(zone, roles.texte, roles.fenetre)
        const worst = [Math.max(0, zone.mean - 1.5 * zone.deviation), Math.min(1, zone.mean + 1.5 * zone.deviation)]
        expect(opacity).toBeGreaterThanOrEqual(VEIL_MIN)
        expect(opacity).toBeLessThanOrEqual(VEIL_MAX)
        if (opacity < VEIL_MAX) for (const luminance of worst) expect(veiledContrast(roles.texte, roles.fenetre, opacity, luminance)).toBeGreaterThanOrEqual(AA_TEXT)
        if (opacity > VEIL_MIN) {
          const before = opacity === VEIL_MAX ? 0.9 : opacity - VEIL_STEP
          expect(worst.some((luminance) => veiledContrast(roles.texte, roles.fenetre, before, luminance) < AA_TEXT)).toBe(true)
        }
      }
    }
  })

  it('goes by steps of 5 %', () => {
    for (const mean of [0.2, 0.4, 0.6, 0.8]) {
      const opacity = veilOpacity({ mean, deviation: 0.1 }, DARK.texte, DARK.fenetre)
      expect(Math.abs(opacity * 100 - Math.round(opacity * 20) * 5) < 1e-9 || opacity === VEIL_MAX).toBe(true)
    }
  })

  it('rises with the brightness of a picture under light text, and never past 92 %', () => {
    const dim = veilOpacity({ mean: 0.1, deviation: 0.05 }, DARK.texte, DARK.fenetre)
    const bright = veilOpacity({ mean: 0.95, deviation: 0.05 }, DARK.texte, DARK.fenetre)
    expect(bright).toBeGreaterThan(dim)
    // Light text on a ground that is as light: no veil of the same colour can make it read, so the cap is what is used.
    expect(veilOpacity({ mean: 1, deviation: 0 }, '#CCCCCC', '#FFFFFF')).toBe(VEIL_MAX)
  })

  it('allows for the spread: the same mean needs a stronger veil on a busier picture', () => {
    const calm = veilOpacity({ mean: 0.5, deviation: 0 }, DARK.texte, DARK.fenetre)
    const busy = veilOpacity({ mean: 0.5, deviation: 0.25 }, DARK.texte, DARK.fenetre)
    expect(busy).toBeGreaterThan(calm)
  })

  it('is the most when the picture could not be measured', () => {
    expect(veilOpacity(null, DARK.texte, DARK.fenetre)).toBe(VEIL_MAX)
  })
})

describe('the veil', () => {
  it('is the colour of the window, with a blur of 14 px', () => {
    const veil = sidebarVeil({ mean: 0.5, deviation: 0.1 }, DARK, false)
    expect(veil.color).toBe(DARK.fenetre)
    expect(veil.blur).toBe(VEIL_BLUR_PX)
    expect(veil.opacity).toBe(veilOpacity({ mean: 0.5, deviation: 0.1 }, DARK.texte, DARK.fenetre))
  })

  it('is opaque and without blur when the system reduces transparency', () => {
    expect(sidebarVeil({ mean: 0, deviation: 0 }, DARK, true)).toEqual({ color: DARK.fenetre, opacity: 1, blur: 0 })
  })
})
