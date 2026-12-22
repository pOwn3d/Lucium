import { describe, expect, it } from 'vitest'
import { APPEARANCE_FORMAT, appearanceFileText, cleanSavedLook, parseAppearanceFile, type Look } from './appearance'
import { createInitialState, restoredState, reduce, persistableState } from './sidebar'

let n = 0
const ctx = { newId: () => `x${++n}`, now: 0 }
const LOOK: Look = { interfaceAppearance: 'auto', accentColor: 'indigo', sidebarRight: false, density: 'standard', shape: 'round' }

describe('density and shape: kept, revalidated and carried', () => {
  it('starts on the defaults, keeps a choice through the reducer and reads it back after a restart', () => {
    const state = createInitialState(ctx)
    expect([state.settings.density, state.settings.shape]).toEqual(['standard', 'round'])
    const chosen = reduce(state, { type: 'settings/update', patch: { density: 'airy', shape: 'sharp' } }, ctx)
    const back = restoredState(JSON.parse(JSON.stringify(persistableState(chosen))))
    expect([back?.settings.density, back?.settings.shape]).toEqual(['airy', 'sharp'])
  })

  it('refuses a value it does not know, from a message or a file', () => {
    const wrong = reduce(createInitialState(ctx), { type: 'settings/update', patch: { density: 'huge' as never, shape: 3 as never } }, ctx)
    expect([wrong.settings.density, wrong.settings.shape]).toEqual(['standard', 'round'])
  })

  it('writes them in an appearance file only when not the default, and reads an older file as the default', () => {
    expect(appearanceFileText(LOOK, [])).not.toMatch(/density|shape/)
    const read = parseAppearanceFile(appearanceFileText({ ...LOOK, density: 'compact', shape: 'sharp' }, []))
    expect(read.ok && [read.file.look.density, read.file.look.shape]).toEqual(['compact', 'sharp'])
    const old = parseAppearanceFile(appearanceFileText(LOOK, []))
    expect(old.ok && [old.file.look.density, old.file.look.shape]).toEqual(['standard', 'round'])
  })

  it('refuses a file with a value that is not one of them', () => {
    const file = JSON.stringify({ format: APPEARANCE_FORMAT, version: 1, appearance: 'auto', accent: 'indigo', sidebar: 'left', density: 'huge', spaces: [] })
    expect(parseAppearanceFile(file)).toEqual({ ok: false, reason: 'bad-value', field: 'density' })
  })

  it('keeps a style saved before the two settings', () => {
    expect(cleanSavedLook({ interfaceAppearance: 'dark', accentColor: 'teal', sidebarRight: true })).toMatchObject({ density: 'standard', shape: 'round' })
  })
})
