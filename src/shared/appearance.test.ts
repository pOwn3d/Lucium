import { describe, expect, it } from 'vitest'
import { undoOf, APPEARANCE_FILE_MAX_BYTES, APPEARANCE_NAME_MAX, APPEARANCE_SPACES_MAX, appearanceFileText, appearanceOf, appearanceRefusalMessage, chainApplied, cleanSavedLook, READY_STYLES, readyLook, sameLook, correctedTheme, importPlan, parseAppearanceFile, stillApplied, type Look } from './appearance'
import { defaultSettings } from './model'
import { defaultSpaceHue } from './space-creation'
import { cleanTheme, defaultTheme, themeFromHue, type SpaceTheme } from './theme'
import { encodeThemeCode } from './theme-code'
import { spaceReadability } from './theme-roles'

const LOOK: Look = { interfaceAppearance: 'dark', accentColor: 'teal', sidebarRight: true, density: 'standard', shape: 'round' }
const PALE = cleanTheme({ baseColors: ['#f3c84a'], appearance: 'light' })
const PLAIN = themeFromHue(250)
const SPACES = [{ name: 'Travail', theme: PALE }, { name: 'Perso', theme: PLAIN }]
const text = appearanceFileText(LOOK, SPACES)
const file = (): Record<string, unknown> => JSON.parse(text) as Record<string, unknown>
const parsed = (change: Record<string, unknown>) => parseAppearanceFile(JSON.stringify({ ...file(), ...change }))

describe('the appearance file', () => {
  it('comes back as it was written, and holds appearance only', () => {
    const back = parseAppearanceFile(text)
    expect(back.ok && back.file).toEqual({ look: LOOK, spaces: SPACES })
    expect(Object.keys(file())).toEqual(['format', 'version', 'appearance', 'accent', 'sidebar', 'spaces'])
    expect(Object.keys((file()['spaces'] as object[])[0]!)).toEqual(['name', 'theme'])
  })

  it('refuses a field it does not have, anywhere, and names it', () => {
    expect(parsed({ css: 'body{display:none}' })).toEqual({ ok: false, reason: 'unknown-field', field: 'css' })
    expect(parsed({ spaces: [{ name: 'Travail', theme: encodeThemeCode(PALE), script: 'x' }] })).toEqual({ ok: false, reason: 'unknown-field', field: 'spaces[0].script' })
  })

  it.each([
    ['appearance', { appearance: 'sepia' }, 'appearance'],
    ['accent', { accent: '#ff0000' }, 'accent'],
    ['side', { sidebar: 'top' }, 'sidebar'],
    ['list of spaces', { spaces: {} }, 'spaces'],
    ['number of spaces', { spaces: Array.from({ length: APPEARANCE_SPACES_MAX + 1 }, () => ({ name: 'a', theme: encodeThemeCode(PLAIN) })) }, 'spaces'],
    ['space', { spaces: ['Travail'] }, 'spaces[0]'],
    ['empty name', { spaces: [{ name: '', theme: encodeThemeCode(PLAIN) }] }, 'spaces[0].name'],
    ['long name', { spaces: [{ name: 'a'.repeat(APPEARANCE_NAME_MAX + 1), theme: encodeThemeCode(PLAIN) }] }, 'spaces[0].name'],
    ['theme', { spaces: [{ name: 'a', theme: 'url(https://example.com)' }] }, 'spaces[0].theme']
  ])('refuses a wrong %s, and says which field', (_what, change, field) => {
    expect(parsed(change)).toEqual({ ok: false, reason: 'bad-value', field })
  })

  it('refuses what is not an appearance, another version, and a file over the limit before reading it as JSON', () => {
    expect(parseAppearanceFile('{')).toEqual({ ok: false, reason: 'not-json' })
    expect(parseAppearanceFile(null)).toEqual({ ok: false, reason: 'not-json' })
    expect(parseAppearanceFile('[]')).toEqual({ ok: false, reason: 'not-appearance' })
    expect(parsed({ format: 'other' })).toEqual({ ok: false, reason: 'not-appearance' })
    expect(parsed({ version: 2 })).toEqual({ ok: false, reason: 'unknown-version' })
    expect(parseAppearanceFile(text + ' '.repeat(APPEARANCE_FILE_MAX_BYTES))).toEqual({ ok: false, reason: 'too-large' })
    // Under the limit in characters, over it in bytes.
    expect(parseAppearanceFile(`"${'é'.repeat(APPEARANCE_FILE_MAX_BYTES / 2)}"`)).toEqual({ ok: false, reason: 'too-large' })
  })

  it('has a sentence for every refusal, naming the field', () => {
    expect(appearanceRefusalMessage({ reason: 'unknown-field', field: 'css' })).toContain('css')
    expect(appearanceRefusalMessage({ reason: 'too-large' })).toContain('64')
    for (const reason of ['not-json', 'not-appearance', 'unknown-version'] as const) expect(appearanceRefusalMessage({ reason }).length, reason).toBeGreaterThan(10)
  })
})

