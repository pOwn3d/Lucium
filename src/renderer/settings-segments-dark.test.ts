// The chosen segment of a preset (settings-presets.css) is lighter than what carries it, in dark as in light: on a tile, the card colour read
// darker than its neighbours. Measured on the palette Settings really loads (tokens.css, then roles.css). In dark it follows « Refuser pour moi » (ui.css): no track, a lifted fill and the decorative line.

import { describe, expect, it } from 'vitest'
import tokensCss from './tokens.css?raw'
import rolesCss from './roles.css?raw'
import presetsCss from './settings-presets.css?raw'
import { AA_TEXT, compositeOver, contrastRatio, relativeLuminance } from '@shared/contrast'
import { colorOf, tokenValues, type Scheme } from '@shared/design-tokens'

const declared = (selector: RegExp): string => /(?:^|;)\s*background:\s*([^;]+)/.exec(selector.exec(presetsCss)![1]!)![1]!.trim()

function paint(scheme: Scheme) {
  const values = tokenValues([tokensCss, rolesCss], { scheme, hue: 222 })
  const card = colorOf(values, 'var(--surface)', scheme)
  const track = compositeOver(colorOf(values, declared(/\.preset-buttons \{([^}]*)\}/), scheme), card)
  const chosen = compositeOver(colorOf(values, declared(/\.preset-buttons > button\[aria-checked='true'\] \{([^}]*)\}/), scheme), track)
  return { values, card, track, chosen, text: colorOf(values, 'var(--text)', scheme) }
}

describe('the chosen segment of a preset', () => {
  it.each(['light', 'dark'] as const)('is lighter than its track and reads at 4.5:1 or more, in the %s scheme', (scheme) => {
    const { track, chosen, text } = paint(scheme)
    expect(relativeLuminance(chosen)).toBeGreaterThan(relativeLuminance(track))
    expect(contrastRatio(text, chosen)).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('keeps the light scheme as it was: the card colour on a tile', () => {
    const { values, card, track, chosen } = paint('light')
    expect(chosen).toEqual(card)
    expect(track).toEqual(compositeOver(colorOf(values, 'var(--tile)', 'light'), card))
  })
})
