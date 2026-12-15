import { describe, expect, it } from 'vitest'
import { defaultSettingsHeight, parseSettingsBounds, restoredSettingsBounds } from './settings-window-bounds'

const screen = { x: 0, y: 25, width: 1440, height: 875 }

describe('the default height of the Settings window', () => {
  it('is 760, brought down to 85 % of the screen when the screen is short', () => {
    expect(defaultSettingsHeight(1200)).toBe(760)
    expect(defaultSettingsHeight(800)).toBe(680)
  })

  it('never goes under the minimum of 520', () => {
    expect(defaultSettingsHeight(400)).toBe(520)
  })
})

describe('the bounds read from the file', () => {
  it('are four finite numbers, or nothing', () => {
    expect(parseSettingsBounds({ x: 10, y: 20, width: 900, height: 700 })).toEqual({ x: 10, y: 20, width: 900, height: 700 })
    expect(parseSettingsBounds({ x: 10, y: 20, width: 900 })).toBeNull()
    expect(parseSettingsBounds({ x: 'a', y: 20, width: 900, height: 700 })).toBeNull()
    expect(parseSettingsBounds({ x: NaN, y: 20, width: 900, height: 700 })).toBeNull()
    expect(parseSettingsBounds(null)).toBeNull()
    expect(parseSettingsBounds('x')).toBeNull()
  })
})

describe('the bounds brought back on the screens there are now', () => {
  it('stay as they were left when the window is on a screen', () => {
    expect(restoredSettingsBounds({ x: 100, y: 80, width: 1000, height: 700 }, [screen])).toEqual({ x: 100, y: 80, width: 1000, height: 700 })
  })

  it('are centred on the first screen when the screen they were on is gone', () => {
    expect(restoredSettingsBounds({ x: 5000, y: 80, width: 1000, height: 700 }, [screen])).toEqual({ x: 220, y: 113, width: 1000, height: 700 })
  })

  it('never give a window smaller than 720 x 520', () => {
    const fitted = restoredSettingsBounds({ x: 100, y: 80, width: 300, height: 200 }, [screen])!
    expect([fitted.width, fitted.height]).toEqual([720, 520])
  })
})
