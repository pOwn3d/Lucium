// Where the check reads and where Squirrel installs from (update-source.ts): the built application installs only from the address built into it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { isPackaged: false } }))

const BUILT_IN_FEED = 'https://test.lucium.app/updates/darwin-arm64/feed.json'
const STABLE_FEED = 'https://lucium.app/updates/darwin-arm64/feed.json'

const { backgroundFeed, builtInFeed, builtInTestFeed, channelFeed, currentBackgroundFeed, currentUpdateSources, hasTestFeed, testChannelAvailable, testChannelOfSnapshot, unpublishedWhenMissing, updateSources, updatesByHandOfSnapshot, updatesByPackageOfSnapshot } = await import('./update-source')

// The tests of the built-in addresses are the ones of macOS, the system that installs from them: the system is set, whatever machine runs them (a Windows or Linux
// run reads no built-in address: the tests of that are below).
// The two switches of the look in the background: macOS reads `autoUpdate`, Windows and Linux `windowsAutoUpdate` (shared/platform.ts, `autoUpdateOn`).
const MAC_ON = { autoUpdate: true, windowsAutoUpdate: false }
const WIN_ON = { autoUpdate: false, windowsAutoUpdate: true }
const ALL_OFF = { autoUpdate: false, windowsAutoUpdate: false }
const BOTH_ON = { autoUpdate: true, windowsAutoUpdate: true }
const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!
const runningOn = (platform: NodeJS.Platform) => Object.defineProperty(process, 'platform', { value: platform })
// The executable decides whether a copy is a .deb (under /opt or /usr): the tests set it, as the machine that runs them may have its Node anywhere.
const realExecPath = Object.getOwnPropertyDescriptor(process, 'execPath')!
const runningFrom = (execPath: string) => Object.defineProperty(process, 'execPath', { value: execPath, configurable: true })
beforeEach(() => {
  runningOn('darwin')
  runningFrom('/home/ana/src/lucium/node_modules/electron/dist/electron')
})
afterEach(() => {
  vi.unstubAllEnvs()
  Object.defineProperty(process, 'platform', realPlatform)
  Object.defineProperty(process, 'execPath', realExecPath)
})

describe('builtInFeed', () => {
  it('is the address electron-vite wrote at build time (MAIN_VITE_UPDATE_FEED), and none for a build made without it', () => {
    vi.stubEnv('MAIN_VITE_UPDATE_FEED', ` ${BUILT_IN_FEED} `)
    expect(builtInFeed()).toBe(BUILT_IN_FEED)
    vi.stubEnv('MAIN_VITE_UPDATE_FEED', undefined)
    expect(builtInFeed()).toBe('')
  })

  it('is what a run from the sources checks when nothing else is given, and installs nothing there', () => {
    vi.stubEnv('MAIN_VITE_UPDATE_FEED', BUILT_IN_FEED)
    vi.stubEnv('LUCIUM_UPDATE_FEED', undefined)
    expect(currentUpdateSources({ updateFeedUrl: '', updateChannel: 'stable' })).toEqual({ check: BUILT_IN_FEED, install: null })
  })
})

describe('builtInTestFeed: the second address sealed into a build', () => {
  it('is the address electron-vite wrote at build time (MAIN_VITE_UPDATE_FEED_TEST), and none for a build made without it', () => {
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', ` ${BUILT_IN_FEED} `)
    expect(builtInTestFeed()).toBe(BUILT_IN_FEED)
    expect(testChannelAvailable()).toBe(true)
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', undefined)
    expect(builtInTestFeed()).toBe('')
    expect(testChannelAvailable()).toBe(false)
  })

  it('is a different variable from the stable address: one never stands for the other', () => {
    vi.stubEnv('MAIN_VITE_UPDATE_FEED', STABLE_FEED)
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', undefined)
    expect(builtInFeed()).toBe(STABLE_FEED)
    expect(builtInTestFeed()).toBe('')
    vi.stubEnv('MAIN_VITE_UPDATE_FEED', undefined)
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', BUILT_IN_FEED)
    expect(builtInFeed()).toBe('')
    expect(builtInTestFeed()).toBe(BUILT_IN_FEED)
  })

  it('is said in the snapshot of a window (the Settings show their choice from it) while the build carries one, and not otherwise', () => {
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', undefined)
    expect(testChannelOfSnapshot()).toEqual({})
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', 'http://test.lucium.app/feed.json')
    expect(testChannelOfSnapshot()).toEqual({})
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', BUILT_IN_FEED)
    expect(testChannelOfSnapshot()).toEqual({ updateTestChannel: true })
  })
})

