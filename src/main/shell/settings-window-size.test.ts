import { describe, expect, it } from 'vitest'
import { SETTINGS_WINDOW_OPTIONS } from './settings-window'

// SPEC § 19.4: 920 x 760 by default, 720 x 520 at the least, and a window one can resize.
describe('the window of the Settings', () => {
  it('opens at 920 x 760 inside', () => {
    expect(SETTINGS_WINDOW_OPTIONS.useContentSize).toBe(true)
    expect([SETTINGS_WINDOW_OPTIONS.width, SETTINGS_WINDOW_OPTIONS.height]).toEqual([920, 760])
  })

  it('can be resized, down to 720 x 520 and not smaller', () => {
    expect(SETTINGS_WINDOW_OPTIONS.resizable).toBe(true)
    expect([SETTINGS_WINDOW_OPTIONS.minWidth, SETTINGS_WINDOW_OPTIONS.minHeight]).toEqual([720, 520])
  })
})
