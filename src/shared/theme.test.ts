import { describe, expect, it } from 'vitest'
import {
  backgroundColors, cleanTheme, defaultTheme, harmonize, hexToHsl, hslToHex, isHex, luminance, mix, noiseImage,
  colorAtPadPoint, pagePaletteCss, pagePaletteVars, parseCssColor, sitePaletteCss, resolveAppearance, themeFromArc, themeFromHue, themeHue, themeVars,
  padPointOf, pageSchemeOf, themeSourceOf, withColorAt, forcedScheme,
  SPACE_HOVER, SPACE_INK, SPACE_WASH, spaceGround, spaceInks, type ResolvedAppearance, type SpaceTheme
} from './theme'
import { AA_CONTROL, AA_TEXT, compositeOver, contrastRatio, parseColor, type Rgba } from './contrast'
import { colorOf, tokenValues } from './design-tokens'
import { presetTheme } from './space-creation'
import { NAMED_COLORS } from './theme-colors'
import { READY_THEMES } from './theme-presets'
import tokensCss from '../renderer/tokens.css?raw'

describe('colour maths', () => {
  it('round-trips hex through HSL within one step', () => {
    for (const hex of ['#ff0000', '#3366cc', '#808080', '#0d0d12', '#f2f2f6']) {
      const back = hslToHex(hexToHsl(hex))
      const [a, b] = [parseInt(hex.slice(1), 16), parseInt(back.slice(1), 16)]
      expect(Math.abs(((a >> 16) & 255) - ((b >> 16) & 255))).toBeLessThanOrEqual(1)
      expect(Math.abs(((a >> 8) & 255) - ((b >> 8) & 255))).toBeLessThanOrEqual(1)
      expect(Math.abs((a & 255) - (b & 255))).toBeLessThanOrEqual(1)
    }
  })

  it('mixes and measures luminance', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(mix('#102030', '#ffffff', 0)).toBe('#102030')
    expect(luminance('#000000')).toBe(0)
    expect(luminance('#ffffff')).toBeCloseTo(1)
    expect(luminance('#ffff00')).toBeGreaterThan(luminance('#0000ff'))
  })

  it('accepts only 6-digit hex colours', () => {
    expect(isHex('#a1B2c3')).toBe(true)
    for (const bad of ['a1b2c3', '#abc', '#12345g', 12, null, 'red']) expect(isHex(bad)).toBe(false)
  })
})

describe('harmonize', () => {
  const primary = '#ff3300'
  it('derives companions by hue rotation', () => {
    const [p, c] = harmonize(primary, 'complementary', 2)
    expect(p).toBe(primary)
    expect(Math.round(hexToHsl(c!).h)).toBe((Math.round(hexToHsl(primary).h) + 180) % 360)
    const triad = harmonize(primary, 'triadic', 3)
    expect(triad.map((c) => Math.round(hexToHsl(c).h))).toEqual([12, 132, 252])
  })

  it('never returns more colours than asked, or more than three, and a custom harmony adds none', () => {
    expect(harmonize(primary, 'triadic', 1)).toEqual([primary])
    expect(harmonize(primary, 'analogous', 9)).toHaveLength(3)
    expect(harmonize(primary, 'custom', 3)).toEqual([primary])
  })
})

describe('cleanTheme', () => {
  it('fills a missing theme with the default and keeps a valid one', () => {
    expect(cleanTheme(undefined)).toEqual(defaultTheme())
    const t = { ...defaultTheme(), baseColors: ['#112233', '#445566'], harmony: 'custom' as const, intensity: 0.4, overlay: 'coarse' as const }
    expect(cleanTheme(t)).toEqual(t)
  })

  it('discards bad colours, clamps numbers and falls back on unknown names', () => {
    const t = cleanTheme({ baseColors: ['nope', '#12'] as never, intensity: 7, angle: -50, noise: Number.NaN, overlay: 'sparkle' as never, harmony: 'rainbow' as never, appearance: 'sepia' as never })
    expect(t.baseColors).toEqual(defaultTheme().baseColors)
    expect(t).toMatchObject({ intensity: 1, angle: 0, overlay: 'grain', harmony: 'complementary', appearance: 'auto' })
    expect(t.noise).toBe(defaultTheme().noise)
  })

  it('re-derives companions so a derived harmony cannot drift from its primary colour', () => {
    const t = cleanTheme({ baseColors: ['#ff0000', '#00ff00'], harmony: 'complementary' })
    expect(t.baseColors).toEqual(harmonize('#ff0000', 'complementary', 2))
    expect(cleanTheme({ baseColors: ['#ff0000', '#00ff00'], harmony: 'custom' }).baseColors).toEqual(['#ff0000', '#00ff00'])
  })

  it('never keeps more than three colours', () => {
    expect(cleanTheme({ baseColors: ['#111111', '#222222', '#333333', '#444444'], harmony: 'custom' }).baseColors).toHaveLength(3)
  })
})