const BUILT_IN = BUILT_IN_FEED
const facts = (over: Partial<Parameters<typeof updateSources>[0]> = {}): Parameters<typeof updateSources>[0] => ({
  builtIn: BUILT_IN,
  builtInTest: '',
  channel: 'stable',
  builtApp: true,
  platform: 'darwin',
  packaging: null,
  env: undefined,
  setting: '',
  ...over
})

describe('updateSources', () => {
  it('in the built application on macOS, installs from the built-in address and checks that same address', () => {
    expect(updateSources(facts())).toEqual({ check: BUILT_IN, install: BUILT_IN })
  })

  it('never lets the environment or the setting replace the built-in address there, for the check or the installation', () => {
    const elsewhere = 'https://elsewhere.example/feed.json'
    expect(updateSources(facts({ env: elsewhere }))).toEqual({ check: BUILT_IN, install: BUILT_IN })
    expect(updateSources(facts({ setting: elsewhere }))).toEqual({ check: BUILT_IN, install: BUILT_IN })
  })

  it('installs nothing from the sources, even with a built-in address: the check reads it, the download page opens', () => {
    expect(updateSources(facts({ builtApp: false }))).toEqual({ check: BUILT_IN, install: null })
    // A development run keeps what it had: the variable, then the setting, before the built-in address.
    expect(updateSources(facts({ builtApp: false, env: 'https://dev.example/latest', setting: 'https://set.example/latest' }))).toEqual({ check: 'https://dev.example/latest', install: null })
    expect(updateSources(facts({ builtApp: false, setting: 'https://set.example/latest' }))).toEqual({ check: 'https://set.example/latest', install: null })
  })

  it('installs nothing from a copy that is not an installer of its system (Linux that is no AppImage), nor from a built-in address that is not https', () => {
    expect(updateSources(facts({ platform: 'linux' })).install).toBeNull()
    expect(updateSources(facts({ builtIn: 'http://test.lucium.app/feed.json' })).install).toBeNull()
    expect(updateSources(facts({ builtIn: 'https://bad host/feed.json' })).install).toBeNull()
  })

  it('without a built-in address, changes nothing: the setting is read, and nothing installs', () => {
    expect(updateSources(facts({ builtIn: '' }))).toEqual({ check: '', install: null })
    expect(updateSources(facts({ builtIn: '  ', setting: ' https://set.example/latest ' }))).toEqual({ check: 'https://set.example/latest', install: null })
  })
})

