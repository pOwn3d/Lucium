// The reading themes of the reader mode: what a theme may be, what is refused for lack of contrast, and what a change does to the settings.

import { describe, expect, it } from 'vitest'
import { interfaceMayDispatch } from './ipc-policy'
import {
  READER_BUILTIN_COLOURS,
  READER_THEMES_MAX,
  chosenReaderTheme,
  cleanReaderTheme,
  cleanReaderThemeByProfile,
  cleanReaderThemes,
  readerColourTools,
  readerThemePatch,
  type ReaderTheme,
  type ReaderThemeSettings
} from './reader-theme'
import { createInitialState, reduce, type Ctx } from './sidebar'

const theme = (over: Partial<ReaderTheme> = {}): ReaderTheme => ({ id: 'a1', name: 'Atelier', bg: '#EAF2E6', fg: '#20301C', link: '#2E5E1F', font: 'serif', size: 17, lineHeight: 1.6, width: 'normal', ...over })
const none: ReaderThemeSettings = { readerThemes: [], readerThemeByProfile: {} }
const { ratio, passing } = readerColourTools()

describe('a theme of the person', () => {
  it('is kept when every value is within its bounds, colours in capitals', () => {
    expect(cleanReaderTheme(theme({ bg: '#eaf2e6' }))).toEqual(theme())
    expect(cleanReaderTheme({ ...theme(), extra: 1 })).toEqual(theme())
  })

  it('is refused under 4.5:1 for its text', () => {
    expect(ratio('#8FA88A', '#EAF2E6')).toBeLessThan(4.5)
    expect(cleanReaderTheme(theme({ fg: '#8FA88A' }))).toBeNull()
  })

  it('is refused under 3:1 for its links', () => {
    expect(cleanReaderTheme(theme({ link: '#B9CFB4' }))).toBeNull()
  })

  it('is refused for a value out of bounds', () => {
    for (const bad of [{ id: 'a b' }, { name: '  ' }, { name: 'x'.repeat(41) }, { name: 'a\ud800' }, { bg: 'red' }, { font: 'comic' }, { size: 11 }, { size: 33 }, { lineHeight: 1.1 }, { lineHeight: 2.1 }, { width: 'huge' }]) {
      expect(cleanReaderTheme({ ...theme(), ...bad }), JSON.stringify(bad)).toBeNull()
    }
  })

  it('keeps twelve at most, one per id', () => {
    const many = Array.from({ length: 14 }, (_, i) => theme({ id: `t${i}` }))
    expect(cleanReaderThemes([theme(), theme({ name: 'Autre' }), ...many])).toHaveLength(READER_THEMES_MAX)
    expect(cleanReaderThemes([theme(), theme({ name: 'Autre' })])).toEqual([theme()])
  })

  it('has every theme of Lucium readable, text and links', () => {
    for (const { bg, fg, link } of Object.values(READER_BUILTIN_COLOURS)) {
      expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(link, bg)).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('the colour proposed for a pale one', () => {
  it('passes on a light ground and on a dark one, and keeps the hue', () => {
    for (const [colour, bg] of [['#8FA88A', '#EAF2E6'], ['#555566', '#1E1F24'], ['#777777', '#777777']] as const) {
      expect(ratio(passing(colour, bg, 4.5), bg), `${colour} on ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
    const green = passing('#8FA88A', '#EAF2E6', 4.5)
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(green.slice(i, i + 2), 16))
    expect(g).toBeGreaterThan(r!)
    expect(r).toBeGreaterThan(b!)
    // The nearest one: hardly past the threshold.
    expect(ratio(green, '#EAF2E6')).toBeLessThan(4.7)
  })

  it('leaves a colour that already passes', () => {
    expect(passing('#20301C', '#EAF2E6', 4.5)).toBe('#20301C')
  })
})

describe('what a change does to the settings', () => {
  const kept: ReaderThemeSettings = { readerThemes: [theme()], readerThemeByProfile: { default: 'u:a1', work: 'u:a1', perso: 'sepia' } }

  it('creates a theme and chooses it for the profile', () => {
    expect(readerThemePatch(none, 'work', { kind: 'save', theme: theme(), use: true })).toEqual({ readerThemes: [theme()], readerThemeByProfile: { work: 'u:a1' } })
  })

  it('replaces the theme of the same id, and adds a copy without choosing it', () => {
    expect(readerThemePatch(kept, 'default', { kind: 'save', theme: theme({ name: 'Neuf' }), use: false })).toEqual({ readerThemes: [theme({ name: 'Neuf' })] })
    expect(readerThemePatch(kept, 'default', { kind: 'save', theme: theme({ id: 'b2' }), use: false })?.readerThemes).toHaveLength(2)
  })

  it('refuses a thirteenth theme', () => {
    const full: ReaderThemeSettings = { readerThemes: Array.from({ length: 12 }, (_, i) => theme({ id: `t${i}` })), readerThemeByProfile: {} }
    expect(readerThemePatch(full, 'default', { kind: 'save', theme: theme(), use: true })).toBeNull()
    expect(readerThemePatch(full, 'default', { kind: 'save', theme: theme({ id: 't0' }), use: true })).not.toBeNull()
  })

  it('deletes a theme: every profile that read with it follows the system again', () => {
    expect(readerThemePatch(kept, 'default', { kind: 'delete', id: 'a1' })).toEqual({ readerThemes: [], readerThemeByProfile: { perso: 'sepia' } })
    expect(readerThemePatch(kept, 'default', { kind: 'delete', id: 'zz' })).toBeNull()
  })

  it('chooses for one profile only, and nothing for a theme that is not there', () => {
    expect(readerThemePatch(kept, 'perso', { kind: 'choose', ref: 'night' })).toEqual({ readerThemeByProfile: { default: 'u:a1', work: 'u:a1', perso: 'night' } })
    expect(readerThemePatch(kept, 'perso', { kind: 'choose', ref: 'auto' })).toEqual({ readerThemeByProfile: { default: 'u:a1', work: 'u:a1' } })
    expect(readerThemePatch(kept, 'perso', { kind: 'choose', ref: 'u:zz' })).toBeNull()
    expect(readerThemePatch(kept, 'perso', { kind: 'choose', ref: 'sepia' })).toBeNull()
  })

  it('reads `auto` for a profile whose theme is gone', () => {
    expect(chosenReaderTheme(kept, 'default')).toBe('u:a1')
    expect(chosenReaderTheme({ ...kept, readerThemes: [] }, 'default')).toBe('auto')
    expect(chosenReaderTheme(kept, 'other')).toBe('auto')
  })

  it('cleans what the state file holds', () => {
    expect(cleanReaderThemeByProfile({ default: 'sepia', work: 'neon', 'a b': 'gray', perso: 'auto' })).toEqual({ default: 'sepia' })
  })

  it('never keeps a profile named __proto__', () => {
    // Parsed, not written as a literal: only JSON gives an own property of that name.
    expect(Object.keys(cleanReaderThemeByProfile(JSON.parse('{"__proto__":"sepia"}')))).toEqual([])
  })
})

describe('the settings', () => {
  const ctx: Ctx = { now: 1, newId: () => 'x' }

  it('keep a theme and drop one that could not be read', () => {
    const state = reduce(createInitialState(ctx), { type: 'settings/update', patch: { readerThemes: [theme(), theme({ id: 'b2', fg: '#8FA88A' })], readerThemeByProfile: { default: 'u:a1' } } }, ctx)
    expect(state.settings.readerThemes).toEqual([theme()])
    expect(state.settings.readerThemeByProfile).toEqual({ default: 'u:a1' })
  })

  it('are not written by the interface: only the main process, from the reader page', () => {
    const state = createInitialState(ctx)
    expect(interfaceMayDispatch({ type: 'settings/update', patch: { readerThemes: [theme()] } }, [])).toBe(false)
    expect(state.settings.readerThemes).toEqual([])
  })
})
