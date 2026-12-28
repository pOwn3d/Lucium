// The pairs of the tokens the audit found just under the threshold (A11Y-05, UX-57), for every hue a space can have.

import { describe, expect, it } from 'vitest'
import { compositeOver, contrastRatio, type Rgba } from '@shared/contrast'
import { colorOf, tokenValues, type Scheme } from '@shared/design-tokens'
import tokensCss from './tokens.css?raw'
import uiTokensCss from './ui/ui-tokens.css?raw'

type Of = (expression: string) => Rgba

/** The lowest ratio of a pair over every hue and both schemes. */
function worst(pair: (of: Of) => [Rgba, Rgba], schemes: Scheme[] = ['light', 'dark']): number {
  let low = Infinity
  for (const scheme of schemes) {
    for (let hue = 0; hue < 360; hue += 5) {
      const values = tokenValues([tokensCss, uiTokensCss], { scheme, hue, scopes: [] })
      const [ink, ground] = pair((expression) => colorOf(values, expression, scheme))
      low = Math.min(low, contrastRatio(ink, ground))
    }
  }
  return low
}

describe('the faint inks and lines on the grounds that are not the plain surface', () => {
  it('gives a row under the pointer, pressed or chosen, the second ink in place of the faintest', () => {
    expect(tokensCss).toMatch(/:where\(:hover, :active, \[aria-selected='true'\][^{]*\{\s*--text-3: var\(--text-2\);\s*--texte-3: var\(--texte-2\);/)
    for (const [ground, under] of [['--survol', '--surface-2'], ['--presse', '--surface-2'], ['--survol', '--fenetre']]) {
      expect(worst((of) => [of('var(--texte-2)'), compositeOver(of(`var(${ground})`), of(`var(${under})`))]), `${ground} on ${under}`).toBeGreaterThanOrEqual(4.5)
    }
    expect(worst((of) => [of('var(--texte-2)'), of('var(--accent-soft)')])).toBeGreaterThanOrEqual(4.5)
  })

  it('draws the contour of a field at 3:1 on a sunken field', () => {
    expect(worst((of) => [of('var(--line-strong)'), of('var(--surface-3)')])).toBeGreaterThanOrEqual(3)
  })

  it('writes the info colour at 4.5:1 on a sunken field', () => {
    expect(worst((of) => [of('var(--info)'), of('var(--surface-3)')])).toBeGreaterThanOrEqual(4.5)
  })
})