describe('backgroundFeed: what « Rechercher les mises à jour automatiquement » reads', () => {
  it('in the built application, reads the built-in address, the one the menu reads and Squirrel installs from', () => {
    expect(backgroundFeed(facts(), MAC_ON)).toBe(BUILT_IN)
    expect(backgroundFeed(facts({ setting: 'https://set.example/latest' }), MAC_ON)).toBe(BUILT_IN)
  })

  it('reads nothing at all with the setting off, whatever is configured', () => {
    expect(backgroundFeed(facts(), ALL_OFF)).toBeNull()
    expect(backgroundFeed(facts({ setting: 'https://set.example/latest' }), ALL_OFF)).toBeNull()
    expect(backgroundFeed(facts({ builtApp: false, env: 'https://dev.example/latest' }), ALL_OFF)).toBeNull()
  })

  it('never reads the built-in address from the sources: only an address given by hand, else nothing', () => {
    expect(backgroundFeed(facts({ builtApp: false }), MAC_ON)).toBeNull()
    expect(backgroundFeed(facts({ builtApp: false, setting: 'https://set.example/latest' }), MAC_ON)).toBe('https://set.example/latest')
    expect(backgroundFeed(facts({ builtApp: false, env: 'https://dev.example/latest', setting: 'https://set.example/latest' }), MAC_ON)).toBe('https://dev.example/latest')
  })

  it('in a built application without a built-in address, reads the address written by hand, and nothing without one', () => {
    expect(backgroundFeed(facts({ builtIn: '' }), MAC_ON)).toBeNull()
    expect(backgroundFeed(facts({ builtIn: '', setting: 'https://set.example/latest' }), MAC_ON)).toBe('https://set.example/latest')
  })

  it('reads only an https address', () => {
    expect(backgroundFeed(facts({ builtIn: 'http://test.lucium.app/feed.json' }), MAC_ON)).toBeNull()
    expect(backgroundFeed(facts({ builtApp: false, setting: 'http://set.example/latest' }), MAC_ON)).toBeNull()
  })

  it('in this run (from the sources), leaves the built-in address alone', () => {
    vi.stubEnv('MAIN_VITE_UPDATE_FEED', BUILT_IN_FEED)
    vi.stubEnv('LUCIUM_UPDATE_FEED', undefined)
    expect(currentBackgroundFeed({ autoUpdate: true, windowsAutoUpdate: false, updateFeedUrl: '', updateChannel: 'stable' })).toBeNull()
    expect(currentBackgroundFeed({ autoUpdate: true, windowsAutoUpdate: false, updateFeedUrl: 'https://set.example/latest', updateChannel: 'stable' })).toBe('https://set.example/latest')
  })
})

describe('the two channels: the setting chooses between two addresses sealed into the build, and names none', () => {
  // A build of the two feeds: the stable address is `builtIn`, the test one `builtInTest`.
  const both = (over: Partial<Parameters<typeof updateSources>[0]> = {}) => facts({ builtIn: STABLE_FEED, builtInTest: BUILT_IN, ...over })

  it('follows the stable address by default, though the build carries a test one', () => {
    expect(updateSources(both())).toEqual({ check: STABLE_FEED, install: STABLE_FEED })
    expect(backgroundFeed(both(), MAC_ON)).toBe(STABLE_FEED)
    expect(channelFeed(both())).toBe(STABLE_FEED)
  })

  it('follows the test address once the setting asks for it, for the check, the installation and the background look alike', () => {
    expect(updateSources(both({ channel: 'test' }))).toEqual({ check: BUILT_IN, install: BUILT_IN })
    expect(backgroundFeed(both({ channel: 'test' }), MAC_ON)).toBe(BUILT_IN)
    expect(channelFeed(both({ channel: 'test' }))).toBe(BUILT_IN)
  })

  it('comes back to the stable address when the setting does', () => {
    const asked = both({ channel: 'test' })
    expect(updateSources(asked).install).toBe(BUILT_IN)
    expect(updateSources({ ...asked, channel: 'stable' }).install).toBe(STABLE_FEED)
  })

  it('never lets the environment or the setting replace either address in the built application', () => {
    const elsewhere = 'https://elsewhere.example/feed.json'
    for (const channel of ['stable', 'test'] as const) {
      const expected = channel === 'test' ? BUILT_IN : STABLE_FEED
      expect(updateSources(both({ channel, env: elsewhere }))).toEqual({ check: expected, install: expected })
      expect(updateSources(both({ channel, setting: elsewhere }))).toEqual({ check: expected, install: expected })
      expect(backgroundFeed(both({ channel, env: elsewhere, setting: elsewhere }), MAC_ON)).toBe(expected)
    }
  })

  it('behaves as it always did in a build that carries one address: the test channel asked for changes nothing', () => {
    expect(updateSources(facts({ channel: 'test' }))).toEqual(updateSources(facts({ channel: 'stable' })))
    expect(updateSources(facts({ channel: 'test' }))).toEqual({ check: BUILT_IN, install: BUILT_IN })
    expect(backgroundFeed(facts({ channel: 'test' }), MAC_ON)).toBe(BUILT_IN)
    // Nor does it make a build without a stable address read the test one by itself.
    expect(updateSources(facts({ builtIn: '', channel: 'stable', builtInTest: BUILT_IN }))).toEqual({ check: '', install: null })
  })

  it('takes a test address that is not an https address for none: the stable channel is followed, and the choice is not offered', () => {
    for (const bad of ['http://test.lucium.app/feed.json', 'https://bad host/feed.json', '', '   ']) {
      expect(hasTestFeed(bad), bad).toBe(false)
      expect(updateSources(both({ channel: 'test', builtInTest: bad })), bad).toEqual({ check: STABLE_FEED, install: STABLE_FEED })
    }
    expect(hasTestFeed(` ${BUILT_IN} `)).toBe(true)
  })

  it('installs nothing from the sources whatever the channel: the check reads the test address there, as it reads the stable one', () => {
    expect(updateSources(both({ builtApp: false }))).toEqual({ check: STABLE_FEED, install: null })
    expect(updateSources(both({ builtApp: false, channel: 'test' }))).toEqual({ check: BUILT_IN, install: null })
    expect(backgroundFeed(both({ builtApp: false, channel: 'test' }), MAC_ON)).toBeNull()
  })

  it('reads nothing at all with « Rechercher les mises à jour automatiquement » off, on either channel', () => {
    expect(backgroundFeed(both({ channel: 'test' }), ALL_OFF)).toBeNull()
    expect(backgroundFeed(both(), ALL_OFF)).toBeNull()
  })

  it('reads its facts from the build and from the setting of the profile (the current run)', () => {
    vi.stubEnv('MAIN_VITE_UPDATE_FEED', STABLE_FEED)
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', BUILT_IN)
    vi.stubEnv('LUCIUM_UPDATE_FEED', undefined)
    // A run from the sources checks, and never installs, whichever address it follows.
    expect(currentUpdateSources({ updateFeedUrl: '', updateChannel: 'stable' })).toEqual({ check: STABLE_FEED, install: null })
    expect(currentUpdateSources({ updateFeedUrl: '', updateChannel: 'test' })).toEqual({ check: BUILT_IN, install: null })
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', undefined)
    expect(currentUpdateSources({ updateFeedUrl: '', updateChannel: 'test' })).toEqual({ check: STABLE_FEED, install: null })
  })
})

