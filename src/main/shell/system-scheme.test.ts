import { describe, expect, it, vi } from 'vitest'
import { systemScheme, type SchemeSources } from './system-scheme'

// `system` is the theme of the system itself: macOS answers it from its own preference, Windows from the registry value of the applications.
const sources = (platform: NodeJS.Platform, themeSource: string, shown: boolean, system = '', registry: SchemeSources['queryRegistry'] = async () => null): SchemeSources => ({
  platform,
  theme: { themeSource, shouldUseDarkColors: shown },
  userDefault: vi.fn(() => system),
  queryRegistry: registry
})

const appsLight = (value: 0 | 1) => vi.fn(async () => `\r\nHKEY_CURRENT_USER\\…\\Personalize\r\n    AppsUseLightTheme    REG_DWORD    0x${value}\r\n\r\n`)

describe('the scheme of the system', () => {
  it('is what is on screen while Lucium follows it', async () => {
    expect(await systemScheme(sources('darwin', 'system', true))).toBe('dark')
    expect(await systemScheme(sources('linux', 'system', false))).toBe('light')
  })

  it('is read from macOS when Lucium is forced to the other one', async () => {
    expect(await systemScheme(sources('darwin', 'dark', true, ''))).toBe('light')
    expect(await systemScheme(sources('darwin', 'light', false, 'Dark'))).toBe('dark')
  })

  it('is the theme of the applications on Windows, not the one of the taskbar', async () => {
    const light = appsLight(1)
    expect(await systemScheme(sources('win32', 'dark', true, '', light))).toBe('light')
    expect(light).toHaveBeenCalledWith('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize', 'AppsUseLightTheme')
    expect(await systemScheme(sources('win32', 'light', false, '', appsLight(0)))).toBe('dark')
  })

  it('keeps what is on screen when Windows does not say, and logs a registry that cannot be read', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await systemScheme(sources('win32', 'dark', true))).toBe('dark')
    expect(warned).not.toHaveBeenCalled()
    const broken = async (): Promise<string | null> => Promise.reject(new Error('spawn ENOENT'))
    expect(await systemScheme(sources('win32', 'light', false, '', broken))).toBe('light')
    expect(warned).toHaveBeenCalledWith(expect.stringContaining('[appearance]'), 'spawn ENOENT')
    warned.mockRestore()
  })

  it('has nothing but the forced one to give on Linux', async () => {
    expect(await systemScheme(sources('linux', 'dark', true))).toBe('dark')
  })
})
