import { describe, expect, it, vi } from 'vitest'
import { systemScheme, type SchemeSources } from './system-scheme'

const sources = (platform: NodeJS.Platform, themeSource: string, shown: boolean, system = ''): SchemeSources => ({
  platform,
  theme: { themeSource, shouldUseDarkColors: shown, shouldUseDarkColorsForSystemIntegratedUI: system === 'Dark' },
  userDefault: vi.fn(() => system)
})

describe('the scheme of the system', () => {
  it('is what is on screen while Lucium follows it', () => {
    expect(systemScheme(sources('darwin', 'system', true))).toBe('dark')
    expect(systemScheme(sources('linux', 'system', false))).toBe('light')
  })

  it('is read from the system when Lucium is forced to the other one (macOS, Windows)', () => {
    expect(systemScheme(sources('darwin', 'dark', true, ''))).toBe('light')
    expect(systemScheme(sources('darwin', 'light', false, 'Dark'))).toBe('dark')
    expect(systemScheme(sources('win32', 'dark', true, ''))).toBe('light')
    expect(systemScheme(sources('win32', 'light', false, 'Dark'))).toBe('dark')
  })

  it('has nothing but the forced one to give on Linux', () => {
    expect(systemScheme(sources('linux', 'dark', true))).toBe('dark')
  })
})
