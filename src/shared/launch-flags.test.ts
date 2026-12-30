import { describe, expect, it } from 'vitest'
import { launcherWindowFromArgv, launchWindowsFromArgv, noExtensionsFromArgv, tabsAsleepFromArgv } from './launch-flags'

describe('the windows a command line asks for', () => {
  it('reads --new-window and --private-window, in the order written, each once', () => {
    expect(launchWindowsFromArgv(['lucium', '--private-window', '--new-window', '--private-window'])).toEqual(['private', 'new'])
    expect(launchWindowsFromArgv(['lucium', '--new-window'])).toEqual(['new'])
  })

  it('reads nothing else: no value, no abbreviation, no address', () => {
    expect(launchWindowsFromArgv(['lucium', '--new-window=1', '--new', '-new-window', '--private-windows', 'new-window', 'https://example.org/--new-window', '--no-sandbox'])).toEqual([])
    expect(launchWindowsFromArgv([])).toEqual([])
  })

  it('stops at a bare --, as Chromium does', () => {
    expect(launchWindowsFromArgv(['lucium', '--', '--new-window'])).toEqual([])
    expect(launchWindowsFromArgv(['lucium', '--private-window', '--', '--new-window'])).toEqual(['private'])
  })

  it('ignores the case on Windows only, where Chromium does', () => {
    expect(launchWindowsFromArgv(['lucium', '--New-Window'], true)).toEqual(['new'])
    expect(launchWindowsFromArgv(['lucium', '--New-Window'], false)).toEqual([])
  })
})

describe('the switch that starts a session without extensions', () => {
  it('reads --no-extensions as an exact argument', () => {
    expect(noExtensionsFromArgv(['lucium', '--no-extensions'])).toBe(true)
    expect(noExtensionsFromArgv(['lucium', '--new-window', '--no-extensions'])).toBe(true)
    expect(noExtensionsFromArgv(['lucium'])).toBe(false)
    expect(noExtensionsFromArgv([])).toBe(false)
  })

  it('reads nothing else: no value, no abbreviation, no address', () => {
    expect(noExtensionsFromArgv(['lucium', '--no-extensions=1', '--no-extension', '-no-extensions', '--no-extensionss', 'no-extensions', 'https://example.org/--no-extensions', '--disable-extensions'])).toBe(false)
  })

  it('stops at a bare --, as Chromium does', () => {
    expect(noExtensionsFromArgv(['lucium', '--', '--no-extensions'])).toBe(false)
    expect(noExtensionsFromArgv(['lucium', '--no-extensions', '--'])).toBe(true)
  })

  it('ignores the case on Windows only, where Chromium does', () => {
    expect(noExtensionsFromArgv(['lucium', '--No-Extensions'], true)).toBe(true)
    expect(noExtensionsFromArgv(['lucium', '--No-Extensions'], false)).toBe(false)
  })
})

// The menu of the icon: the tasks of the Windows taskbar and the actions of the Linux launcher.
describe('the window the menu of the icon asks for', () => {
  it('reads the two values of --launcher-window, and no other', () => {
    expect(launcherWindowFromArgv(['lucium', '--launcher-window=new'])).toBe('new')
    expect(launcherWindowFromArgv(['lucium', '--no-sandbox', '--launcher-window=private'])).toBe('private')
    expect(launcherWindowFromArgv(['lucium', '--launcher-window', '--launcher-window=', '--launcher-window=guest', 'launcher-window=new', 'https://example.org/?--launcher-window=new'])).toBeNull()
  })

  it('stops at a bare --, and ignores the case on Windows only', () => {
    expect(launcherWindowFromArgv(['lucium', '--', '--launcher-window=new'])).toBeNull()
    expect(launcherWindowFromArgv(['lucium', '--Launcher-Window=PRIVATE'], true)).toBe('private')
    expect(launcherWindowFromArgv(['lucium', '--Launcher-Window=PRIVATE'])).toBeNull()
  })
})

describe('the switch of a launch where every tab sleeps', () => {
  it('reads --tabs-asleep as an exact argument, by the same rules', () => {
    expect(tabsAsleepFromArgv(['lucium', '--tabs-asleep'])).toBe(true)
    expect(tabsAsleepFromArgv(['lucium', '--Tabs-Asleep'], true)).toBe(true)
    expect(tabsAsleepFromArgv(['lucium', '--no-extensions', '--tabs-asleep=1', '--', '--tabs-asleep'])).toBe(false)
  })
})
