// The state of the scenario « startup-profile » is only worth measuring if the application reads all of it: a state it refuses would be set aside,
// and the start measured would be that of an empty profile.
import { describe, expect, it } from 'vitest'
import { STATE_VERSION } from './model'
import { perfSeedState } from './perf-core'
import { savedStateOf } from './sidebar-state'

describe('the state of the start-up with a filled profile', () => {
  it('is read whole by the application, and weighs what a used profile does', () => {
    const text = JSON.stringify(perfSeedState(STATE_VERSION, 1_800_000_000_000))
    const state = savedStateOf(JSON.parse(text))
    expect(state.spaces).toHaveLength(3)
    expect(state.tabs).toHaveLength(200)
    expect(state.tabs.every((tab) => tab.faviconUrl?.startsWith('data:image/png'))).toBe(true)
    expect(state.archive).toHaveLength(500)
    expect(text.length).toBeGreaterThan(900_000)
    expect(text.length).toBeLessThan(8_000_000)
  })
})