describe('rendering', () => {
  it('resolves auto from the system, and keeps an explicit choice', () => {
    expect(resolveAppearance({ ...defaultTheme(), appearance: 'auto' }, true)).toBe('dark')
    expect(resolveAppearance({ ...defaultTheme(), appearance: 'auto' }, false)).toBe('light')
    expect(resolveAppearance({ ...defaultTheme(), appearance: 'light' }, true)).toBe('light')
  })

  it('makes dark backgrounds dark and light ones light, and fades to neutral at zero intensity', () => {
    const t = themeFromHue(210)
    const [d] = backgroundColors(t, 'dark')
    const [l] = backgroundColors(t, 'light')
    expect(luminance(d!)).toBeLessThan(0.1)
    expect(luminance(l!)).toBeGreaterThan(0.6)
    expect(backgroundColors({ ...t, intensity: 0 }, 'dark')[0]).toBe('#0d0d12')
  })

  it('paints one flat colour, the first of the theme (§ 18.3), and a readable text colour for each appearance', () => {
    const t = { ...themeFromHue(30), angle: 200 }
    const dark = themeVars(t, 'dark')
    const light = themeVars(t, 'light')
    expect(t.baseColors.length).toBeGreaterThan(1)
    expect(dark['--bg-gradient']).toBe(spaceGround(t, 'dark'))
    expect(dark['--bg-gradient']).toMatch(/^#[0-9a-f]{6}$/)
    // A space saved with a gradient keeps its colours and is painted with the first one: neither the angle nor the others change the ground.
    for (const appearance of ['light', 'dark'] as const) expect(spaceGround({ ...t, angle: 10, baseColors: [t.baseColors[0]!] }, appearance)).toBe(spaceGround(t, appearance))
    // The colour at 22 % over the light ground, at 16 % over the dark one (§ 1.2).
    expect(spaceGround(cleanTheme({ ...defaultTheme(), baseColors: ['#ffffff'], harmony: 'custom' }), 'dark')).toBe('#3f3f47')
    expect(luminance(dark['--text']!)).toBeGreaterThan(luminance(light['--text']!))
    expect(themeHue(t)).toBe(30)
  })

  it('turns the texture off cleanly and caps its opacity', () => {
    expect(noiseImage('none')).toBeNull()
    expect(noiseImage('grain')).toContain('baseFrequency=\'0.9\'')
    // Specks that show on a dark and on a light background: white and black, opaque away from the middle of the noise (a raw mid-grey tile blended in overlay shows nothing).
    expect(noiseImage('grain')).toContain("feFuncA type='table' tableValues='0.6 0 0.6'")
    expect(noiseImage('grain')).toContain("color-interpolation-filters='sRGB'")
    expect(themeVars({ ...defaultTheme(), overlay: 'none', noise: 1 }, 'dark')['--grain-opacity']).toBe('0')
    expect(Number(themeVars({ ...defaultTheme(), overlay: 'grain', noise: 1 }, 'dark')['--grain-opacity'])).toBeLessThanOrEqual(0.45)
  })
})

describe('page palette (what is exposed to sites)', () => {
  it('uses the --arc-palette variable names, with a foreground that contrasts with the background', () => {
    const vars = pagePaletteVars(themeFromHue(220), 'dark')
    for (const name of ['title', 'subtitle', 'background', 'backgroundExtra', 'focus', 'hover', 'foregroundPrimary', 'foregroundSecondary', 'foregroundTertiary', 'cutoutColor', 'maxContrastColor', 'minContrastColor']) {
      expect(vars).toHaveProperty(`--arc-palette-${name}`)
    }
    expect(vars).toHaveProperty('--arc-background-simple-color')
    expect(luminance(vars['--arc-palette-title']!)).toBeGreaterThan(luminance(vars['--arc-palette-background']!))
    const light = pagePaletteVars(themeFromHue(220), 'light')
    expect(luminance(light['--arc-palette-title']!)).toBeLessThan(luminance(light['--arc-palette-background']!))
  })

  it('renders a :root rule', () => {
    expect(pagePaletteCss(defaultTheme(), 'dark')).toMatch(/^:root \{\n(  --arc-[\w-]+: .+;\n)+\}$/)
  })

  // allowThemeToSites: a page is told the palette of its space only when the person allowed it.
  it('gives a page the palette of its space only while the switch is on, and nothing while it is off', () => {
    const theme = themeFromHue(220)
    expect(sitePaletteCss(true, theme, false)).toBe(pagePaletteCss(theme, resolveAppearance(theme, false)))
    expect(sitePaletteCss(true, theme, false)).toContain('--arc-palette-background')
    expect(sitePaletteCss(false, theme, false)).toBe('')
    expect(sitePaletteCss(true, undefined, false)).toBe('')
  })

  it('follows the dark mode of the system for a theme that follows it', () => {
    const theme = { ...themeFromHue(220), appearance: 'auto' as const }
    expect(sitePaletteCss(true, theme, true)).not.toBe(sitePaletteCss(true, theme, false))
  })
})

describe('themeFromArc', () => {
  const color = (r: number, g: number, b: number) => ({ red: r, green: g, blue: b, alpha: 1, colorSpace: 'extendedSRGB' })
  const arc = (extra: Record<string, unknown> = {}, bg: Record<string, unknown> = {}) => ({
    background: {
      single: {
        _0: {
          isVibrant: true,
          contentOverBackgroundAppearance: 'dark',
          ...bg,
          style: {
            color: {
              _0: {
                blendedGradient: {
                  _0: { baseColors: [color(1, 0, 0), color(0, 1, 0)], overlayColors: [], translucencyStyle: 'light', wheel: { complimentary: {} }, modifiers: { overlay: 'grain', intensityFactor: 0.9, noiseFactor: 0.25 }, ...extra }
                }
              }
            }
          }
        }
      }
    }
  })

  it('reads colours, harmony, intensity, texture and appearance from the shape of a real imported theme', () => {
    const t = themeFromArc(arc())!
    expect(t).toMatchObject({ harmony: 'complementary', intensity: 0.9, overlay: 'grain', noise: 0.25, translucency: 'light', vibrant: true, appearance: 'dark' })
    expect(t.baseColors[0]).toBe('#ff0000')
    expect(t.baseColors).toHaveLength(2)
  })

  it('maps a light appearance and a missing wheel', () => {
    expect(themeFromArc(arc({}, { contentOverBackgroundAppearance: 'light' }))!.appearance).toBe('light')
    expect(themeFromArc(arc({ wheel: undefined }))!.harmony).toBe('custom')
  })

  it('returns null for anything that is not a blended gradient, instead of guessing', () => {
    for (const bad of [null, {}, { background: { single: { _0: { style: { color: { _0: { solid: {} } } } } } } }, 'x', arc({ baseColors: [] })]) {
      expect(themeFromArc(bad)).toBeNull()
    }
  })
})

describe('parseCssColor', () => {
  it('reads the colour formats a page reports', () => {
    expect(parseCssColor('#abc')).toBe('#aabbcc')
    expect(parseCssColor(' #A1B2C3 ')).toBe('#a1b2c3')
    expect(parseCssColor('rgb(255, 0, 128)')).toBe('#ff0080')
    expect(parseCssColor('rgba(10, 20, 30, 0.5)')).toBe('#0a141e')
    expect(parseCssColor('rgb(10 20 30 / 50%)')).toBe('#0a141e')
  })

  it('refuses transparent and unsupported values so a page without a colour changes nothing', () => {
    for (const bad of ['rgba(0, 0, 0, 0)', 'rgb(0 0 0 / 0%)', 'transparent', 'red', 'hsl(0, 0%, 0%)', '', null, 42, undefined]) expect(parseCssColor(bad)).toBeNull()
  })
})

describe('editing helpers', () => {
  // The number of base colours is the number of dots: two here, the second one derived from the first.
  const base = cleanTheme({ baseColors: ['#ff3300', '#000000'], harmony: 'complementary' })

  it('moves the primary dot and lets the others follow, but refuses to move a companion of a derived harmony', () => {
    const moved = withColorAt(base, 0, '#00FF88')!
    expect(moved.baseColors[0]).toBe('#00ff88')
    expect(moved.baseColors).toHaveLength(2)
    expect(moved.baseColors[1]).not.toBe(base.baseColors[1])
    expect(withColorAt(base, 1, '#00ff88')).toBeNull()
  })

  it('moves any dot freely with a custom harmony, and ignores bad input', () => {
    const custom = cleanTheme({ baseColors: ['#112233', '#445566'], harmony: 'custom' })
    expect(withColorAt(custom, 1, '#abcdef')!.baseColors).toEqual(['#112233', '#abcdef'])
    expect(withColorAt(custom, 2, '#abcdef')).toBeNull()
    expect(withColorAt(custom, 0, 'red')).toBeNull()
  })

  it('maps pad positions to colours and back: hue along x, light at the top and dark at the bottom', () => {
    expect(hexToHsl(colorAtPadPoint(0.5, 0.5, 0.8)).h).toBeCloseTo(180, 0)
    expect(hexToHsl(colorAtPadPoint(0.5, 0, 0.8)).l).toBeGreaterThan(hexToHsl(colorAtPadPoint(0.5, 1, 0.8)).l)
    // Out of the pad is clamped to its edge, and a grey (no saturation) still keeps a little colour.
    expect(colorAtPadPoint(9, -4, 0.8)).toBe(colorAtPadPoint(1, 0, 0.8))
    expect(hexToHsl(colorAtPadPoint(0.3, 0.5, 0)).s).toBeGreaterThan(0)
    const color = '#3366cc'
    const point = padPointOf(color)
    const hsl = hexToHsl(color)
    const back = hexToHsl(colorAtPadPoint(point.x, point.y, hsl.s))
    expect(back.h).toBeCloseTo(hsl.h, -0.5)
    expect(back.l).toBeCloseTo(hsl.l, 1)
  })

})

describe('the two appearances of the settings', () => {
  it('turn Lucium by themeSourceOf: the system for Automatique and for anything that is not light or dark', () => {
    expect(themeSourceOf('auto')).toBe('system')
    expect(themeSourceOf('light')).toBe('light')
    expect(themeSourceOf('dark')).toBe('dark')
    for (const junk of [undefined, null, '', 'Dark', 'system', 3]) expect(themeSourceOf(junk), String(junk)).toBe('system')
  })

  it('ask the pages by pageSchemeOf: nothing for Automatique and for anything that is not light or dark', () => {
    expect(pageSchemeOf('auto')).toBeNull()
    expect(pageSchemeOf('light')).toBe('light')
    expect(pageSchemeOf('dark')).toBe('dark')
    for (const junk of [undefined, null, '', 'Dark', 'system', 3]) expect(pageSchemeOf(junk), String(junk)).toBeNull()
  })
})

// A person gives a space any colour: one of the ten named ones, a point of the pad, a code, an import. The text written on that colour (the
// sidebar, the empty page, the mini window) must read on all of them, not only on the themes the application makes itself.
describe('the inks of a space, on the colours a person can choose', () => {
  const APPEARANCES: readonly ResolvedAppearance[] = ['light', 'dark']
  const PAD = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].flatMap((hue) => [0, 0.5, 1].flatMap((y) => [1, 0.05].map((saturation) => colorAtPadPoint(hue / 360, y, saturation))))
  /** Every theme measured: the named colours as the sheet « Nouvel espace » makes them, each colour alone, the pad, black, white, the hues and the ready themes. */
  const THEMES: Array<{ id: string; theme: SpaceTheme }> = [
    ...NAMED_COLORS.map((color) => ({ id: color.id, theme: presetTheme(color.hex) })),
    ...[...NAMED_COLORS.map((color) => color.hex), ...PAD, '#000000', '#ffffff', '#808080'].map((hex) => ({ id: `${hex} alone`, theme: cleanTheme({ ...defaultTheme(), baseColors: [hex], harmony: 'custom' }) })),
    ...Array.from({ length: 72 }, (_, i) => ({ id: `hue ${i * 5}`, theme: themeFromHue(i * 5) })),
    ...READY_THEMES.map((ready) => ({ id: ready.name, theme: ready.theme }))
  ].flatMap(({ id, theme }) => [
    { id, theme },
    { id: `${id}, not vibrant, half intensity`, theme: { ...theme, vibrant: false, intensity: 0.5 } }
  ])

  /** What the tokens give at this appearance: the inks of the space and a tile. */
  const tokens = (appearance: ResolvedAppearance) => {
    const values = tokenValues(tokensCss, { scheme: appearance, hue: 250 })
    return { text: colorOf(values, 'var(--text-on-space)', appearance), secondary: colorOf(values, 'var(--text-on-space-2)', appearance), tile: colorOf(values, 'var(--tile)', appearance) }
  }

  /**
   * The texts under their minimum on the ground of a theme, with the inks given: the flat colour the window paints (§ 18.3), bare and under a tile. The secondary
   * text is the one written on the bare background; a tile has its own (`onTile`).
   */
  function unreadable(inksOf: (theme: SpaceTheme, appearance: ResolvedAppearance) => { text: string | Rgba; secondary: string | Rgba; onTile: string | Rgba; glyph?: string | Rgba }): string[] {
    const lines: string[] = []
    for (const { id, theme } of THEMES) {
      for (const appearance of APPEARANCES) {
        const inks = inksOf(theme, appearance)
        const { tile } = tokens(appearance)
        for (const color of [spaceGround(theme, appearance)]) {
          const bare = parseColor(color)!
          for (const [ground, under] of [['bare', bare], ['under a tile', compositeOver(tile, bare)]] as const) {
            for (const [name, ink, needed] of [['text', inks.text, AA_TEXT], ['secondary text', ground === 'bare' ? inks.secondary : inks.onTile, AA_TEXT], ['glyph', inks.glyph, AA_CONTROL]] as const) {
              if (ink === undefined) continue
              const ratio = contrastRatio(ink, under)
              if (ratio < needed) lines.push(`${name} on ${color} ${ground} (${id}, ${appearance}): ${ratio.toFixed(2)}:1, needs ${needed}`)
            }
          }
        }
      }
    }
    return lines
  }

  it('starts from the inks of tokens.css, and washes the background at least as much as a tile does', () => {
    for (const appearance of APPEARANCES) {
      const { text, secondary, tile } = tokens(appearance)
      expect(parseColor(SPACE_INK[appearance].soft), appearance).toEqual(text)
      expect({ ...parseColor(SPACE_INK[appearance].soft)!, a: SPACE_INK[appearance].secondary }, appearance).toEqual(secondary)
      expect({ ...parseColor(SPACE_WASH[appearance].color)!, a: tile.a }, appearance).toEqual(tile)
      expect(SPACE_WASH[appearance].amount, appearance).toBeGreaterThanOrEqual(tile.a)
    }
  })

  it('read at 4.5:1 (3:1 for a glyph) on the flat colour of the space, bare and under a tile, on every one of them', () => {
    expect(THEMES.length).toBeGreaterThan(200)
    expect(unreadable(spaceInks).slice(0, 8)).toEqual([])
  })

  // A row under the pointer is washed more than a tile at rest, and the title of a sleeping tab is written there in the secondary text.
  const hoverTokens = (appearance: ResolvedAppearance) => {
    const values = tokenValues(tokensCss, { scheme: appearance, hue: 250 })
    return { wash: colorOf(values, 'var(--tile-hover)', appearance), secondary: colorOf(values, 'var(--text-on-tile-hover-2)', appearance) }
  }
  /** The themes where an ink is under 4.5:1 on the flat colour of the space once the hover wash is laid. */
  function unreadableUnderThePointer(inkOf: (theme: SpaceTheme, appearance: ResolvedAppearance) => string | Rgba): string[] {
    const lines: string[] = []
    for (const { id, theme } of THEMES) {
      for (const appearance of APPEARANCES) {
        for (const color of [spaceGround(theme, appearance)]) {
          const ratio = contrastRatio(inkOf(theme, appearance), compositeOver(hoverTokens(appearance).wash, parseColor(color)!))
          if (ratio < AA_TEXT) lines.push(`secondary text on ${color} under the pointer (${id}, ${appearance}): ${ratio.toFixed(2)}:1`)
        }
      }
    }
    return lines
  }

  it('start, under the pointer, from the wash and the ink tokens.css gives a row on hover', () => {
    for (const appearance of APPEARANCES) {
      const { wash, secondary } = hoverTokens(appearance)
      expect({ ...parseColor(SPACE_HOVER[appearance].color)!, a: SPACE_HOVER[appearance].amount }, appearance).toEqual(wash)
      expect({ ...parseColor(SPACE_INK[appearance].soft)!, a: SPACE_HOVER[appearance].secondary }, appearance).toEqual(secondary)
    }
  })

  it('read at 4.5:1 under the pointer on every one of them: the secondary text of a hovered row has an ink of its own', () => {
    expect(unreadableUnderThePointer((theme, appearance) => spaceInks(theme, appearance).onHover).slice(0, 8)).toEqual([])
    // The ink of the bare background would not do: it is what a sleeping title had under the pointer before.
    const before = unreadableUnderThePointer((theme, appearance) => spaceInks(theme, appearance).secondary).join('\n')
    expect(before).toMatch(/\(sand, dark\)/)
    expect(before).toMatch(/\(yellow, dark\)/)
    // On the flat colour the hover ink of the tokens is enough (0.8): the soft ink stays, and no space takes the ink of the other appearance.
    expect(spaceInks(presetTheme(NAMED_COLORS.find((color) => color.id === 'sand')!.hex), 'dark')).toMatchObject({ text: '#f1f2f6', onHover: 'rgb(241 242 246 / 0.8)' })
    expect(spaceInks(cleanTheme({ ...defaultTheme(), baseColors: ['#ffffff'], harmony: 'custom' }), 'dark').onHover).toBe('rgb(241 242 246 / 0.8)')
    for (const appearance of APPEARANCES) expect(themeVars(defaultTheme(), appearance)['--text-on-tile-hover-2']).toBe(spaceInks(defaultTheme(), appearance).onHover)
  })

  it('read at 4.5:1 under the pointer on every one of them for the text of a hovered row as well (the title of an awake tab)', () => {
    expect(unreadableUnderThePointer((theme, appearance) => spaceInks(theme, appearance).onHoverText).slice(0, 8)).toEqual([])
    // On the flat colour the text of the space reads under the pointer too, on every one of them: the hovered row keeps it.
    for (const { id, theme } of THEMES) for (const appearance of APPEARANCES) expect(spaceInks(theme, appearance).onHoverText, `${id} ${appearance}`).toBe(spaceInks(theme, appearance).text)
    expect(spaceInks(cleanTheme({ ...defaultTheme(), baseColors: ['#ffffff'], harmony: 'custom' }), 'dark').onHoverText).toBe('#f1f2f6')
    // A theme where the text reads keeps it, to the digit; the stylesheet's own value is the text of the space.
    for (const appearance of APPEARANCES) {
      expect(spaceInks(defaultTheme(), appearance).onHoverText).toBe(spaceInks(defaultTheme(), appearance).text)
      expect(themeVars(defaultTheme(), appearance)['--text-on-tile-hover']).toBe(spaceInks(defaultTheme(), appearance).onHoverText)
      const values = tokenValues(tokensCss, { scheme: appearance, hue: 250 })
      expect(colorOf(values, 'var(--text-on-tile-hover)', appearance), appearance).toEqual(colorOf(values, 'var(--text-on-space)', appearance))
    }
  })

  it('measure what they say: the secondary text of the tokens alone is under 4.5:1 under a tile on white and on pale yellow chosen in the dark appearance', () => {
    const lines = unreadable((_theme, appearance) => ({ text: tokens(appearance).text, secondary: tokens(appearance).secondary, onTile: tokens(appearance).secondary })).join('\n')
    expect(lines).toMatch(/secondary text on #[0-9a-f]{6} under a tile \(#ffffff alone, dark\)/)
    expect(lines).toMatch(/secondary text on #[0-9a-f]{6} under a tile \(#ffffb8 alone, dark\)/)
  })

  it('leave a theme that already reads as the tokens write it, to the digit', () => {
    // The default theme of a space, and « Nuit » in the dark appearance.
    expect(spaceInks(defaultTheme(), 'dark')).toMatchObject({ text: '#f1f2f6', secondary: 'rgb(241 242 246 / 0.7)' })
    expect(spaceInks(defaultTheme(), 'light')).toMatchObject({ text: '#1a1d2b', secondary: 'rgb(26 29 43 / 0.74)' })
    expect(spaceInks(presetTheme('#2b2f4a'), 'dark')).toMatchObject({ text: '#f1f2f6', secondary: 'rgb(241 242 246 / 0.7)' })
    // Most of the hues keep them in the light appearance, where the tiles are faint.
    const kept = Array.from({ length: 72 }, (_, i) => spaceInks(themeFromHue(i * 5), 'light').secondary).filter((ink) => ink === 'rgb(26 29 43 / 0.74)')
    expect(kept.length).toBeGreaterThan(36)
  })

  it('raise the opacity only as far as needed (more under a tile than on the bare background)', () => {
    const whiteTheme = cleanTheme({ ...defaultTheme(), baseColors: ['#ffffff'], harmony: 'custom' })
    const white = spaceInks(whiteTheme, 'dark')
    expect(white.text).toBe('#f1f2f6')
    const opacity = (ink: string): number => Number(/\/ ([\d.]+)\)$/.exec(ink)![1])
    // White chosen in the dark appearance: the bare ground reads with the tokens, a tile asks a little more.
    expect(opacity(white.secondary)).toBe(SPACE_INK.dark.secondary)
    expect(opacity(white.onTile)).toBeGreaterThan(opacity(white.secondary))
    expect(opacity(white.onTile)).toBeLessThan(1)
    // One hundredth less would be under the minimum: the raise stops at the first opacity that reads.
    const tiled = mix(spaceGround(whiteTheme, 'dark'), SPACE_WASH.dark.color, SPACE_WASH.dark.amount)
    expect(contrastRatio(white.onTile.replace(/[\d.]+\)$/, `${opacity(white.onTile) - 0.02})`), tiled)).toBeLessThan(AA_TEXT + 0.05)
  })

  it('are what the window is given: the roles of the tokens for the text on the space, and the same secondary ink for --muted (the empty page, the layout bar of a split view)', () => {
    const theme = presetTheme(NAMED_COLORS.find((color) => color.id === 'yellow')!.hex)
    for (const appearance of APPEARANCES) {
      const inks = spaceInks(theme, appearance)
      expect(themeVars(theme, appearance)).toMatchObject({ '--text-on-space': inks.text, '--text-on-space-2': inks.secondary, '--text-on-tile-2': inks.onTile, '--glyph-on-space': inks.glyph, '--muted': inks.secondary })
    }
  })
})

describe('the appearance a space forces (apparence par espace)', () => {
  const of = (appearance: SpaceTheme['appearance']): SpaceTheme => ({ ...defaultTheme(), appearance })

  it('« Clair » and « Sombre » ignore the system, « Automatique » follows it', () => {
    for (const systemDark of [true, false]) {
      expect(resolveAppearance(of('light'), systemDark)).toBe('light')
      expect(resolveAppearance(of('dark'), systemDark)).toBe('dark')
      expect(resolveAppearance(of('auto'), systemDark)).toBe(systemDark ? 'dark' : 'light')
    }
  })

  it('forces nothing when the space is automatic or absent: the surface keeps following the application', () => {
    expect(forcedScheme(of('light'))).toBe('light')
    expect(forcedScheme(of('dark'))).toBe('dark')
    expect(forcedScheme(of('auto'))).toBeUndefined()
    expect(forcedScheme(undefined)).toBeUndefined()
  })
})