// Linux builds carry the address of their system's feed (linux.yml), one build for both packagings: each copy reads the folder of its own (shared/linux-install.ts,
// `linuxFeedAddress`), an AppImage installs from it, a .deb is only told, and a copy that is neither reads none.
describe('Linux reads the feed of its own packaging, when asked', () => {
  const LINUX_STABLE = 'https://lucium.app/updates/linux-x64/feed.json'
  const LINUX_TEST = 'https://test.lucium.app/updates/linux-x64/feed.json'
  const linux = (packaging: 'appimage' | 'deb' | 'rpm' | null, over: Partial<Parameters<typeof updateSources>[0]> = {}) =>
    facts({ builtIn: LINUX_STABLE, builtInTest: LINUX_TEST, platform: 'linux', packaging, ...over })

  it('checks the folder of the AppImage for an AppImage, and installs from it, on either channel', () => {
    expect(updateSources(linux('appimage'))).toEqual({ check: 'https://lucium.app/updates/linux-x64/appimage/feed.json', install: 'https://lucium.app/updates/linux-x64/appimage/feed.json' })
    expect(updateSources(linux('appimage', { channel: 'test' }))).toEqual({ check: 'https://test.lucium.app/updates/linux-x64/appimage/feed.json', install: 'https://test.lucium.app/updates/linux-x64/appimage/feed.json' })
  })

  it('checks the folder of the .deb for a .deb and installs nothing from it: the person is told the command', () => {
    expect(updateSources(linux('deb'))).toEqual({ check: 'https://lucium.app/updates/linux-x64/deb/feed.json', install: null })
    expect(updateSources(linux('deb', { channel: 'test' }))).toEqual({ check: 'https://test.lucium.app/updates/linux-x64/deb/feed.json', install: null })
  })

  it('checks the folder of the .rpm for a .rpm and installs nothing from it either', () => {
    expect(updateSources(linux('rpm'))).toEqual({ check: 'https://lucium.app/updates/linux-x64/rpm/feed.json', install: null })
  })

  it('reads no built-in address on a copy that is neither, on either channel, in the menu or in the background', () => {
    for (const channel of ['stable', 'test'] as const) {
      const there = linux(null, { channel })
      expect(updateSources(there), channel).toEqual({ check: '', install: null })
      expect(backgroundFeed(there, WIN_ON), channel).toBeNull()
    }
  })

  it('never installs from an address given by hand, nor from a run from the sources', () => {
    expect(updateSources(linux('appimage', { env: 'https://env.example/feed.json', setting: 'https://set.example/feed.json' })).install).toBe('https://lucium.app/updates/linux-x64/appimage/feed.json')
    expect(updateSources(linux(null, { env: 'https://env.example/latest', setting: 'https://set.example/latest' }))).toEqual({ check: 'https://env.example/latest', install: null })
    expect(updateSources(linux('appimage', { builtApp: false }))).toEqual({ check: 'https://lucium.app/updates/linux-x64/appimage/feed.json', install: null })
  })

  it('reads nothing from a built-in address that is not the system’s feed (not https, not ending with feed.json)', () => {
    for (const builtIn of ['http://lucium.app/updates/linux-x64/feed.json', 'https://lucium.app/updates/linux-x64/', 'https://lucium.app/updates/linux-x64/other.json']) {
      expect(updateSources(linux('appimage', { builtIn })), builtIn).toEqual({ check: '', install: null })
    }
  })

  it('looks in the background only while ITS OWN switch is on (the one of Windows: `windowsAutoUpdate`); the old autoUpdate decides nothing there', () => {
    for (const packaging of ['appimage', 'deb'] as const) {
      expect(backgroundFeed(linux(packaging), WIN_ON), packaging).toBe(`https://lucium.app/updates/linux-x64/${packaging}/feed.json`)
      expect(backgroundFeed(linux(packaging), MAC_ON), packaging).toBeNull()
      expect(backgroundFeed(linux(packaging), ALL_OFF), packaging).toBeNull()
    }
    // The switch is read as a real `true` only.
    expect(backgroundFeed(linux('appimage'), { autoUpdate: true, windowsAutoUpdate: 'yes' as unknown as boolean })).toBeNull()
  })

  it('still reads an address given by hand in the background on a copy that is neither, with the switch on', () => {
    expect(backgroundFeed(linux(null, { setting: 'https://set.example/latest' }), WIN_ON)).toBe('https://set.example/latest')
    expect(backgroundFeed(linux(null, { setting: 'https://set.example/latest' }), MAC_ON)).toBeNull()
  })

  it('offers the test channel in the Settings to an AppImage and a .deb that carry a test address, and not to another copy', () => {
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', LINUX_TEST)
    runningOn('linux')
    vi.stubEnv('APPIMAGE', '/home/ana/Apps/Lucium.AppImage')
    expect(testChannelAvailable()).toBe(true)
    expect(testChannelOfSnapshot()).toEqual({ updateTestChannel: true })
    vi.stubEnv('APPIMAGE', '')
    runningFrom('/opt/Lucium/lucium')
    expect(testChannelAvailable()).toBe(true)
    runningFrom('/home/ana/src/lucium/node_modules/electron/dist/electron')
    expect(testChannelAvailable()).toBe(false)
    expect(testChannelOfSnapshot()).toEqual({})
  })

  it('reads the built-in address of this run for the menu through the current facts, by the packaging this run is', () => {
    vi.stubEnv('MAIN_VITE_UPDATE_FEED', LINUX_STABLE)
    vi.stubEnv('LUCIUM_UPDATE_FEED', undefined)
    runningOn('linux')
    vi.stubEnv('APPIMAGE', '/home/ana/Apps/Lucium.AppImage')
    // A run from the sources (the test is not a built application) reads the address for the menu and installs nothing, and reads none in the background.
    expect(currentUpdateSources({ updateFeedUrl: '', updateChannel: 'stable' })).toEqual({ check: 'https://lucium.app/updates/linux-x64/appimage/feed.json', install: null })
    expect(currentBackgroundFeed({ updateFeedUrl: '', updateChannel: 'stable', ...WIN_ON })).toBeNull()
    vi.stubEnv('APPIMAGE', '')
    runningFrom('/opt/Lucium/lucium')
    expect(currentUpdateSources({ updateFeedUrl: '', updateChannel: 'stable' })).toEqual({ check: 'https://lucium.app/updates/linux-x64/deb/feed.json', install: null })
    runningFrom('/home/ana/src/lucium/node_modules/electron/dist/electron')
    expect(currentUpdateSources({ updateFeedUrl: '', updateChannel: 'stable' })).toEqual({ check: '', install: null })
  })

  it('says in the snapshot that the package manager installs the updates of a .deb, and of nothing else', () => {
    runningOn('linux')
    vi.stubEnv('APPIMAGE', '')
    runningFrom('/opt/Lucium/lucium')
    expect(updatesByPackageOfSnapshot()).toEqual({ updatesByPackage: true })
    vi.stubEnv('APPIMAGE', '/home/ana/Apps/Lucium.AppImage')
    expect(updatesByPackageOfSnapshot()).toEqual({})
    runningOn('win32')
    expect(updatesByPackageOfSnapshot()).toEqual({})
  })

  it('says in the snapshot that a copy that is neither has no update path, and nothing for an AppImage, a .deb, macOS or Windows', () => {
    runningOn('linux')
    vi.stubEnv('APPIMAGE', '')
    expect(updatesByHandOfSnapshot()).toEqual({ updatesByHand: true })
    vi.stubEnv('APPIMAGE', '/home/ana/Apps/Lucium.AppImage')
    expect(updatesByHandOfSnapshot()).toEqual({})
    runningOn('darwin')
    expect(updatesByHandOfSnapshot()).toEqual({})
    runningOn('win32')
    expect(updatesByHandOfSnapshot()).toEqual({})
  })
})

