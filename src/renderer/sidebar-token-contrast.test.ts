// The contrast of the sidebar on the tokens of the redesign (SPEC § 16), measured for every colour a space can have, the twenty ready themes included: the inks the
// window repairs for the colour of the space (shared/theme-roles.ts, `spaceInkVars`), and the grounds the tokens put under them (a tile, the raised tab).

import { describe, expect, it } from 'vitest'
import { compositeOver, contrastRatio, parseColor, AA_TEXT, type Rgba } from '@shared/contrast'
import { colorOf, tokenValues, type Scheme } from '@shared/design-tokens'
import { presetTheme } from '@shared/space-creation'
import { cleanTheme, defaultTheme, hslToHex, resolveAppearance, type SpaceTheme } from '@shared/theme'
import { NAMED_COLORS } from '@shared/theme-colors'
import { READY_THEMES } from '@shared/theme-presets'
import { readyThemeRoleVars, spaceColorVars, spaceInkVars } from '@shared/theme-roles'
import tokensCss from './tokens.css?raw'
import uiTokensCss from './ui/ui-tokens.css?raw'

const only = (hex: string): SpaceTheme => cleanTheme({ ...defaultTheme(), baseColors: [hex], harmony: 'custom' })
const THEMES: Array<{ id: string; theme: SpaceTheme }> = [
  ...NAMED_COLORS.map((named) => ({ id: named.id, theme: presetTheme(named.hex) })),
  ...['#000000', '#ffffff', ...Array.from({ length: 24 }, (_, i) => hslToHex({ h: i * 15, s: 1, l: 0.5 }))].map((hex) => ({ id: hex, theme: only(hex) })),
  ...READY_THEMES.map((ready) => ({ id: ready.name, theme: ready.theme }))
]

type Inks = (theme: SpaceTheme, scheme: Scheme) => Record<string, string>

/** Every pair of the sidebar under 4.5:1, with the inks the window gives. */
function failures(inks: Inks = spaceInkVars): string[] {
  const lines: string[] = []
  for (const { id, theme } of THEMES) {
    // A theme with an appearance of its own is only ever drawn in that one.
    for (const scheme of new Set([false, true].map((systemDark) => resolveAppearance(theme, systemDark)))) {
      const inline = { ...readyThemeRoleVars(theme, scheme), ...spaceColorVars(theme, scheme), ...inks(theme, scheme) }
      const inlined = `.shell { ${Object.entries(inline).map(([name, value]) => `${name}: ${value}`).join('; ')} }`
      const values = tokenValues([tokensCss, uiTokensCss, inlined], { scheme, hue: 250, scopes: ['.sidebar'] })
      const of = (expression: string): Rgba => colorOf(values, expression, scheme)
      const space = parseColor(inline['--espace']!)!
      const text = of('var(--space-texte, var(--texte))')
      const dim = of('var(--space-texte-2, var(--texte-2))')
      const grounds: Array<[string, Rgba, Array<[string, Rgba]>]> = [
        ['the space', space, [['text', text], ['second text', dim]]],
        ['a row under the pointer', compositeOver(of('var(--survol)'), space), [['text', text], ['second text', dim]]],
        ['a row pressed', compositeOver(of('var(--presse)'), space), [['text', text], ['second text', dim]]],
        ['the tile of a favourite', of('var(--surface-2)'), [['text', text], ['second text', dim]]],
        // The raised tab has its own inks.
        ['the tab on screen', of('var(--surface-relief)'), [['text', of('var(--texte)')], ['second text', of('var(--texte-2)')]]]
      ]
      for (const [ground, under, written] of grounds) {
        for (const [name, ink] of written) {
          const ratio = contrastRatio(ink, under)
          if (ratio < AA_TEXT) lines.push(`${name} on ${ground} (${id}, ${scheme}): ${ratio.toFixed(2)}:1`)
        }
      }
    }
  }
  return lines
}

describe('the sidebar on the tokens of the redesign', () => {
  it('reads at 4.5:1 for every colour of a space and every ready theme, in both appearances', () => {
    expect(THEMES.length).toBeGreaterThan(50)
    expect(failures().slice(0, 8)).toEqual([])
  })

  it('measures what it says: without the repair, the second text fails on a pressed row of a space in black', () => {
    expect(failures(() => ({})).join('\n')).toMatch(/second text on a row pressed \(#000000, light\)/)
  })
})
