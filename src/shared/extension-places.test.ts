import { describe, expect, it } from 'vitest'
import { EXTENSION_PLACES_MAX, cleanExtensionPlaces, offeredIn, placePinned, placeRows, withPlace } from './extension-places'

const A = 'a'.repeat(32)
const B = 'b'.repeat(32)
const C = 'c'.repeat(32)
const ext = (id: string, name: string, over: { enabled?: boolean; profileId?: string } = {}) => ({ id, name, enabled: true, profileId: 'default', ...over })

describe('where the button of an extension is offered', () => {
  it('is nowhere until the person ticks it', () => {
    expect(placeRows([ext(A, 'Alpha')], 'default', {}, 'little', [])).toEqual([])
    expect(placeRows([ext(A, 'Alpha')], 'default', undefined, 'app', [])).toEqual([])
  })

  it('keeps each kind of window apart', () => {
    const places = withPlace({}, A, 'little', true)
    expect(offeredIn(places, A, 'little')).toBe(true)
    expect(offeredIn(places, A, 'app')).toBe(false)
    expect(withPlace(places, A, 'little', false)).toEqual({})
  })

  it('leaves out an extension switched off or of another profile', () => {
    const places = { [A]: ['app' as const], [B]: ['app' as const], [C]: ['app' as const] }
    const rows = placeRows([ext(A, 'Alpha'), ext(B, 'Beta', { enabled: false }), ext(C, 'Gamma', { profileId: 'work' })], 'default', places, 'app', [])
    expect(rows.map((row) => row.id)).toEqual([A])
  })

  it('draws two pinned icons at most', () => {
    const places = { [A]: ['little' as const], [B]: ['little' as const], [C]: ['little' as const] }
    const list = [ext(A, 'Alpha'), ext(B, 'Beta'), ext(C, 'Gamma')]
    expect(placePinned(placeRows(list, 'default', places, 'little', []))).toEqual([A, B])
    expect(placePinned(placeRows(list, 'default', places, 'little', [A]))).toEqual([B, C])
  })

  it('refuses what is not an extension id or a kind of window, and a list beyond the bound', () => {
    expect(cleanExtensionPlaces({ nope: ['app'], [A]: ['elsewhere'], [B]: 'app', [C]: ['app', 'little', 'app'] })).toEqual({ [C]: ['little', 'app'] })
    expect(cleanExtensionPlaces([['x']])).toEqual({})
    const many = Object.fromEntries(Array.from({ length: EXTENSION_PLACES_MAX + 5 }, (_, i) => [[...i.toString(16).padStart(32, '0')].map((h) => 'abcdefghijklmnop'[parseInt(h, 16)]).join(''), ['app']]))
    expect(Object.keys(cleanExtensionPlaces(many))).toHaveLength(EXTENSION_PLACES_MAX)
  })
})