// Windows builds carry the address of their feed (windows.yml) and read it (windows-update.ts): the lot of the client lifted the rule above for them. The look in
// the background follows a switch of its own, `windowsAutoUpdate`, OFF by default (the maintainer's decision of 23 November 2026; shared/platform.ts `autoUpdateOn`).
describe('Windows reads the built-in address, when asked', () => {
  const WIN_STABLE = 'https://lucium.app/updates/win32-x64/feed.json'
  const WIN_TEST = 'https://test.lucium.app/updates/win32-x64/feed.json'
  const win = (over: Partial<Parameters<typeof updateSources>[0]> = {}) => facts({ builtIn: WIN_STABLE, builtInTest: WIN_TEST, platform: 'win32', ...over })

  it('checks and installs from the built-in address of the channel the setting follows, in the built application', () => {
    expect(updateSources(win())).toEqual({ check: WIN_STABLE, install: WIN_STABLE })
    expect(updateSources(win({ channel: 'test' }))).toEqual({ check: WIN_TEST, install: WIN_TEST })
  })

  it('never installs from an address given by hand (the environment, the setting), nor from a run from the sources', () => {
    expect(updateSources(win({ env: 'https://env.example/feed.json', setting: 'https://set.example/feed.json' }))).toEqual({ check: WIN_STABLE, install: WIN_STABLE })
    expect(updateSources(win({ builtIn: '', builtInTest: '', env: 'https://env.example/feed.json' }))).toEqual({ check: 'https://env.example/feed.json', install: null })
    expect(updateSources(win({ builtApp: false }))).toEqual({ check: WIN_STABLE, install: null })
  })

  it('refuses a built-in address that is not https', () => {
    expect(updateSources(win({ builtIn: 'http://lucium.app/updates/win32-x64/feed.json' }))).toEqual({ check: 'http://lucium.app/updates/win32-x64/feed.json', install: null })
  })

  it('looks in the background only while ITS OWN switch is on, on either channel; the old autoUpdate decides nothing there', () => {
    for (const channel of ['stable', 'test'] as const) {
      expect(backgroundFeed(win({ channel }), WIN_ON), channel).toBe(channel === 'test' ? WIN_TEST : WIN_STABLE)
      // The old switch, on in every profile of the 1.1.5 though nobody chose it, reads nothing: the new one is off by default.
      expect(backgroundFeed(win({ channel }), MAC_ON), channel).toBeNull()
      expect(backgroundFeed(win({ channel }), ALL_OFF), channel).toBeNull()
    }
    expect(backgroundFeed(win(), BOTH_ON)).toBe(WIN_STABLE)
    expect(backgroundFeed(win(), { autoUpdate: true, windowsAutoUpdate: 'yes' as unknown as boolean })).toBeNull()
  })

  it('keeps the built-in address out of a run from the sources, switch on: only an address given by hand is read', () => {
    expect(backgroundFeed(win({ builtApp: false }), WIN_ON)).toBeNull()
    expect(backgroundFeed(win({ builtApp: false, setting: 'https://set.example/feed.json' }), WIN_ON)).toBe('https://set.example/feed.json')
    expect(backgroundFeed(win({ builtApp: false, setting: 'https://set.example/feed.json' }), MAC_ON)).toBeNull()
  })

  it('never reads the switch of Windows on macOS: it follows autoUpdate alone', () => {
    expect(backgroundFeed(facts({ platform: 'darwin' }), WIN_ON)).toBeNull()
    expect(backgroundFeed(facts({ platform: 'darwin' }), MAC_ON)).toBe(BUILT_IN)
  })

  it('offers the test channel in the Settings when the build carries a test address, and not otherwise', () => {
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', WIN_TEST)
    runningOn('win32')
    expect(testChannelAvailable()).toBe(true)
    expect(testChannelOfSnapshot()).toEqual({ updateTestChannel: true })
    vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', undefined)
    expect(testChannelOfSnapshot()).toEqual({})
  })

  it('reads the built-in addresses of this run for the menu, and the switch of this system for the background, through the current facts', () => {
    vi.stubEnv('MAIN_VITE_UPDATE_FEED', WIN_STABLE)
    vi.stubEnv('LUCIUM_UPDATE_FEED', undefined)
    runningOn('win32')
    // A run from the sources (the test is not a built application) reads the built-in address for the menu and installs nothing, and reads none in the background.
    expect(currentUpdateSources({ updateFeedUrl: '', updateChannel: 'stable' })).toEqual({ check: WIN_STABLE, install: null })
    expect(currentBackgroundFeed({ updateFeedUrl: '', updateChannel: 'stable', ...WIN_ON })).toBeNull()
    expect(currentBackgroundFeed({ updateFeedUrl: 'https://set.example/feed.json', updateChannel: 'stable', ...WIN_ON })).toBe('https://set.example/feed.json')
    expect(currentBackgroundFeed({ updateFeedUrl: 'https://set.example/feed.json', updateChannel: 'stable', ...MAC_ON })).toBeNull()
  })
})

describe('unpublishedWhenMissing: when a 404 means that nothing was published', () => {
  const builtIn = 'https://lucium.app/updates/win32-x64/feed.json'
  const facts = { builtIn, builtInTest: '', channel: 'stable' as const, builtApp: true, platform: 'win32' as NodeJS.Platform, packaging: null, env: undefined, setting: '' }

  it('only for the address built into a built Windows or Linux application', () => {
    expect(unpublishedWhenMissing(facts, builtIn)).toBe(true)
    expect(unpublishedWhenMissing({ ...facts, platform: 'darwin' }, builtIn)).toBe(false)
    expect(unpublishedWhenMissing({ ...facts, builtApp: false }, builtIn)).toBe(false)
    expect(unpublishedWhenMissing(facts, 'https://example.com/wrong.json')).toBe(false)
    expect(unpublishedWhenMissing({ ...facts, builtIn: '' }, '')).toBe(false)
  })
})
