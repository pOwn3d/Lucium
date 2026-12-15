// The veil under the text of the sidebar (sidebar-veil.ts, handoff § 15.3).

import { describe, expect, it } from 'vitest'
import { AA_TEXT } from './contrast'
import { THUMBNAIL_WIDTH, VEIL_BLUR_PX, VEIL_EDGE_PX, VEIL_MAX, VEIL_MIN, VEIL_REACH_FADE_PX, VEIL_SATURATE, VEIL_STEP, VEIL_TINT, measureZone, shouldMeasureVideo, sidebarVeil, thumbnailSize, usesColumnVeil, veilGround, veilOpacity, veilReach, veilRegion, veilVars, veiledContrast } from './sidebar-veil'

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

describe('which backgrounds get it', () => {
  const file = { type: 'image', value: 'photo.png' } as const
  it('is a picture, a GIF or a video, with the look that was measured or none', () => {
    expect(usesColumnVeil(file)).toBe(true)
    expect(usesColumnVeil({ type: 'video', value: 'film.mp4', muted: true, loop: true })).toBe(true)
    expect(usesColumnVeil({ type: 'gif', value: 'a.gif', veilColor: '#000000', veil: 60, veilAuto: true })).toBe(true)
  })

  it('is not a plain colour, nor a space without background, nor a look the user set by hand in the Fond panel', () => {
    expect(usesColumnVeil({ type: 'color', value: '#336699' })).toBe(false)
    expect(usesColumnVeil(undefined)).toBe(false)
    expect(usesColumnVeil({ ...file, veilColor: '#000000', veil: 40 })).toBe(false)
    expect(usesColumnVeil({ ...file, textColor: '#FFFFFF' })).toBe(false)
  })
})

describe('the zone under the column of text', () => {
  it('is the part the sidebar shows of a wide picture, centred, less the 8 px at each side', () => {
    // 1600 x 800 in a box of 280 x 700: scale 0.875, the box shows 320 x 800 of the picture, from x = 640.
    const region = veilRegion({ width: 1600, height: 800 }, { width: 280, height: 700 })!
    expect(region.height).toBeCloseTo(800, 6)
    expect(region.x).toBeCloseTo(640 + VEIL_EDGE_PX / 0.875, 6)
    expect(region.width).toBeCloseTo(320 - (2 * VEIL_EDGE_PX) / 0.875, 6)
    expect(region.y).toBeCloseTo(0, 6)
  })

  it('follows the position chosen for a video, and shows all the height of a tall picture from its top to its bottom by its position', () => {
    const left = veilRegion({ width: 1600, height: 800 }, { width: 280, height: 700 }, { x: 0, y: 50 })!
    const right = veilRegion({ width: 1600, height: 800 }, { width: 280, height: 700 }, { x: 100, y: 50 })!
    expect(left.x).toBeCloseTo(VEIL_EDGE_PX / 0.875, 6)
    expect(right.x).toBeCloseTo(1600 - 320 + VEIL_EDGE_PX / 0.875, 6)
    // 400 x 1600 in 280 x 700: scale 0.7, the box shows 400 x 1000 of it, so 600 px of height are out of view.
    const tall = veilRegion({ width: 400, height: 1600 }, { width: 280, height: 700 }, { x: 50, y: 0 })!
    expect(tall.y).toBeCloseTo(0, 6)
    expect(veilRegion({ width: 400, height: 1600 }, { width: 280, height: 700 }, { x: 50, y: 100 })!.y).toBeCloseTo(600, 6)
  })

  it('is nothing for sizes that are not sizes, or for a box that the edges eat', () => {
    expect(veilRegion({ width: 0, height: 800 }, { width: 280, height: 700 })).toBeNull()
    expect(veilRegion({ width: 1600, height: 800 }, { width: Number.NaN, height: 700 })).toBeNull()
    expect(veilRegion({ width: 1600, height: 800 }, { width: 10, height: 700 })).toBeNull()
  })

  it('gives the stylesheet the opacity in whole percents and the blur in px', () => {
    expect(veilVars({ color: '#1E1E25', opacity: 0.65, blur: 14 })).toEqual({ '--veil-auto-color': '#1E1E25', '--veil-auto-opacity': '65%', '--veil-auto-blur': '14px' })
    expect(veilVars(sidebarVeil(null, DARK, true))).toEqual({ '--veil-auto-color': DARK.fenetre, '--veil-auto-opacity': '100%', '--veil-auto-blur': '0px' })
  })
})

