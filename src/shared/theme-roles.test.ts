// The roles of a theme (theme-roles.ts): the defaults are the tokens of the stylesheet, every pair of the handoff (jetons/contrastes.txt) is the one
// tested, and each of the twenty ready themes reads once remapped (handoff § 15).

import { describe, expect, it } from 'vitest'
import contrastsText from '../../docs/refonte/jetons/contrastes.txt?raw'
import tokensCss from '../renderer/tokens.css?raw'
import uiTokensCss from '../renderer/ui/ui-tokens.css?raw'
import { contrastRatio } from './contrast'
import { tokenValues, type Scheme } from './design-tokens'
import { defaultTheme, hexToHsl, hexToRgb, luminance, type SpaceTheme } from './theme'
import { READY_THEMES } from './theme-presets'
import { DEFAULT_ROLES, ROLE_NAMES, ROLE_PAIRS, SHARED_NAMES, SPACE_TOKEN_NAMES, adjustUntil, deriveRoles, fixRoles, readyThemeRoleVars, roleFailures, roleVars, spaceColorVars, spaceTextContrast, spaceTokens, themeNeedsAdjusting, themeRoles, type RoleName } from './theme-roles'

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

describe('the colour of a space (§ 1.2)', () => {
  /** The ten colours of outils/tokens.py (`SPACES`), whose four tokens the stylesheet has as `.espace-<name>`. */
  const NAMED = { sable: '#ECE7DF', rose: '#F4A7BB', lavande: '#B48BC9', corail: '#E05D5D', orange: '#F39C4A', jaune: '#F3C84A', vert: '#5FBE72', turquoise: '#4AB7C9', bleu: '#4B6BD6', nuit: '#2B2F4A' }
  const channels = (hex: string): number[] => [hexToRgb(hex).r, hexToRgb(hex).g, hexToRgb(hex).b]
  /** Python rounds a half to the even number and JavaScript upwards: a channel may differ by one where the calculation lands on a half. */
  const near = (actual: string, expected: string): boolean => channels(actual).every((channel, i) => Math.abs(channel - channels(expected)[i]!) <= 1)

  it.each(Object.entries(NAMED).flatMap(([name, color]) => SCHEMES.map((scheme) => [name, color, scheme] as const)))('gives for %s (%s) in %s what the stylesheet has for .espace-%s', (name, color, scheme) => {
    const worked = values(scheme, ['.lu', `.espace-${name}`])
    const tokens = spaceTokens(color, scheme)
    for (const token of SPACE_TOKEN_NAMES) expect(near(tokens[token], worked.get(`--${token}`)!), `${scheme} --${token}: ${tokens[token]} against ${worked.get(`--${token}`)}`).toBe(true)
  })

  it.each(['#FFFF00', '#000000', '#FFFFFF', '#7F7F7F', '#FF00FF', '#123456', '#33CC99'])('reaches 3:1 for the glyph and for the icon on the active space, for the custom colour %s', (color) => {
    for (const scheme of SCHEMES) {
      const tokens = spaceTokens(color, scheme)
      expect(contrastRatio(tokens['espace-glyphe'], tokens.espace), `${scheme} glyph`).toBeGreaterThanOrEqual(3)
      expect(contrastRatio(tokens['sur-espace-plein'], tokens['espace-plein']), `${scheme} icon`).toBeGreaterThanOrEqual(3)
    }
  })

  it('tints the colour at 22 % over the light ground and at 16 % over the dark one, and moves the glyph the way the bar asks', () => {
    // 22 % of #E05D5D over #F7F6FB: 247 + (224 - 247) * .22 = 241.9, 246 + (93 - 246) * .22 = 212.3, 251 + (93 - 251) * .22 = 216.2
    expect(channels(spaceTokens('#E05D5D', 'light').espace)).toEqual([242, 212, 216])
    // 16 % of it over #1A1A24: 26 + (224 - 26) * .16 = 57.7, 26 + (93 - 26) * .16 = 36.7, 36 + (93 - 36) * .16 = 45.1
    expect(channels(spaceTokens('#E05D5D', 'dark').espace)).toEqual([58, 37, 45])
    // A pale colour is made darker over the light bar, a dark one lighter over the dark bar; the hue stays.
    expect(luminance(spaceTokens('#F3C84A', 'light')['espace-glyphe'])).toBeLessThan(luminance('#F3C84A'))
    expect(luminance(spaceTokens('#2B2F4A', 'dark')['espace-glyphe'])).toBeGreaterThan(luminance('#2B2F4A'))
    expect(Math.abs(hexToHsl(spaceTokens('#F3C84A', 'light')['espace-glyphe']).h - hexToHsl('#F3C84A').h)).toBeLessThan(6)
  })

  it('gives its four tokens to the window for any theme, the saved colour untouched, and the same object at every render', () => {
    const theme = defaultTheme()
    const vars = spaceColorVars(theme, 'light')
    expect(Object.keys(vars).sort()).toEqual(SPACE_TOKEN_NAMES.map((name) => `--${name}`).sort())
    expect(vars['--espace']).toBe(spaceTokens(theme.baseColors[0]!, 'light').espace)
    expect(spaceColorVars(theme, 'light')).toBe(vars)
    expect(spaceColorVars(theme, 'dark')['--espace']).not.toBe(vars['--espace'])
    expect(spaceColorVars({ ...defaultTheme(), baseColors: ['not a colour'] }, 'light')).toEqual({})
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

describe('spaceTextContrast', () => {
  it('leaves a colour that reads as it is', () => {
    expect(spaceTextContrast('#1b1a24', 'light')).toMatchObject({ ok: true, fixed: '#1b1a24' })
    expect(spaceTextContrast('#f2f2f6', 'dark')).toMatchObject({ ok: true, fixed: '#f2f2f6' })
  })

  it.each([['light', '#f2e46b'], ['dark', '#2a3b8f']] as const)('brings a colour too weak in the %s scheme to 4.5:1', (scheme, color) => {
    const weak = spaceTextContrast(color, scheme)
    expect(weak.ok).toBe(false)
    expect(weak.ratio).toBeLessThan(4.5)
    const fixed = spaceTextContrast(weak.fixed, scheme)
    expect(fixed.ok).toBe(true)
    expect(fixed.ratio).toBeGreaterThanOrEqual(4.5)
    expect(fixed.fixed).toBe(weak.fixed)
  })
})

describe('a theme that comes in from outside (§ 15.2)', () => {
  const withColor = (color: string, appearance: SpaceTheme['appearance']): SpaceTheme => ({ ...defaultTheme(), baseColors: [color, ...defaultTheme().baseColors.slice(1)], appearance })

  it('is drawn with a moved colour when its colour does not read as text in the scheme it is shown in', () => {
    // Pale yellow fails on the light scheme only, deep blue on the dark one only.
    expect(themeNeedsAdjusting(withColor('#f2e46b', 'light'), false)).toBe(true)
    expect(themeNeedsAdjusting(withColor('#f2e46b', 'dark'), false)).toBe(false)
    expect(themeNeedsAdjusting(withColor('#2a3b8f', 'dark'), false)).toBe(true)
    expect(themeNeedsAdjusting(withColor('#2a3b8f', 'light'), false)).toBe(false)
  })

  it('follows the system for an automatic appearance', () => {
    expect(themeNeedsAdjusting(withColor('#f2e46b', 'auto'), false)).toBe(true)
    expect(themeNeedsAdjusting(withColor('#f2e46b', 'auto'), true)).toBe(false)
    expect(themeNeedsAdjusting(withColor('#2a3b8f', 'auto'), true)).toBe(true)
  })

  it('never adjusts one of the twenty ready themes, whatever its colour', () => {
    for (const ready of READY_THEMES) expect(themeNeedsAdjusting(ready.theme, false), ready.id).toBe(false)
  })

  it('is left alone when its colour reads', () => {
    expect(themeNeedsAdjusting(withColor('#1b1a24', 'light'), false)).toBe(false)
    expect(themeNeedsAdjusting(withColor('#f2f2f6', 'dark'), true)).toBe(false)
  })

  it('is drawn, once saved, with tokens that read: the window repairs them as it loads the theme, the saved colour untouched', () => {
    const weak = withColor('#f2e46b', 'light')
    const vars = spaceColorVars(weak, 'light')
    expect(contrastRatio(vars['--espace-glyphe']!, vars['--espace']!)).toBeGreaterThanOrEqual(3)
    expect(weak.baseColors[0]).toBe('#f2e46b')
  })
})

describe('the default colour of a space on the dark bar', () => {
  const color = defaultTheme().baseColors[0]!

  it('is drawn with the dark variant of « Lavande », which reads on the bar and under its ink', () => {
    const tokens = spaceTokens(color, 'dark')
    expect([tokens['espace-glyphe'], tokens['espace-plein']]).toEqual(['#B48BC9', '#B48BC9'])
    expect(contrastRatio(tokens['espace-plein'], tokens.espace)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(tokens['sur-espace-plein'], tokens['espace-plein'])).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps its own colour on the light bar and in the saved theme', () => {
    expect(spaceTokens(color, 'light')['espace-plein']).toBe(color.toUpperCase())
    const theme = defaultTheme()
    spaceColorVars(theme, 'dark')
    expect(theme.baseColors[0]).toBe(color)
  })
})
