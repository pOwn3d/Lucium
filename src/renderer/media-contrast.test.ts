// The media player of the sidebar and the bar of the floating video window are on fixed colours (a navy, a fade over the video): what is
// written or drawn there is measured from the sheets themselves. A control that still works keeps 3:1, a text 4.5:1, whatever the video.

import { describe, expect, it } from 'vitest'
import { AA_CONTROL, AA_TEXT, contrastRatio, parseColor, type Rgba } from '@shared/contrast'
import { colorOf, tokenValues } from '@shared/design-tokens'
import floatingVideo from './floating-video.css?raw'
import mediaPlayer from './media-player.css?raw'
import palette from './palette.css?raw'
import tokensCss from './tokens.css?raw'

/** The declarations of the rules whose selector is exactly `selector`. */
const ruleOf = (css: string, selector: string): string =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) => selectors!.split(',').some((one) => one.trim() === selector)).map(([, , body]) => body!).join(' ')

/** The colour of a custom property of the fixed palette. */
function fixed(name: string): Rgba {
  const value = new RegExp(`${name}:\\s*([^;]+);`).exec(palette)?.[1]
  const colour = value ? parseColor(value) : null
  if (!colour) throw new Error(`no colour ${name} in palette.css`)
  return colour
}

/** The value of `property` in a rule, a `var(--fixed-…)` read from the palette. */
const colourOf = (rule: string, property: string): Rgba => fixed(new RegExp(`(?:^|[\\s;])${property}:\\s*var\\((--fixed-[0-9a-f-]+)\\)`).exec(rule)![1]!)
const opacityOf = (rule: string): number => Number(/opacity:\s*([\d.]+)/.exec(rule)?.[1] ?? NaN)
const withAlpha = (colour: Rgba, alpha: number): Rgba => ({ ...colour, a: colour.a * alpha })

/** The value a rule gives a property, as written (`var(--text-2)`); null when it gives none. */
const valueOf = (rule: string, property: string): string | null => new RegExp(`(?:^|[\\s;])${property}:\\s*([^;]+?)\\s*(?:;|$)`).exec(rule)?.[1] ?? null

