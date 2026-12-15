// The lightness of a theme colour is set by the pad with the pointer (up and down); the keyboard has a slider of its own in « Contrôles de couleur avancés »,
// over the same range as the pad, so that nothing the pointer reaches is out of the keyboard's reach (WCAG 2.1.1).

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LIGHTNESS_RANGE, cleanTheme, colorAtPadPoint, hexToHsl, hslToHex, padPointOf, withColorAt } from '@shared/theme'
import { encodeThemeCode, parseThemeCode } from '@shared/theme-code'

const source = readFileSync(new URL('./ThemeEditor.tsx', import.meta.url), 'utf8')

describe('the lightness slider of the theme editor', () => {
  it('runs over the lightness of the pad, top to bottom', () => {
    const top = Math.round(hexToHsl(colorAtPadPoint(0.5, 0, 0.8)).l * 100)
    const bottom = Math.round(hexToHsl(colorAtPadPoint(0.5, 1, 0.8)).l * 100)
    expect(LIGHTNESS_RANGE.max).toBe(top)
    expect(LIGHTNESS_RANGE.min).toBe(bottom)
  })

  it('puts the colour on the pad at its two ends: the dot stays on the pad, hue and saturation kept', () => {
    const start = { h: 200, s: 0.7, l: 0.5 }
    const low = padPointOf(hslToHex({ ...start, l: LIGHTNESS_RANGE.min / 100 }))
    const high = padPointOf(hslToHex({ ...start, l: LIGHTNESS_RANGE.max / 100 }))
    expect(low.y).toBeGreaterThan(0.97)
    expect(high.y).toBeLessThan(0.03)
    expect(Math.abs(low.x - 200 / 360)).toBeLessThan(0.02)
  })

  it('is a range input of the editor, named with the lightness in percent, that moves the selected colour with its hue and saturation kept', () => {
    const slider = /<label>\s*\{t\('theme-panel\.luminosite', \{ value: Math\.round\(hsl\.l \* 100\) \}\)\}\s*<input([\s\S]*?)\/>/.exec(source)?.[1] ?? ''
    expect(slider).toContain('type="range"')
    expect(slider).toContain('min={LIGHTNESS_RANGE.min}')
    expect(slider).toContain('max={LIGHTNESS_RANGE.max}')
    expect(slider).toContain('disabled={!canEditSelected}')
    expect(slider).toMatch(/moveColor\(index, hslToHex\(\{ \.\.\.hsl, l: Number\(e\.target\.value\) \/ 100 \}\)\)/)
  })
})

// The window is one flat colour (§ 18.3): the gradient settings no longer do anything, so the editor does not offer them. A theme saved before still carries them.
describe('the gradient settings of the theme editor', () => {
  it('offers no strength, direction, harmony or colour-count control, and no pad button to add a colour', () => {
    expect(source).not.toMatch(/intensity|\.angle|withColorCount|withHarmony|HARMONIES|MAX_THEME_COLORS|pad-count/)
  })

  const OLD = cleanTheme({ baseColors: ['#336699', '#aa5500', '#00aa55'], harmony: 'custom', angle: 200, intensity: 0.8, overlay: 'fine', noise: 0.3, appearance: 'dark' })

  it('still reads and exports a theme saved with a gradient, to the same code', () => {
    expect(OLD).toMatchObject({ baseColors: ['#336699', '#aa5500', '#00aa55'], harmony: 'custom', angle: 200, intensity: 0.8 })
    const code = encodeThemeCode(OLD)
    const back = parseThemeCode(code)
    expect(back.ok && back.kind === 'theme' ? back.theme : null).toEqual(OLD)
    expect(encodeThemeCode(OLD)).toBe(code)
  })

  it('keeps the gradient data of a theme when the first colour is edited', () => {
    const patch = withColorAt(OLD, 0, '#ff0000')
    const next = cleanTheme({ ...OLD, ...patch })
    expect(next).toMatchObject({ angle: 200, intensity: 0.8, harmony: 'custom' })
    expect(next.baseColors).toEqual(['#ff0000', '#aa5500', '#00aa55'])
  })
})