describe('what an import would change', () => {
  const state = { settings: defaultSettings(), spaces: [{ id: 'a', name: 'Travail', theme: PLAIN }, { id: 'b', name: 'Travail', theme: PLAIN }, { id: 'c', name: 'Autre', theme: PLAIN }] }
  const incoming = { look: LOOK, spaces: [{ name: 'Travail', theme: PALE }, { name: 'Travail', theme: PLAIN }, { name: 'Absent', theme: PLAIN }] }

  it('matches spaces by name, the k-th of a name to the k-th, and says which names are not here', () => {
    const plan = importPlan(state, incoming)
    expect(plan.spaces.map((change) => [change.id, change.after])).toEqual([['a', PALE], ['b', PLAIN]])
    expect(plan.missing).toEqual(['Absent'])
    expect(plan.locked).toEqual([])
    expect(plan.look.after).toEqual(LOOK)
  })

  it('leaves a locked space out, and says so', () => {
    const plan = importPlan(state, incoming, ['a'])
    expect(plan.spaces.map((change) => change.id)).toEqual(['b'])
    expect(plan.locked).toEqual(['Travail'])
  })

  it('offers the colour that reads for a theme that does not, and leaves a theme that reads alone', () => {
    // The pale theme of the file is light whatever the system: it does not read as it is.
    const [pale, plain] = importPlan(state, incoming).spaces
    expect(pale!.readable.ok).toBe(false)
    expect(correctedTheme(pale!)).not.toEqual(PALE)
    expect(spaceReadability(correctedTheme(pale!)).ok).toBe(true)
    expect(correctedTheme({ ...plain!, readable: { ...plain!.readable, ok: true } })).toBe(plain!.after)
  })
})

describe('the colour of an import that does not read', () => {
  const settings = defaultSettings()
  const planFor = (here: SpaceTheme, incoming: SpaceTheme, shown: 'light' | 'dark' = 'light', interfaceAppearance: Look['interfaceAppearance'] = LOOK.interfaceAppearance) =>
    importPlan({ settings, spaces: [{ id: 'a', name: 'Travail', theme: here }] }, { look: { ...LOOK, interfaceAppearance }, spaces: [{ name: 'Travail', theme: incoming }] }, [], shown).spaces[0]!

  it('is never reported nor changed for the theme already in place', () => {
    const same = planFor(PALE, PALE)
    expect(same.readable.ok).toBe(true)
    expect(correctedTheme(same)).toEqual(PALE)
  })

  it('is never reported nor changed for the default theme, in either appearance', () => {
    for (const appearance of ['auto', 'light', 'dark'] as const) {
      const theme = { ...defaultTheme(), appearance }
      expect(spaceReadability(theme).ok, appearance).toBe(true)
      expect(correctedTheme(planFor(PALE, theme)), appearance).toEqual(theme)
    }
  })

  it('is measured in both appearances for an « auto » theme, named, corrected for the appearance shown and fixed on it', () => {
    for (const [color, failing] of [['#f3c84a', 'light'], ['#2a3b8f', 'dark']] as const) {
      for (const shown of ['light', 'dark'] as const) {
        const theme = cleanTheme({ baseColors: [color], appearance: 'auto' })
        const change = planFor(PLAIN, theme, shown, 'auto')
        expect(change.readable, color).toMatchObject({ ok: false, failing: [failing], pin: shown })
        const corrected = correctedTheme(change)
        expect(corrected.appearance, color).toBe(shown)
        expect(spaceReadability(corrected).ok, color).toBe(true)
        // The colour moves only when it does not read in the appearance shown.
        expect(corrected.baseColors[0] === color, color).toBe(failing !== shown)
      }
    }
  })

  it('corrects an « auto » theme for the appearance the file gives Lucium, whatever is shown before the import', () => {
    const change = planFor(PLAIN, cleanTheme({ baseColors: ['#f3c84a'], appearance: 'auto' }), 'light', 'dark')
    expect(correctedTheme(change)).toMatchObject({ appearance: 'dark', baseColors: cleanTheme({ baseColors: ['#f3c84a'] }).baseColors })
  })

  it('never reports a colour Lucium gives a new space itself, in any appearance', () => {
    for (let count = 0; count < 720; count++) {
      for (const appearance of ['auto', 'light', 'dark'] as const) {
        const theme = { ...themeFromHue(defaultSpaceHue(count)), appearance }
        expect(spaceReadability(theme, 'light').ok, `space ${count}, ${appearance}`).toBe(true)
      }
    }
  })
})

