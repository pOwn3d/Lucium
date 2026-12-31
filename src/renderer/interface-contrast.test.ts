// The colours the interface review asked for (LUC-1152), measured on the roles of tokens.css in both schemes: a text at 4.5:1, a mark of the interface at 3:1.

import { describe, expect, it } from 'vitest'
import { AA_TEXT, compositeOver, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues } from '@shared/design-tokens'
import tokensCss from './tokens.css?raw'
import rolesCss from './roles.css?raw'
import uiCss from './ui/ui.css?raw'
import primitivesCss from './templates/primitives.css?raw'

const SCHEMES = ['light', 'dark'] as const
const ruleOf = (css: string, start: string): string => css.slice(css.indexOf('{', css.indexOf(start)) + 1, css.indexOf('}', css.indexOf(start)))
const declared = (rule: string, property: string): string => new RegExp(`(?:^|[;{\\s])${property}:\\s*([^;]+)`).exec(rule)![1]!.trim()

describe.each(SCHEMES)('in the %s scheme', (scheme) => {
  const values = tokenValues([tokensCss, rolesCss], { scheme, hue: 222 })
  const color = (value: string) => colorOf(values, value, scheme)
  const surface = color('var(--surface)')

  it('the main action that waits for a choice keeps 45 % of the accent and reads', () => {
    for (const rule of [ruleOf(uiCss, '.lu-btn.primary:disabled'), ruleOf(primitivesCss, '\n.tk-btn.primary:disabled')]) {
      expect(rule).toContain('color-mix(in srgb, var(--accent) 45%, var(--surface))')
      const accent = color('var(--accent)')
      const ground = compositeOver({ ...accent, a: 0.45 }, surface)
      expect(contrastRatio(color(declared(rule, 'color')), ground)).toBeGreaterThanOrEqual(AA_TEXT)
    }
  })

  it('the example of an empty field reads, and is not the ink of what is typed', () => {
    for (const rule of [ruleOf(uiCss, '.lu input::placeholder'), ruleOf(primitivesCss, '.tk-field::placeholder')]) {
      const ink = color(declared(rule, 'color'))
      expect(contrastRatio(ink, surface)).toBeGreaterThanOrEqual(AA_TEXT)
      expect(contrastRatio(ink, surface)).toBeLessThan(contrastRatio(color('var(--texte)'), surface))
      expect(declared(rule, 'color')).toMatch(/3\)$/)
    }
  })

  it('« Nouveau », a warning and a danger read on the ground', () => {
    for (const role of ['--texte-2', '--attention', '--danger', '--focus']) expect(contrastRatio(color(`var(${role})`), surface), role).toBeGreaterThanOrEqual(role === '--focus' ? 3 : AA_TEXT)
  })
})
