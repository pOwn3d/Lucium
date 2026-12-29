// One look for a button, whatever the family of classes that draws it (UX-48 of the audit): `.lu-btn` (ui/ui.css), `.button` (styles.css) and `.tk-btn`
// (templates/primitives.css) take the same tokens for the same role, no sheet gives them another, and their words read at 4.5:1 in every state (WCAG 1.4.3).

import { describe, expect, it } from 'vitest'
import tokensCss from './tokens.css?raw'
import rolesCss from './roles.css?raw'
import { AA_TEXT, compositeOver, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues, type Scheme } from '@shared/design-tokens'

const sheets = import.meta.glob('./**/*.css', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const rulesOf = (css: string) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((rule) => ({ selectors: rule[1]!.split(/,(?![^(]*\))/).map((one) => one.trim()), body: rule[2]! }))

type Family = { sheet: string; base: string; off: string; roles: Record<'secondary' | 'primary' | 'danger', string[]> }
const FAMILIES: Record<string, Family> = {
  'lu-btn': { sheet: './ui/ui.css', base: '.lu-btn', off: ".lu-btn[aria-disabled='true']", roles: { secondary: ['.lu-btn.secondary'], primary: ['.lu-btn.primary'], danger: ['.lu-btn.danger'] } },
  button: { sheet: './styles.css', base: '.button', off: '.button:disabled', roles: { secondary: [], primary: ['.button.primary'], danger: ['.button.primary', '.button.danger'] } },
  'tk-btn': { sheet: './templates/primitives.css', base: '.tk-btn', off: '.tk-btn:disabled', roles: { secondary: [], primary: ['.tk-btn.primary'], danger: ['.tk-btn.primary', '.tk-btn.primary.danger'] } }
}

/** What the rules named say, the later one winning. */
function declared(sheet: string, selectors: string[]): Record<string, string> {
  const found: Record<string, string> = {}
  for (const selector of selectors)
    for (const rule of rulesOf(sheets[sheet]!).filter((one) => one.selectors.includes(selector)))
      for (const part of rule.body.split(';')) {
        const colon = part.indexOf(':')
        if (colon > 0) found[part.slice(0, colon).trim().replace('background-color', 'background')] = part.slice(colon + 1).trim()
      }
  return found
}

const LOOK = {
  secondary: { background: 'var(--surface-2)', color: 'var(--texte)', 'font-weight': 'var(--g-normal)' },
  primary: { background: 'var(--accent)', color: 'var(--sur-accent)', 'font-weight': 'var(--g-fort)' },
  danger: { background: 'var(--danger)', color: 'var(--sur-danger)', 'font-weight': 'var(--g-fort)' }
}

describe.each(Object.entries(FAMILIES))('the buttons « %s »', (_name, family) => {
  // `.lu-btn` takes its ink from the rule it shares with the icon buttons.
  const look = (role: keyof typeof LOOK) => declared(family.sheet, [family.base, ...family.roles[role]])

  it.each(Object.keys(LOOK) as (keyof typeof LOOK)[])('look like every other one: %s', (role) => {
    expect(look(role)).toMatchObject({ ...LOOK[role], 'border-radius': 'var(--r-moyen)' })
    if (role === 'secondary') expect(look(role)['box-shadow']).toBe('inset 0 0 0 1px var(--ligne)')
  })

  it('lay the same wash under the pointer and pressed', () => {
    const rules = rulesOf(sheets[family.sheet]!)
    for (const [state, wash] of [['hover', 'survol'], ['active', 'presse']] as const)
      expect(rules.some((rule) => rule.selectors.some((one) => one.startsWith(`${family.base}:${state}`)) && rule.body.includes(`linear-gradient(var(--${wash}), var(--${wash}))`)), state).toBe(true)
  })

  it.each(['light', 'dark'] as Scheme[])('read at 4.5:1 at rest, under the pointer, pressed and off (%s)', (scheme) => {
    // The panels wear the palette of tokens.css, Settings loads roles.css over it.
    for (const palette of [[tokensCss], [tokensCss, rolesCss]]) {
      const values = tokenValues(palette, { scheme, hue: 222 })
      const page = colorOf(values, 'var(--surface)', scheme)
      for (const role of Object.keys(LOOK) as (keyof typeof LOOK)[]) {
        const { background, color } = look(role)
        const ground = compositeOver(colorOf(values, background!, scheme), page)
        for (const wash of [null, 'survol', 'presse']) {
          const seen = wash ? compositeOver(colorOf(values, `var(--${wash})`, scheme), ground) : ground
          expect(contrastRatio(colorOf(values, color!, scheme), seen), `${role} ${wash ?? 'rest'}`).toBeGreaterThanOrEqual(AA_TEXT)
        }
      }
      const off = declared(family.sheet, [family.off])
      // `button:disabled` of styles.css fades to 35 %: the family takes the fade off, or the ink below is not the one seen.
      if (family.off.endsWith(':disabled')) expect(off['opacity'], 'off').toBe('1')
      expect(contrastRatio(colorOf(values, off['color']!, scheme), colorOf(values, off['background']!, scheme)), 'off').toBeGreaterThanOrEqual(AA_TEXT)
    }
  })
})

describe('a quiet button that removes something', () => {
  it.each(['light', 'dark'] as Scheme[])('is red and read at 4.5:1 on a card and on the ground of a page (%s)', (scheme) => {
    const { color } = declared('./templates/primitives.css', ['.tk-btn.quiet', '.tk-btn.danger'])
    expect(color).toBe('var(--danger)')
    for (const palette of [[tokensCss], [tokensCss, rolesCss]]) {
      const values = tokenValues(palette, { scheme, hue: 222 })
      for (const ground of ['--surface', '--surface-2']) expect(contrastRatio(colorOf(values, color!, scheme), colorOf(values, `var(${ground})`, scheme)), ground).toBeGreaterThanOrEqual(AA_TEXT)
    }
  })
})

describe('no other sheet', () => {
  it('gives a button of its own colours: a panel may place it, not repaint it', () => {
    // Three places draw rows or icons with the same classes: the menu « … » of a row, the button that opens the menu of a space, « Annuler » on the dark notice.
    const elsewhere = /^\.(lu-more-card|sm-panel \.sm-more >|lp-undo) /
    const own = new Set(Object.values(FAMILIES).map((family) => family.sheet))
    const painted = Object.entries(sheets)
      // forced-colors.css hands the colours to the system.
      .filter(([name]) => !own.has(name) && name !== './forced-colors.css')
      .flatMap(([name, css]) =>
        rulesOf(css)
          .filter((rule) => /(^|;)\s*(background(-color)?|border-color|font-weight)\s*:/.test(rule.body))
          .flatMap((rule) => rule.selectors.filter((one) => !elsewhere.test(one) && /\.(button|tk-btn|lu-btn)(\.[\w-]+|:[\w-]+(\([^)]*\))?)*$/.test(one)).map((one) => `${name} ${one}`))
      )
    expect(painted).toEqual([])
  })
})
