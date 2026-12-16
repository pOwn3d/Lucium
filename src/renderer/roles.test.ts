// The old names of the tokens read with the roles of the handoff (roles.css, on top of tokens.css): the text pairs of the design tokens stay readable.

import { describe, expect, it } from 'vitest'
import { TOKEN_PAIRS, pairRatio, tokenValues, type Scheme } from '@shared/design-tokens'
import rolesCss from './roles.css?raw'
import tokensCss from './tokens.css?raw'
import pageAnnotate from './page-annotate-command.ts?raw'
import main from './main.tsx?raw'
import overlay from './overlay.tsx?raw'
import settings from './settings.tsx?raw'

const css = `${tokensCss}\n${rolesCss}`
const SCHEMES: readonly Scheme[] = ['light', 'dark']

describe('the old names of the tokens with the roles of the handoff', () => {
  it.each(SCHEMES)('keep every pair readable in %s, with and without "Increase contrast"', (scheme) => {
    for (const contrast of [undefined, true, 'forced'] as const) {
      const values = tokenValues(css, { scheme, hue: 250, contrast })
      const low = TOKEN_PAIRS.filter((pair) => pairRatio(values, pair, scheme) < pair.min).map((pair) => `${pair.fg} on ${pair.bg}`)
      expect(low, String(contrast)).toEqual([])
    }
  })

  it('give the capture bar, the sheets and the Settings the fixed accent, whatever the hue of the space', () => {
    for (const hue of [0, 140, 250]) expect(tokenValues(css, { scheme: 'light', hue }).get('--accent')).toMatch(/#3D2BD0/i)
  })

  it('are loaded by the React surfaces and left out of the page annotation bar', () => {
    for (const entry of [main, overlay, settings]) expect(entry).toContain("import './roles.css'")
    expect(pageAnnotate).not.toContain('roles.css')
  })
})
