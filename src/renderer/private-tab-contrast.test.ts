// The row of a private tab of a normal window is dark in both appearances: its inks must read on it, whatever the window writes on the shell for its theme.
// In the light appearance the title of the active private tab was near-black on the dark row (trials of 1.1.18).

import { describe, expect, it } from 'vitest'
import { compositeOver, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues } from '@shared/design-tokens'
import { themeVars } from '@shared/theme'
import { createInitialState } from '@shared/sidebar'
import sheet from './sidebar.css?raw'
import tokensCss from './tokens.css?raw'
import uiTokensCss from './ui/ui-tokens.css?raw'

const code = sheet.replace(/\/\*[\s\S]*?\*\//g, '')
const rules = [...code.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((r) => ({ selectors: r[1]!.split(',').map((s) => s.trim()), body: r[2]! }))
/** The declarations the sheet gives a selector, the later rule winning. */
const declared = (selector: string): Map<string, string> =>
  new Map(rules.filter((r) => r.selectors.includes(selector)).flatMap((r) => r.body.split(';').map((d) => d.split(/:(.*)/s).map((p) => p.trim())).filter((d) => d[0]).map((d) => [d[0]!, d[1]!] as const)))

const row = declared('.sidebar .tab.private-tab')
const shell = Object.keys(themeVars(createInitialState({ now: 0, newId: () => 'x' }).spaces[0]!.theme, 'light'))
const values = tokenValues([tokensCss, uiTokensCss], { scheme: 'dark', hue: 250 })

/** The colour an ink of the row ends up being: its own declaration, which must not lead back to a colour the window wrote on the shell. */
function ink(name: string): string {
  const value = row.get(name) ?? ''
  const ref = /^var\((--[\w-]+)\)$/.exec(value)?.[1]
  expect(ref, `${name} is set on the row from a token`).toBeDefined()
  expect(shell, `${name} reads ${ref}, which the window overrides with the ink of the light theme`).not.toContain(ref)
  return value
}

const backdrops = ['#ffffff', '#000000']
const ground = (selector: string, backdrop: string, hatched: boolean) => {
  const paint = (expression: string, under: ReturnType<typeof colorOf>) => compositeOver(colorOf(values, expression, 'dark'), under)
  const base = paint(declared(selector).get('background')!, colorOf(values, backdrop, 'dark'))
  return hatched ? paint('var(--ligne)', base) : base
}

describe('the inks of a private tab', () => {
  it('writes the title with an ink the row sets itself', () => {
    expect(declared('.sidebar .tab.private-tab .tab-title').get('color')).toBe('var(--sb-text)')
    ink('--sb-text')
  })

  it.each([
    ['at rest, on its hatching', '.sidebar .tab.private-tab', true],
    ['under the pointer', '.sidebar .tab.private-tab:hover', true],
    ['active', '.sidebar .tab.private-tab.active', false],
    ['selected', '.sidebar .tab.private-tab.selected', false]
  ] as const)('reads at 4.5:1 %s, over a white and over a black space', (_name, selector, hatched) => {
    for (const name of ['--sb-text', '--sb-dim', '--sb-glyph']) {
      const color = colorOf(values, ink(name), 'dark')
      for (const backdrop of backdrops) {
        const under = ground(selector, backdrop, hatched)
        expect(contrastRatio(color, under, under), `${name} over ${backdrop}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
})
