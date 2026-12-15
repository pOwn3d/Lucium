// The roles of a theme (theme-roles.ts): the defaults are the tokens of the stylesheet, every pair of the handoff (jetons/contrastes.txt) is the one
// tested, and each of the twenty ready themes reads once remapped (handoff § 15).

import { describe, expect, it } from 'vitest'
import contrastsText from '../../docs/refonte/jetons/contrastes.txt?raw'
import tokensCss from '../renderer/tokens.css?raw'
import uiTokensCss from '../renderer/ui/ui-tokens.css?raw'
import { contrastRatio } from './contrast'
import { tokenValues, type Scheme } from './design-tokens'
import { defaultTheme, hexToHsl, luminance } from './theme'
import { READY_THEMES } from './theme-presets'
import { DEFAULT_ROLES, ROLE_NAMES, ROLE_PAIRS, SHARED_NAMES, adjustUntil, deriveRoles, fixRoles, readyThemeRoleVars, roleFailures, roleVars, themeRoles, type RoleName } from './theme-roles'

const SCHEMES: readonly Scheme[] = ['light', 'dark']
const values = (scheme: Scheme, scopes: string[] = ['.lu']) => tokenValues([tokensCss, uiTokensCss], { scheme, hue: 250, scopes })
const squash = (text: string): string => text.replace(/\s+/g, '').toLowerCase()
const asScheme = (appearance: string): Scheme => (appearance === 'light' ? 'light' : 'dark')

describe('the default roles', () => {
  it.each(SCHEMES)('are the tokens of ui-tokens.css in the %s scheme', (scheme) => {
    const worked = values(scheme)
    for (const name of ROLE_NAMES) expect(squash(worked.get(`--${name}`) ?? ''), `${scheme} --${name}`).toBe(squash(DEFAULT_ROLES[scheme][name]))
  })

  it.each(SCHEMES)('pass every pair, and are not moved by the repair, in the %s scheme', (scheme) => {
    expect(roleFailures(DEFAULT_ROLES[scheme])).toEqual([])
    const { roles, changed } = fixRoles(DEFAULT_ROLES[scheme])
    expect(changed).toEqual([])
    expect(roles).toEqual(DEFAULT_ROLES[scheme])
  })
})

describe('the pairs of the handoff (jetons/contrastes.txt)', () => {
  const lines = contrastsText.split('\n').filter((line) => line.trim() !== '')
  const ROLE_LINE = /^(light|dark)\s+(\S+)\s+sur\s+(\S+)\s+([\d.]+):1 \(min ([\d.]+)\)/
  const SPACE_LINE = /^(light|dark)\s+espace\s+(\S+)\s+(.+?)\s+([\d.]+):1 \(min ([\d.]+)\)/
  /** What each line of a space colour measures: the foreground and the ground, as tokens. */
  const SPACE_MEASURES: Record<string, [string, string]> = {
    'texte sur la barre': ['texte', 'espace'],
    'texte-2 sur la barre': ['texte-2', 'espace'],
    "glyphe d'espace": ['espace-glyphe', 'espace'],
    "icône sur l'espace actif": ['sur-espace-plein', 'espace-plein']
  }

  it('has the 138 lines the handoff counts, and every one is read here', () => {
    const roleLines = lines.filter((line) => ROLE_LINE.test(line))
    const spaceLines = lines.filter((line) => SPACE_LINE.test(line))
    expect(roleLines).toHaveLength(ROLE_PAIRS.length * SCHEMES.length)
    expect(spaceLines).toHaveLength(80)
    expect(roleLines.length + spaceLines.length).toBe(lines.length)
  })

  it('is the list of pairs the code checks, with the same minimum, and the ratios of the default roles', () => {
    for (const line of lines) {
      const match = ROLE_LINE.exec(line)
      if (!match) continue
      const [, scheme, fg, bg, ratio, min] = match as unknown as [string, Scheme, RoleName, RoleName, string, string]
      const pair = ROLE_PAIRS.find((candidate) => candidate.fg === fg && candidate.bg === bg)
      expect(pair, line).toBeDefined()
      expect(pair!.min, line).toBe(Number(min))
      expect(Math.abs(contrastRatio(DEFAULT_ROLES[scheme][fg], DEFAULT_ROLES[scheme][bg]) - Number(ratio)), line).toBeLessThan(0.02)
    }
  })

  it('holds for the ten colours of space in both schemes, as the stylesheet has them', () => {
    let checked = 0
    for (const line of lines) {
      const match = SPACE_LINE.exec(line)
      if (!match) continue
      const [, scheme, space, what, ratio, min] = match as unknown as [string, Scheme, string, string, string, string]
      const measure = SPACE_MEASURES[what!]
      expect(measure, line).toBeDefined()
      const worked = values(scheme, ['.lu', `.espace-${space}`])
      const actual = contrastRatio(worked.get(`--${measure![0]}`)!, worked.get(`--${measure![1]}`)!)
      expect(Math.abs(actual - Number(ratio)), line).toBeLessThan(0.02)
      expect(actual, line).toBeGreaterThanOrEqual(Number(min))
      checked++
    }
    expect(checked).toBe(80)
  })
})

