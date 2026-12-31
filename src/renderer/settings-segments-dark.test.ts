// The segments of a preset (settings-presets.css) and those of `Segmented` (ui.css) are one model: no rail, a chosen part with the lifted fill and the decorative line, in both
// schemes. Measured on the palette Settings really loads (tokens.css, then roles.css).

import { describe, expect, it } from 'vitest'
import tokensCss from './tokens.css?raw'
import rolesCss from './roles.css?raw'
import presetsCss from './settings-presets.css?raw'
import uiCss from './ui/ui.css?raw'
import { AA_TEXT, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues } from '@shared/design-tokens'

const declared = (css: string, selector: RegExp, property: string): string => new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`).exec(selector.exec(css)![1]!)![1]!.trim()
const CHOSEN = /\.preset-buttons > button\[aria-checked='true'\] \{([^}]*)\}/

describe('the chosen segment of a preset', () => {
  it('has the drawing of the segmented control: its ground, its fill and its contour', () => {
    const segmented = /\.lu-segmented button\[aria-checked='true'\][^{]*\{([^}]*)\}/
    expect(declared(presetsCss, /\.preset-buttons \{([^}]*)\}/, 'background')).toBe('transparent')
    for (const property of ['background', 'box-shadow']) expect(declared(presetsCss, CHOSEN, property), property).toBe(declared(uiCss, segmented, property))
  })

  it.each(['light', 'dark'] as const)('reads at 4.5:1 or more, in the %s scheme', (scheme) => {
    const values = tokenValues([tokensCss, rolesCss], { scheme, hue: 222 })
    expect(contrastRatio(colorOf(values, 'var(--text)', scheme), colorOf(values, declared(presetsCss, CHOSEN, 'background'), scheme))).toBeGreaterThanOrEqual(AA_TEXT)
  })
})
