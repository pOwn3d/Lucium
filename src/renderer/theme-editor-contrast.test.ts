// The links of the theme panel read at 4.5:1 or more, the disabled one too: « Appliquer à tous les espaces » is disabled with one space only, and
// at 0.4 opacity nobody could read what it was (WCAG 1.4.3 exempts it; the label still has to be found).

import { describe, expect, it } from 'vitest'
import tokensCss from './tokens.css?raw'
import rolesCss from './roles.css?raw'
import themeCss from './theme-editor.css?raw'
import { AA_TEXT, compositeOver, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues, type Scheme } from '@shared/design-tokens'

const body = (selector: string): string => new RegExp(`\\n${selector.replace(/[.()]/g, '\\$&')} \\{([^}]*)\\}`).exec(themeCss)![1]!
const declared = (rule: string, property: string): string | undefined => new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`).exec(rule)?.[1]?.trim()

function ratio(scheme: Scheme, state: 'rest' | 'hover' | 'disabled'): number {
  const values = tokenValues([tokensCss, rolesCss], { scheme, hue: 222 })
  const link = body('.theme-pop .tp-link')
  const own = state === 'disabled' ? body('.theme-pop .tp-link:disabled') : ''
  const panel = colorOf(values, 'var(--surface)', scheme)
  const ground = state === 'hover' ? compositeOver(colorOf(values, declared(body('.theme-pop .tp-link:hover:not(:disabled)'), 'background')!, scheme), panel) : panel
  const ink = colorOf(values, declared(own, 'color') ?? declared(link, 'color')!, scheme)
  return contrastRatio({ ...ink, a: ink.a * Number(declared(own, 'opacity') ?? 1) }, ground)
}

describe('a link of the theme panel', () => {
  it.each(['light', 'dark'] as const)('reads at 4.5:1 or more at rest, on hover and disabled, in the %s scheme', (scheme) => {
    for (const state of ['rest', 'hover', 'disabled'] as const) expect(ratio(scheme, state), state).toBeGreaterThanOrEqual(AA_TEXT)
  })
})
