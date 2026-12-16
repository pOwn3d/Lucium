import { describe, expect, it } from 'vitest'
import { APPEARANCE_FILE_MAX_BYTES, APPEARANCE_NAME_MAX, APPEARANCE_SPACES_MAX, appearanceFileText, appearanceOf, appearanceRefusalMessage, chainApplied, cleanSavedLook, correctedTheme, importPlan, parseAppearanceFile, stillApplied, type Look } from './appearance'
import { defaultSettings } from './model'
import { cleanTheme, themeFromHue } from './theme'
import { encodeThemeCode } from './theme-code'
import { spaceReadability } from './theme-roles'

const LOOK: Look = { interfaceAppearance: 'dark', accentColor: 'teal', sidebarRight: true }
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
    const plan = importPlan(state, incoming, false)
    expect(plan.spaces.map((change) => [change.id, change.after])).toEqual([['a', PALE], ['b', PLAIN]])
    expect(plan.missing).toEqual(['Absent'])
    expect(plan.locked).toEqual([])
    expect(plan.look.after).toEqual(LOOK)
  })

  it('leaves a locked space out, and says so', () => {
    const plan = importPlan(state, incoming, false, ['a'])
    expect(plan.spaces.map((change) => change.id)).toEqual(['b'])
    expect(plan.locked).toEqual(['Travail'])
  })

  it('offers the colour that reads for a theme that does not, and leaves a theme that reads alone', () => {
    // The pale theme of the file is light whatever the system: it does not read as it is.
    const [pale, plain] = importPlan(state, incoming, false).spaces
    expect(pale!.readable.ok).toBe(false)
    expect(correctedTheme(pale!)).not.toEqual(PALE)
    expect(spaceReadability(correctedTheme(pale!), false).ok).toBe(true)
    expect(correctedTheme({ ...plain!, readable: { ...plain!.readable, ok: true } })).toBe(plain!.after)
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