describe('the media player of the sidebar', () => {
  // The bar follows the theme (it was a fixed navy in both): the roles of the tokens, measured in the light and in the dark appearance.
  const SCHEMES = ['light', 'dark'] as const
  // The ground of the bar is the surface-2 of the theme (§ 18.4).
  const surface = (scheme: (typeof SCHEMES)[number], contrast = false): Rgba => colorOf(tokenValues(tokensCss, { scheme, hue: 250, contrast }), 'var(--surface-2)', scheme)
  const ink = (scheme: (typeof SCHEMES)[number], role: string, contrast = false): Rgba => colorOf(tokenValues(tokensCss, { scheme, hue: 250, contrast }), role, scheme)

  it('is written on the roles of the theme: the surface, the text, the accent and the lines, no fixed navy or white', () => {
    expect(valueOf(ruleOf(mediaPlayer, '.media-player'), 'color')).toBe('var(--text-2)')
    expect(valueOf(ruleOf(mediaPlayer, '.media-player .mp-clip'), 'background')).toBe('var(--surface)')
    expect(valueOf(ruleOf(mediaPlayer, '.media-player .mp-clip'), 'box-shadow')).toBe('var(--shadow-s), inset 0 0 0 1px var(--line)')
    expect(valueOf(ruleOf(mediaPlayer, '.media-player .mp-title'), 'color')).toBe('var(--text)')
    expect(valueOf(ruleOf(mediaPlayer, '.media-player .mp-button:hover'), 'background')).toBe('var(--tile-hover)')
    expect(valueOf(ruleOf(mediaPlayer, '.media-player .mp-track'), 'background')).toBe('var(--line-strong)')
    expect(valueOf(ruleOf(mediaPlayer, '.media-player .mp-fill'), 'background')).toBe('var(--accent)')
    // The only fixed colour left is the shadow under the thumb, which is black at 25 % on any ground.
    const code = mediaPlayer.replace(/\/\*[\s\S]*?\*\//g, '')
    expect([...code.matchAll(/var\((--fixed-[0-9a-f-]+)\)/g)].map((found) => found[1])).toEqual(['--fixed-000000-25'])
  })

  it('does not draw the three-sided ring of the navy: the ring of the theme goes all round', () => {
    expect(valueOf(ruleOf(mediaPlayer, '.media-player .mp-clip::after'), 'display')).toBe('none')
  })

  it('shows the keyboard with the ring of the token on its buttons and on its slider', () => {
    expect(ruleOf(mediaPlayer, '.media-player .mp-button:focus-visible')).toMatch(/outline:\s*var\(--focus-width\) solid var\(--focus\)/)
    expect(ruleOf(mediaPlayer, '.media-player .mp-slider:focus-visible .mp-thumb')).toMatch(/outline:\s*var\(--focus-width\) solid var\(--focus\)/)
  })

  it('keeps the pause of a muted tab at 3:1 on its surface in both appearances: the button still pauses, it is not one that cannot act', () => {
    const quiet = opacityOf(ruleOf(mediaPlayer, '.media-player .mp-button.quiet > *'))
    for (const scheme of SCHEMES) for (const contrast of [false, true]) expect(contrastRatio(withAlpha(ink(scheme, 'var(--text-2)', contrast), quiet), surface(scheme, contrast)), `${scheme}${contrast ? ' +contrast' : ''}`).toBeGreaterThanOrEqual(AA_CONTROL)
  })

  it('draws a button that cannot act fainter than one that works', () => {
    expect(opacityOf(ruleOf(mediaPlayer, '.media-player .mp-button.dim > *'))).toBeLessThan(opacityOf(ruleOf(mediaPlayer, '.media-player .mp-button.quiet > *')))
  })

  it('reads at 4.5:1 on its surface in both appearances: the title, the speed, and 3:1 for the thumb and the fill of the slider', () => {
    for (const scheme of SCHEMES) {
      const ground = surface(scheme)
      expect(contrastRatio(ink(scheme, 'var(--text)'), ground), `title ${scheme}`).toBeGreaterThanOrEqual(AA_TEXT)
      expect(contrastRatio(ink(scheme, 'var(--text-2)'), ground), `speed ${scheme}`).toBeGreaterThanOrEqual(AA_TEXT)
      // The site under the title is the third text colour (§ 18.4), also at 4.5:1 on the bar.
      expect(valueOf(ruleOf(mediaPlayer, '.media-player .mp-origin'), 'color')).toBe('var(--text-3)')
      expect(contrastRatio(ink(scheme, 'var(--text-3)'), ground), `site ${scheme}`).toBeGreaterThanOrEqual(AA_TEXT)
      expect(valueOf(ruleOf(mediaPlayer, '.media-player .mp-thumb'), 'background'), 'thumb').toBe('var(--text-2)')
      expect(contrastRatio(ink(scheme, 'var(--text-2)'), ground), `thumb ${scheme}`).toBeGreaterThanOrEqual(AA_CONTROL)
      expect(contrastRatio(ink(scheme, 'var(--accent)'), ground), `fill ${scheme}`).toBeGreaterThanOrEqual(AA_CONTROL)
    }
  })
})

describe('the bar of the floating video window', () => {
  it('writes « Revenir au direct » at 4.5:1 on the red it takes under the pointer', () => {
    const live = ruleOf(floatingVideo, '.fv-live')
    expect(contrastRatio(colourOf(live, 'color'), colourOf(live, 'background'))).toBeGreaterThanOrEqual(AA_TEXT)
    expect(contrastRatio(colourOf(live, 'color'), colourOf(ruleOf(floatingVideo, 'button.fv-live.behind:hover'), 'background'))).toBeGreaterThanOrEqual(AA_TEXT)
  })
})
