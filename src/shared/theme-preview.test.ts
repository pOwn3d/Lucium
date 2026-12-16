import { describe, expect, it } from 'vitest'
import type { UiSnapshot } from './ipc'
import { createInitialState } from './sidebar'
import { themeFromHue } from './theme'
import { parseThemeRequest } from './theme-code'
import { withThemePreview } from './theme-preview'

const state = createInitialState({ now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() })
const snapshot = { state } as unknown as UiSnapshot
const space = state.spaces[0]!
const looked = themeFromHue(20)

describe('a theme looked at', () => {
  it('is drawn on its space with the saved theme beside it, and the state is not touched', () => {
    const shown = withThemePreview(snapshot, { spaceId: space.id, theme: looked })
    expect(shown.state.spaces[0]!.theme).toBe(looked)
    expect(shown.themePreview).toEqual({ spaceId: space.id, saved: space.theme })
    expect(state.spaces[0]).toBe(space)
  })

  it('changes nothing without a look, or for a space that is gone', () => {
    expect(withThemePreview(snapshot, null)).toBe(snapshot)
    expect(withThemePreview(snapshot, { spaceId: 'gone', theme: looked })).toBe(snapshot)
  })

  it('is asked with a space, and a theme read like any other', () => {
    expect(parseThemeRequest({ kind: 'preview' })).toBeNull()
    expect(parseThemeRequest({ kind: 'preview', spaceId: 'a' })).toEqual({ kind: 'preview', spaceId: 'a' })
    expect(parseThemeRequest({ kind: 'preview', spaceId: 'a', theme: 'x' })).toBeNull()
    expect(parseThemeRequest({ kind: 'preview', spaceId: 'a', theme: { baseColors: ['url(x)'] } })).toMatchObject({ theme: { baseColors: expect.not.arrayContaining(['url(x)']) } })
  })
})