describe('adjustUntil', () => {
  it('leaves a colour that reads where it is', () => {
    expect(adjustUntil('#1B1A24', ['#FFFFFF'], 4.5)).toBe('#1B1A24')
  })

  it('moves a colour away from its ground, on its own hue, until it reads', () => {
    const darker = adjustUntil('#FFFF00', ['#FFFFFF'], 4.5)
    expect(contrastRatio(darker, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
    expect(luminance(darker)).toBeLessThan(luminance('#FFFF00'))
    expect(Math.abs(hexToHsl(darker).h - 60)).toBeLessThan(6)
    const lighter = adjustUntil('#333355', ['#1E1E25'], 4.5)
    expect(contrastRatio(lighter, '#1E1E25')).toBeGreaterThanOrEqual(4.5)
    expect(luminance(lighter)).toBeGreaterThan(luminance('#333355'))
  })

  it('ends on black or white when no step reads', () => {
    expect(['#000000', '#ffffff']).toContain(adjustUntil('#777777', ['#FFFFFF', '#000000'], 4.5))
  })
})

describe('the repair of a set of roles', () => {
  it('moves an accent that does not read on its ground, and says which role moved', () => {
    const raw = deriveRoles({ fenetre: '#FFFFFF', accent: '#FFFF00' }, 'light')
    expect(roleFailures(raw).map((failure) => failure.fg)).toContain('accent')
    const { roles, changed } = fixRoles(raw)
    expect(roleFailures(roles)).toEqual([])
    expect(changed).toContain('accent')
    expect(changed).not.toContain('fenetre')
    expect(roles.fenetre).toBe(raw.fenetre)
  })

  it('chooses the text of a button by the colour under it', () => {
    const { roles } = fixRoles(deriveRoles({ fenetre: '#282A36', accent: '#BD93F9' }, 'dark'))
    expect(contrastRatio(roles['sur-accent'], roles.accent)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(roles['sur-danger'], roles.danger)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('the twenty themes', () => {
  it('are twenty', () => {
    expect(READY_THEMES).toHaveLength(20)
  })

  it.each(READY_THEMES.map((ready) => [ready.id, ready] as const))('%s reads, in every pair, once remapped', (_id, ready) => {
    const appearance = asScheme(ready.theme.appearance)
    const { roles } = themeRoles(ready.theme, appearance)
    expect(roleFailures(roles)).toEqual([])
    // The palette's own background is the ground of the window, and the grounds are never moved to make a text read.
    expect(roles.fenetre).toBe(ready.background.toUpperCase())
    // The text is one of the scheme: light on a dark theme, dark on a light one.
    expect(luminance(roles.texte) > luminance(roles.fenetre)).toBe(appearance === 'dark')
  })

  it.each(READY_THEMES.map((ready) => [ready.id, ready] as const))('%s gives its roles to the window, the six shared names apart', (_id, ready) => {
    const vars = readyThemeRoleVars(ready.theme, asScheme(ready.theme.appearance))
    expect(Object.keys(vars)).toHaveLength(ROLE_NAMES.length)
    expect(vars['--fenetre']).toBe(ready.background.toUpperCase())
    for (const name of SHARED_NAMES) {
      expect(vars[`--theme-${name}`], name).toBeDefined()
      expect(vars[`--${name}`], name).toBeUndefined()
    }
  })

  it('leave any other theme to the stylesheet', () => {
    expect(readyThemeRoleVars(defaultTheme(), 'light')).toEqual({})
    expect(readyThemeRoleVars(defaultTheme(), 'dark')).toEqual({})
  })

  it('give the same object for the same theme, which the window asks at every render', () => {
    const theme = READY_THEMES[0]!.theme
    expect(readyThemeRoleVars(theme, 'dark')).toBe(readyThemeRoleVars(theme, 'dark'))
  })
})

describe('roleVars', () => {
  it('names every role, the six already taken by the old stylesheet under --theme-', () => {
    const vars = roleVars(DEFAULT_ROLES.light)
    expect(Object.keys(vars).sort()).toEqual(ROLE_NAMES.map((name) => (SHARED_NAMES.includes(name) ? `--theme-${name}` : `--${name}`)).sort())
    expect(vars['--theme-accent']).toBe(DEFAULT_ROLES.light.accent)
    expect(vars['--texte']).toBe(DEFAULT_ROLES.light.texte)
  })
})