describe('« Annuler »', () => {
  const settings = defaultSettings()
  const state = { settings, spaces: [{ id: 'a', theme: PLAIN }] }
  const before = appearanceOf(state, ['a'])
  const after = { look: LOOK, themes: [{ id: 'a', theme: PALE }] }
  const applied = { settings: { ...settings, ...LOOK }, spaces: [{ id: 'a', theme: PALE }] }

  it('writes everything back while nothing else changed', () => {
    expect(undoOf(applied, before, after)).toEqual(before)
  })

  it('leaves what was changed by hand since, and a space gone', () => {
    const changed = { settings: { ...applied.settings, accentColor: 'amber' as const }, spaces: [{ id: 'a', theme: PLAIN }] }
    expect(undoOf(changed, before, after)).toEqual({ look: { interfaceAppearance: 'auto', sidebarRight: false, density: 'standard', shape: 'round' }, themes: [] })
    expect(undoOf({ ...applied, spaces: [] }, before, after).themes).toEqual([])
  })
})

describe('the way back', () => {
  const settings = defaultSettings()
  const state = { settings, spaces: [{ id: 'a', theme: PLAIN }] }
  const applied = { settings: { ...settings, ...LOOK }, spaces: [{ id: 'a', theme: PALE }] }
  const before = appearanceOf(state, ['a'])
  const after = { look: LOOK, themes: [{ id: 'a', theme: PALE }] }

  it('holds while nothing else changed the look or the themes it wrote', () => {
    expect(stillApplied(applied, after)).toBe(true)
    expect(stillApplied(state, after)).toBe(false)
    expect(stillApplied({ ...applied, spaces: [{ id: 'a', theme: PLAIN }] }, after)).toBe(false)
    expect(stillApplied({ ...applied, spaces: [] }, after)).toBe(true)
  })

  it('goes back to before the first of several changes in a row, the themes included', () => {
    const next = { look: { ...LOOK, accentColor: 'blue' as const }, themes: [] }
    const chained = chainApplied({ before, after }, applied, appearanceOf(applied), next)
    expect(chained.before).toEqual(before)
    expect(chained.after).toEqual({ look: next.look, themes: after.themes })
    // Something else changed since: the way back starts again from there.
    expect(chainApplied({ before, after }, state, appearanceOf(state), next)).toEqual({ before: appearanceOf(state), after: next })
  })
})

describe('a kept style', () => {
  it('is read from a saved state only whole and valid', () => {
    expect(cleanSavedLook({ ...LOOK, extra: 1 })).toEqual(LOOK)
    for (const raw of [null, 'x', [], {}, { ...LOOK, interfaceAppearance: 'sepia' }, { ...LOOK, accentColor: 'red' }, { ...LOOK, sidebarRight: 'yes' }]) expect(cleanSavedLook(raw), JSON.stringify(raw)).toBeNull()
  })
})

describe('a ready style', () => {
  const mine: Look = { interfaceAppearance: 'light', accentColor: 'teal', sidebarRight: true, density: 'compact', shape: 'sharp' }

  it.each([
    ['default', 'auto', 'indigo', false],
    ['reading', 'light', 'teal', false],
    ['night', 'dark', 'indigo', false],
    ['right', 'auto', 'blue', true]
  ] as const)('« %s » sets the scheme, the accent and the side, and leaves the density and the shape', (id, interfaceAppearance, accentColor, sidebarRight) => {
    const style = READY_STYLES.find((candidate) => candidate.id === id)!
    const applied = readyLook(style.look, mine)
    expect(applied).toEqual({ interfaceAppearance, accentColor, sidebarRight, density: 'compact', shape: 'sharp' })
    // Marked as applied whatever the density and the shape are.
    expect(sameLook(applied, readyLook(style.look, applied))).toBe(true)
  })
})
