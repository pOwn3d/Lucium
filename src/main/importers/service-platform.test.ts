import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createInitialState, type Action, type Ctx } from '@shared/sidebar'
import { browserDataDirs } from '../platform/paths'
import { importFolderOf } from '../shell/menu-actions'
import { ImportService, type ImportDeps } from './service'

// The import on a system other than macOS, played on this machine: a pretend Linux home with the folders its browsers use. What a real Linux
// holds was not looked at (docs/plateformes.md); this holds the part that can be: where the service looks, and what it offers.
const root = mkdtempSync(join(tmpdir(), 'lucium-import-linux-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const put = (relative: string, content: string) => {
  const path = join(root, relative)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}
const bookmarks = (url: string) => JSON.stringify({ roots: { bookmark_bar: { type: 'folder', name: 'Barre', children: [{ type: 'url', name: 'Signet', url }] } } })

put('.config/google-chrome/Local State', JSON.stringify({ profile: { info_cache: { Default: { name: 'Perso' } } } }))
put('.config/google-chrome/Default/Bookmarks', bookmarks('https://chrome-linux.example/'))
put('custom-config/BraveSoftware/Brave-Browser/Default/Bookmarks', bookmarks('https://brave-xdg.example/'))
// The macOS layout is also there: a Linux service must not look at it.
put('Library/Application Support/Vivaldi/Default/Bookmarks', bookmarks('https://vivaldi-mac.example/'))
put('Library/Application Support/Arc/StorableSidebar.json', JSON.stringify({ sidebar: { containers: [{ spaces: [], items: [] }] } }))

const WHEN = Date.UTC(2026, 3, 2, 10, 0, 0)
const dispatched: Action[] = []
const service = (extra: Partial<ImportDeps> = {}) => {
  let n = 0
  const ctx: Ctx = { now: WHEN, newId: () => `i${++n}` }
  return new ImportService({
    home: root,
    ctx: () => ctx,
    dispatch: (action) => dispatched.push(action),
    state: () => createInitialState(ctx),
    mergeHistory: (entries) => entries.length,
    chooseFile: async () => null,
    ...extra
  })
}

describe('the import on Linux', () => {
  it('looks in ~/.config, offers Chrome with its profile and the bookmarks file, and offers neither Safari nor Arc', () => {
    const sources = service({ platform: 'linux' }).listSources()
    // "Autre navigateur" (the user picks the file) is offered everywhere.
    expect(sources.map((s) => s.id)).toEqual(['chrome', 'html', 'other'])
    expect(sources[0]!.profiles).toEqual([{ id: 'Default', name: 'Perso' }])
  })

  it('names the browsers of Linux as their .desktop entries do, in the list, the space and the report', async () => {
    const home = mkdtempSync(join(tmpdir(), 'lucium-import-desktop-'))
    try {
      const write = (relative: string, content: string) => {
        mkdirSync(dirname(join(home, relative)), { recursive: true })
        writeFileSync(join(home, relative), content)
      }
      write('.config/google-chrome/Default/Bookmarks', bookmarks('https://chrome-desktop.example/'))
      write('.config/microsoft-edge/Default/Bookmarks', bookmarks('https://edge-desktop.example/'))
      write('.mozilla/firefox/abc.default/places.sqlite', '')
      for (const [file, name] of [['google-chrome', 'Google Chrome'], ['microsoft-edge', 'Microsoft Edge'], ['firefox', 'Firefox']]) write(`entries/${file}.desktop`, `[Desktop Entry]\nName=${name}\n`)
      const actions: Action[] = []
      const named = service({ platform: 'linux', home, desktopFolders: [join(home, 'entries')], dispatch: (action) => actions.push(action) })
      const list = named.listSources().filter((s) => s.id !== 'html' && s.id !== 'other')
      expect(list.map((s) => [s.id, s.name])).toEqual([['chrome', 'Google Chrome'], ['firefox', 'Firefox'], ['edge', 'Microsoft Edge']])
      const report = await named.run({ source: 'chrome', categories: ['bookmarks'] })
      expect(report.message).toContain('Google Chrome')
      expect((actions[0] as Extract<Action, { type: 'import/merge' }>).spaces[0]?.name).toBe('Google Chrome')
      // Without the entries: the generic labels, numbered when two are the same.
      const bare = service({ platform: 'linux', home, desktopFolders: [join(home, 'nowhere')] }).listSources()
      expect(bare.slice(0, 3).map((s) => s.name)).toEqual(['Navigateur basé sur Chromium', 'Navigateur basé sur Gecko', 'Navigateur basé sur Chromium (2)'])
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })

  it('follows XDG_CONFIG_HOME', () => {
    const sources = service({ platform: 'linux', paths: { xdgConfigHome: join(root, 'custom-config') } }).listSources()
    expect(sources.map((s) => s.id)).toEqual(['brave', 'html', 'other'])
  })

  it('imports the bookmarks of the Linux folder', async () => {
    const report = await service({ platform: 'linux' }).run({ source: 'chrome', categories: ['bookmarks'] })
    expect(report.ok).toBe(true)
    expect(report.bookmarks).toBe(1)
    expect(dispatched.length).toBeGreaterThan(0)
  })

  it('refuses a source the system does not have, even when asked for by name', async () => {
    // The Arc file of the pretend home exists: without the system's refusal it would be read.
    const report = await service({ platform: 'linux' }).run({ source: 'arc', categories: ['sidebar'] })
    expect(report.ok).toBe(false)
    expect(report.message).toBe('Ce navigateur n’est pas pris en charge.')
    expect((await service({ platform: 'win32' }).run({ source: 'safari', categories: ['bookmarks'] })).message).toBe('Ce navigateur n’est pas pris en charge.')
  })

  it('finds a Firefox installed as a snap, in its own folder, when the ordinary one is missing', () => {
    // A second pretend home: only the snap folder of Firefox exists in it.
    const snapHome = mkdtempSync(join(tmpdir(), 'lucium-import-snap-'))
    try {
      const profile = join(snapHome, 'snap/firefox/common/.mozilla/firefox/abc123.default')
      mkdirSync(profile, { recursive: true })
      writeFileSync(join(profile, 'places.sqlite'), '')
      const sources = service({ platform: 'linux', home: snapHome }).listSources()
      expect(sources.map((s) => s.id)).toContain('firefox')
      expect(sources.find((s) => s.id === 'firefox')!.profiles).toEqual([{ id: 'abc123.default', name: 'default' }])
    } finally {
      rmSync(snapHome, { recursive: true, force: true })
    }
  })

  it('still looks in Application Support when no platform is given, as it always did', () => {
    expect(service().listSources().map((s) => s.id)).toEqual(expect.arrayContaining(['vivaldi', 'arc', 'safari']))
  })
})

// The pre-release channels and the forks: the folders their publishers' code or documents give (docs/plateformes.md), never seen on a real machine.
const OTHERS: ReadonlyArray<readonly [id: string, windows: string, linux: readonly string[]]> = [
  ['chrome-beta', 'Local\\Google\\Chrome Beta\\User Data', ['.config/google-chrome-beta']],
  ['chrome-canary', 'Local\\Google\\Chrome SxS\\User Data', ['.config/google-chrome-canary']],
  ['brave-beta', 'Local\\BraveSoftware\\Brave-Browser-Beta\\User Data', ['.config/BraveSoftware/Brave-Browser-Beta']],
  ['brave-nightly', 'Local\\BraveSoftware\\Brave-Browser-Nightly\\User Data', ['.config/BraveSoftware/Brave-Browser-Nightly']],
  ['edge-beta', 'Local\\Microsoft\\Edge Beta\\User Data', ['.config/microsoft-edge-beta']],
  ['edge-dev', 'Local\\Microsoft\\Edge Dev\\User Data', ['.config/microsoft-edge-dev']],
  ['edge-canary', 'Local\\Microsoft\\Edge SxS\\User Data', ['.config/microsoft-edge-canary']],
  ['zen', 'Roaming\\zen\\Profiles', ['.zen', '.config/zen']],
  ['librewolf', 'Roaming\\librewolf\\Profiles', ['.librewolf', '.config/librewolf/librewolf', '.var/app/io.gitlab.librewolf-community/.librewolf']],
  ['waterfox', 'Roaming\\Waterfox\\Profiles', ['.waterfox']],
  ['floorp', 'Roaming\\Floorp\\Profiles', ['.floorp', '.config/floorp']]
]

describe('the pre-release channels and the forks, outside macOS', () => {
  it.each(OTHERS)('%s has its folder on Windows and on Linux', (id, windows, linux) => {
    expect(browserDataDirs({ id }, 'win32', { home: 'C:\\Users\\u' })).toEqual([`C:\\Users\\u\\AppData\\${windows}`])
    expect(browserDataDirs({ id }, 'linux', { home: '/home/u' })).toEqual(linux.map((relative) => `/home/u/${relative}`))
  })

  it.each(OTHERS)('%s is offered on Linux, wherever its profile is', (id, _windows, linux) => {
    const gecko = ['zen', 'librewolf', 'waterfox', 'floorp'].includes(id)
    for (const folder of linux) {
      const home = mkdtempSync(join(tmpdir(), 'lucium-import-other-'))
      try {
        const file = join(home, folder, gecko ? 'abc.default/places.sqlite' : 'Default/Bookmarks')
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, '')
        expect(service({ platform: 'linux', home }).listSources().map((s) => s.id)).toEqual([id, 'html', 'other'])
      } finally {
        rmSync(home, { recursive: true, force: true })
      }
    }
  })

  it('follows XDG_CONFIG_HOME for the folders that live under it, and only for those', () => {
    const env = { home: '/home/u', xdgConfigHome: '/x' }
    expect(browserDataDirs({ id: 'zen' }, 'linux', env)).toEqual(['/home/u/.zen', '/x/zen'])
    expect(browserDataDirs({ id: 'edge-dev' }, 'linux', env)).toEqual(['/x/microsoft-edge-dev'])
  })
})

describe('the folder the file chooser opens in', () => {
  it('is the data folder of the browser on each system, or the home folder when the system does not know it', () => {
    expect(importFolderOf('chrome', '/Users/u')).toBe('/Users/u/Library/Application Support/Google/Chrome')
    expect(importFolderOf('chrome', '/home/u', 'linux', {})).toBe('/home/u/.config/google-chrome')
    expect(importFolderOf('chrome', 'C:\\Users\\u', 'win32', { localAppData: 'C:\\Users\\u\\AppData\\Local' })).toBe('C:\\Users\\u\\AppData\\Local\\Google\\Chrome\\User Data')
    expect(importFolderOf('arc', '/home/u', 'linux')).toBe('/home/u')
    // Safari and the saved pages are looked for with the path module of the machine (Safari is offered on a Mac only, where it is the same).
    expect(importFolderOf('safari', '/Users/u')).toBe(join('/Users/u', 'Library', 'Safari'))
    expect(importFolderOf('html', '/home/u', 'linux')).toBe(join('/home/u', 'Downloads'))
  })
})
