// What the sheet of « Effacer les données de navigation » may answer: nothing that erases more than it showed.

import { describe, expect, it } from 'vitest'
import { cleanClearChoice } from './clear-all'

const choice = { scope: 'profile', period: 'all', history: true, siteData: true, cache: true, siteSettings: true } as const
const offered = ['profile', 'all'] as const

describe('the choice of the clear sheet', () => {
  it('keeps a whole erasure as it was chosen', () => {
    expect(cleanClearChoice({ ...choice }, offered, offered)).toEqual(choice)
  })

  it('refuses cookies or cache over a period: the engine cannot bound them in time, and would erase them all', () => {
    for (const period of ['hour', 'today', 'week'] as const) {
      expect(cleanClearChoice({ ...choice, period, siteData: false, cache: true, siteSettings: false }, offered, offered), period).toBeNull()
      expect(cleanClearChoice({ ...choice, period, siteData: true, cache: false, siteSettings: false }, offered, offered), period).toBeNull()
      expect(cleanClearChoice({ ...choice, period, siteData: false, cache: false, siteSettings: false }, offered, offered), period).toMatchObject({ period, history: true })
    }
  })

  it('refuses an empty choice, a scope that was not offered, an unknown period and a value that is no boolean', () => {
    expect(cleanClearChoice({ ...choice, history: false, siteData: false, cache: false, siteSettings: false }, offered, offered)).toBeNull()
    expect(cleanClearChoice({ ...choice, scope: 'all' }, ['profile'], ['profile'])).toBeNull()
    expect(cleanClearChoice({ ...choice, period: 'month' }, offered, offered)).toBeNull()
    expect(cleanClearChoice({ ...choice, cache: 'yes' }, offered, offered)).toBeNull()
    expect(cleanClearChoice(null, offered, offered)).toBeNull()
  })

  it('refuses the settings of the sites over a period, and for a scope that leaves them to another profile', () => {
    const only = { ...choice, history: false, siteData: false, cache: false }
    expect(cleanClearChoice(only, offered, ['all'])).toBeNull()
    expect(cleanClearChoice({ ...only, scope: 'all' }, offered, ['all'])).toMatchObject({ scope: 'all', siteSettings: true })
    expect(cleanClearChoice({ ...only, history: true, period: 'hour' }, offered, offered)).toBeNull()
  })
})
