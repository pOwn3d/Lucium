// The quiet « danger » button (templates/primitives.css) on hover: its text, read from the rule itself, reaches 4.5:1 on its own 12 % tint, on the surface and on a
// window background, in both schemes (RGAA 3.2, WCAG 1.4.3). Plain `--danger`, then #c93a2f, fell to 4.27:1 (3.97:1 on a window background) in the light scheme.

import { describe, expect, it } from 'vitest'
import tokensCss from './tokens.css?raw'
import primitivesCss from './templates/primitives.css?raw'
import { AA_TEXT, compositeOver, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues, type Scheme } from '@shared/design-tokens'

const RULE = /\.tk-btn\.quiet\.danger:hover:not\(:disabled\)\s*\{([^}]*)\}/

/** The `color` and `background` of the hover rule, as the CSS expressions the stylesheet writes. */
function hoverRule(css: string): { color: string; background: string } {
  const body = RULE.exec(css)?.[1] ?? ''
  const color = /(?:^|;)\s*color:\s*([^;]+)/.exec(body)?.[1]?.trim()
  const background = /background:\s*([^;]+)/.exec(body)?.[1]?.trim()
  if (!color || !background) throw new Error('the hover rule of .tk-btn.quiet.danger is not in primitives.css')
  return { color, background }
}

const ratioOn = (css: string, scheme: Scheme, ground: 'surface' | 'surface-2'): number => {
  const rule = hoverRule(css)
  const values = tokenValues(tokensCss, { scheme, hue: 222 })
  const page = colorOf(values, `var(--${ground})`, scheme)
  return contrastRatio(colorOf(values, rule.color, scheme), compositeOver(colorOf(values, rule.background, scheme), page), page)
}

describe('the quiet danger button on hover', () => {
  it.each([['light'], ['dark']] as const)('reads at 4.5:1 or more in the %s scheme, on the surface and on a window background', (scheme) => {
    expect(ratioOn(primitivesCss, scheme, 'surface')).toBeGreaterThanOrEqual(AA_TEXT)
    expect(ratioOn(primitivesCss, scheme, 'surface-2')).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('would fail with the plain danger colour that the rule had, at the value the token had then', () => {
    const before = primitivesCss.replace(/(\.tk-btn\.quiet\.danger:hover:not\(:disabled\)[^}]*color:\s*)var\(--danger-ink\)/, '$1#c93a2f')
    expect(before).not.toBe(primitivesCss)
    expect(ratioOn(before, 'light', 'surface')).toBeLessThan(AA_TEXT)
  })
})
