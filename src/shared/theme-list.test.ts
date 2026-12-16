import { describe, expect, it } from 'vitest'
import { READY_THEMES } from './theme-presets'
import { encodeThemeCode } from './theme-code'
import { PILL_COUNT, currentChoice, flatChoices, pillChoices, themeGroups } from './theme-list'
import { cleanTheme, defaultTheme, themeFromHue } from './theme'

const space = (id: string, name: string, theme = defaultTheme()) => ({ id, name, theme })

describe('the list of themes of the theme panel', () => {
  it('holds every ready theme exactly once, dark ones first: no page, no empty place', () => {
    const groups = themeGroups([space('a', 'Travail')], 'a')
    expect(groups.map((group) => group.id)).toEqual(['dark', 'light'])
    const listed = flatChoices(groups).map((choice) => choice.id)
    expect(listed).toEqual([...READY_THEMES.filter((t) => t.theme.appearance === 'dark'), ...READY_THEMES.filter((t) => t.theme.appearance === 'light')].map((t) => `ready:${t.id}`))
    expect(new Set(listed).size).toBe(READY_THEMES.length)
    expect(listed).toHaveLength(20)
  })

  it('puts each theme in the group of its appearance', () => {
    const groups = themeGroups([], '')
    for (const group of groups) for (const choice of group.choices) expect(choice.theme.appearance, choice.name).toBe(group.id)
  })

  it('names every theme and gives it a pastille', () => {
    for (const choice of flatChoices(themeGroups([], ''))) {
      expect(choice.name.trim(), choice.id).not.toBe('')
      expect(choice.swatch, choice.id).toMatch(/^linear-gradient\(135deg, #[0-9a-f]{6} 0 58%, #[0-9a-f]{6} 58% 100%\)$/i)
    }
  })

  it('adds "Mes thèmes": the themes of the other spaces, named after them, once each, and not a ready one', () => {
    const blue = themeFromHue(220)
    const groups = themeGroups(
      [space('a', 'Courant', themeFromHue(10)), space('b', 'Perso', blue), space('c', 'Doublon', blue), space('d', 'Nord', READY_THEMES.find((t) => t.id === 'nord')!.theme), space('e', 'Vert', themeFromHue(140))],
      'a'
    )
    expect(groups.map((group) => group.id)).toEqual(['dark', 'light', 'mine'])
    const mine = groups.find((group) => group.id === 'mine')!.choices
    // The space being edited is not offered its own theme; a copy of another is not offered twice; a ready theme is already in its list.
    expect(mine.map((choice) => choice.name)).toEqual(['Perso', 'Vert'])
    expect(mine[0]).toMatchObject({ id: 'space:b', theme: blue })
  })

  it('leaves "Mes thèmes" out when there is nothing to put in it', () => {
    expect(themeGroups([space('a', 'Seul')], 'a').some((group) => group.id === 'mine')).toBe(false)
    expect(themeGroups([space('a', 'Seul'), space('b', 'Nord', READY_THEMES[2]!.theme)], 'a').some((group) => group.id === 'mine')).toBe(false)
  })
})

describe('the row of pills', () => {
  const groups = themeGroups([], '')
  const ready = flatChoices(groups)

  it('shows the first ready themes, and no theme of the user’s spaces', () => {
    const mine = themeGroups([space('a', 'Seul'), space('b', 'Vert', themeFromHue(100))], 'a')
    expect(pillChoices(mine, null)).toEqual(ready.slice(0, PILL_COUNT))
    expect(pillChoices(mine, mine.at(-1)!.choices[0]!)).toEqual(ready.slice(0, PILL_COUNT))
  })

  it('keeps the theme of the space in the row when it is a ready one the row does not reach, in the last place', () => {
    const far = ready[PILL_COUNT + 3]!
    expect(pillChoices(groups, far)).toEqual([...ready.slice(0, PILL_COUNT - 1), far])
    expect(pillChoices(groups, ready[2]!)).toEqual(ready.slice(0, PILL_COUNT))
  })
})

describe('which theme the space has now', () => {
  it('is the choice with the same colours, texture and appearance', () => {
    const groups = themeGroups([], '')
    const nord = READY_THEMES.find((t) => t.id === 'nord')!
    expect(currentChoice(groups, nord.theme)?.id).toBe('ready:nord')
    // Through the code, so that the rounding the code applies counts as the same.
    expect(currentChoice(groups, cleanTheme(JSON.parse(JSON.stringify(nord.theme))))?.id).toBe('ready:nord')
  })

  it('is none when the space has a theme of its own', () => {
    expect(currentChoice(themeGroups([], ''), themeFromHue(77))).toBeNull()
    expect(encodeThemeCode(themeFromHue(77))).not.toBe(encodeThemeCode(READY_THEMES[0]!.theme))
  })

  it('is none once the appearance of a ready theme is changed (it is no longer that theme)', () => {
    const nord = READY_THEMES.find((t) => t.id === 'nord')!
    expect(currentChoice(themeGroups([], ''), { ...nord.theme, appearance: 'light' })).toBeNull()
  })
})
