// A material left in the state (a restored backup of a Mac) does not make the window transparent where no material exists.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@shared/model'
import { played, resetPlayedPlatform } from '../platform/platform.test-support'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const nativeTheme = { prefersReducedTransparency: false, shouldUseHighContrastColors: false }
vi.mock('electron', () => new Proxy({}, { has: () => true, get: (_target, key) => (key === 'nativeTheme' ? nativeTheme : {}) }))
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)
afterEach(() => {
  resetPlayedPlatform()
  nativeTheme.prefersReducedTransparency = false
  nativeTheme.shouldUseHighContrastColors = false
})

function backgrounds(): unknown[] {
  const settings = { ...defaultSettings(), windowVibrancy: 'sidebar' as const, sidebarOpacity: 90 }
  const colours: unknown[] = []
  const win = { isDestroyed: () => false, setVibrancy: () => undefined, setBackgroundColor: (colour: unknown) => void colours.push(colour) }
  shell['applyWindowLookHere']!.call(fakeBrowser({ store: { get: () => ({ settings }) }, win, windowLook: 'none|opaque', options: {} }).self)
  return colours
}

describe('the background of a window by system', () => {
  it('is transparent behind the glass on macOS', () => {
    expect(backgrounds()).toEqual(['#00000000'])
  })

  it.each(['win32', 'linux'] as const)('stays as it is on %s', (platform) => {
    played.id = platform
    expect(backgrounds()).toEqual([])
  })
})

describe('the background of a window when the system asks for an opaque one', () => {
  it.each(['prefersReducedTransparency', 'shouldUseHighContrastColors'] as const)('stays opaque on macOS when nativeTheme.%s is on', (flag) => {
    nativeTheme[flag] = true
    expect(backgrounds()).toEqual([])
  })
})