// Card 1728: over a video the veil of the neutral `--fenetre` at 60 % to 92 % over the whole column turned the picture grey and dull.
describe('a veil that keeps the video alive (card 1728)', () => {
  // A violet space: its colour is far from the neutral grey of the window.
  const ROLES = { ...DARK, espace: '#3A2A5C' }
  const ZONES = [{ mean: 0.15, deviation: 0.1 }, { mean: 0.4, deviation: 0.15 }, { mean: 0.7, deviation: 0.1 }]

  it('is tinted with the colour of the space: half way from `--fenetre`, and `--fenetre` alone without one', () => {
    expect(VEIL_TINT).toBe(0.5)
    const veil = sidebarVeil(ZONES[1]!, ROLES, false)
    expect(veil.color).toBe(veilGround(ROLES.fenetre, ROLES.espace))
    expect(veil.color.toLowerCase()).not.toBe(ROLES.fenetre.toLowerCase())
    expect(veil.color.toLowerCase()).not.toBe(ROLES.espace.toLowerCase())
    expect(veilGround(ROLES.fenetre)).toBe(ROLES.fenetre)
    expect(veilGround(ROLES.fenetre, 'not a colour')).toBe(ROLES.fenetre)
    expect(sidebarVeil(ZONES[1]!, DARK, false).color).toBe(DARK.fenetre)
  })

  it('still keeps the text at 4.5:1 over the worst pixel of the zone, measured on the tinted colour itself', () => {
    for (const roles of [ROLES, { ...LIGHT, espace: '#DCD3F0' }]) {
      for (const zone of ZONES) {
        const veil = sidebarVeil(zone, roles, false)
        const worst = [Math.max(0, zone.mean - 1.5 * zone.deviation), Math.min(1, zone.mean + 1.5 * zone.deviation)]
        if (veil.opacity < VEIL_MAX) for (const luminance of worst) expect(veiledContrast(roles.texte, veil.color, veil.opacity, luminance)).toBeGreaterThanOrEqual(AA_TEXT)
      }
    }
  })

  it('is opaque in the plain `--fenetre` when the system reduces transparency, the space colour or not', () => {
    expect(sidebarVeil(ZONES[1]!, ROLES, true)).toEqual({ color: ROLES.fenetre, opacity: 1, blur: 0 })
  })

  it('ends under the last row of the list, with a fade, and covers the whole column when the list reaches the bottom or is not measured', () => {
    expect(VEIL_REACH_FADE_PX).toBe(24)
    expect(veilReach(300, 700)).toBe(324)
    expect(veilReach(300.2, 700)).toBe(325)
    expect(veilReach(690, 700)).toBeNull()
    expect(veilReach(0, 700)).toBeNull()
    expect(veilReach(Number.NaN, 700)).toBeNull()
    expect(veilReach(300, 0)).toBeNull()
  })

  it('gives the stylesheet the colour and, when the list is short, where the veil ends; nothing of it when the veil is opaque', () => {
    const veil = sidebarVeil(ZONES[1]!, ROLES, false)
    expect(veilVars(veil, 324)['--veil-auto-reach']).toBe('324px')
    expect(veilVars(veil, null)).not.toHaveProperty('--veil-auto-reach')
    expect(veilVars(veil)['--veil-auto-color']).toBe(veil.color)
    expect(veilVars(sidebarVeil(ZONES[1]!, ROLES, true), 324)).not.toHaveProperty('--veil-auto-reach')
  })

  it('gives back the colour of what is behind the frost', () => {
    expect(VEIL_SATURATE).toBeGreaterThan(1)
  })
})

// The values of the handoff (§ 15.3), written out: the tests above compare to the constants of the module, which would follow them if they changed.
describe('the values of § 15.3', () => {
  it('starts at 40 %, the floor over a picture the text reads on already', () => {
    expect(veilOpacity({ mean: 0, deviation: 0 }, DARK.texte, DARK.fenetre)).toBe(0.4)
    expect(veilOpacity({ mean: 1, deviation: 0 }, LIGHT.texte, LIGHT.fenetre)).toBe(0.4)
  })

  it('stops at 92 %, also for a picture that could not be measured', () => {
    expect(veilOpacity(null, DARK.texte, DARK.fenetre)).toBe(0.92)
    expect(veilOpacity({ mean: 1, deviation: 0 }, '#CCCCCC', '#FFFFFF')).toBe(0.92)
  })

  it('goes by steps of 5 %: every opacity under the cap is a multiple of 0.05, and some are not multiples of 0.1', () => {
    const seen = new Set<number>()
    for (let mean = 0; mean <= 1; mean += 0.01) for (const roles of [DARK, LIGHT]) seen.add(veilOpacity({ mean, deviation: 0.05 }, roles.texte, roles.fenetre))
    const steps = [...seen].filter((opacity) => opacity !== 0.92).map((opacity) => Math.round(opacity * 1000))
    expect(steps.every((thousandths) => thousandths % 50 === 0)).toBe(true)
    expect(steps.some((thousandths) => thousandths % 100 === 50)).toBe(true)
  })

  it('blurs by 14 px', () => {
    expect(sidebarVeil({ mean: 0.5, deviation: 0.1 }, DARK, false).blur).toBe(14)
  })
})
