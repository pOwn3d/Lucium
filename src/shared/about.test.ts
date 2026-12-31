import { afterEach, describe, expect, it } from 'vitest'
import { aboutVersionLine, ABOUT_LICENSE, ABOUT_ROWS, ABOUT_TARGETS, COMPANY_URL, ISSUES_URL, LICENSES_DOC, aboutShownDetail, REPOSITORY_URL, aboutCheckNote, aboutCopyright, aboutCredit, aboutEngine, aboutEngineLabel, aboutFootnote, aboutPanelOptions, aboutTagline, aboutReport, aboutUrl, aboutVersion, aboutVersionLabel, displayAddress, parseAboutTarget, aboutCheckedLine, aboutStatusTitle, aboutShowsCheckNote } from './about'
import { isNavigableUrl } from './url'
import { setLanguage } from './i18n'
import { frenchSpaces } from './french-typography'

describe('the addresses of the About group', () => {
  const addresses = { site: COMPANY_URL, source: REPOSITORY_URL, issues: ISSUES_URL, news: `${REPOSITORY_URL}/releases/latest` }

  it('are all valid https addresses, without credentials, a query or a fragment', () => {
    for (const [name, address] of Object.entries(addresses)) {
      expect(URL.canParse(address), name).toBe(true)
      const url = new URL(address)
      expect(url.protocol, name).toBe('https:')
      expect(url.username + url.password, name).toBe('')
      expect(url.search + url.hash, name).toBe('')
      expect(address, name).toBe(address.trim())
    }
  })

  it('are addresses a tab may open (the reducer refuses anything else)', () => {
    for (const address of Object.values(addresses)) expect(isNavigableUrl(address), address).toBe(true)
  })

  it('point the company link at ConsilioWEB and the issues at the repository', () => {
    expect(new URL(COMPANY_URL).hostname).toBe('consilioweb.fr')
    expect(ISSUES_URL).toBe(`${REPOSITORY_URL}/issues`)
  })

  it('are what aboutUrl resolves, the licences excepted', () => {
    expect(aboutUrl('site')).toBe(COMPANY_URL)
    expect(aboutUrl('source')).toBe(REPOSITORY_URL)
    expect(aboutUrl('issues')).toBe(ISSUES_URL)
    expect(aboutUrl('news')).toBe(`${REPOSITORY_URL}/releases/latest`)
    expect(aboutUrl('licenses')).toBeNull()
  })

  it('lead the news to the last published release, never to the list where the owner also sees the drafts', () => {
    expect(aboutUrl('news')).toBe('https://github.com/pOwn3d/Lucium/releases/latest')
    expect(ABOUT_ROWS.find((row) => row.target === 'news')!.detail).toBe('github.com/pOwn3d/Lucium/releases/latest')
  })

  it('are shown without their scheme or a closing slash', () => {
    expect(displayAddress('https://consilioweb.fr')).toBe('consilioweb.fr')
    expect(displayAddress('https://consilioweb.fr/')).toBe('consilioweb.fr')
    expect(displayAddress(REPOSITORY_URL)).toBe(REPOSITORY_URL.replace('https://', ''))
  })
})

describe('parseAboutTarget', () => {
  it('lets the five words through', () => {
    for (const target of ABOUT_TARGETS) expect(parseAboutTarget(target)).toBe(target)
  })

  it('refuses an address, a path, a name from the prototype and anything that is not a string', () => {
    for (const raw of ['https://consilioweb.fr', 'javascript:alert(1)', 'file:///etc/passwd', '../docs', 'Site', ' site', 'site ', '', '__proto__', 'constructor', 'toString']) {
      expect(parseAboutTarget(raw), String(raw)).toBeNull()
    }
    for (const raw of [undefined, null, 0, true, {}, [], ['site'], { target: 'site' }]) expect(parseAboutTarget(raw)).toBeNull()
  })
})

describe('the rows of the group', () => {
  it('follow the brief: the company first, then the code, the problems, the news, the licences', () => {
    expect(ABOUT_ROWS.map((row) => row.target)).toEqual(['site', 'source', 'issues', 'news', 'licenses'])
    expect(ABOUT_ROWS.map((row) => row.label)).toEqual(['Un projet de ConsilioWEB', 'Code source et contributions', 'Signaler un problème', 'Nouveautés', 'Licences des composants'])
  })

  it('cover every target once, each showing where it leads', () => {
    // `tweaks` is the gallery of the Settings group of the Tweaks, not a line of the About group.
    expect([...ABOUT_ROWS.map((row) => row.target), 'tweaks'].sort()).toEqual([...ABOUT_TARGETS].sort())
    expect(ABOUT_ROWS[0]!.detail).toBe('consilioweb.fr')
    for (const row of ABOUT_ROWS) {
      const url = aboutUrl(row.target)
      expect(row.detail, row.target).toBe(url === null ? LICENSES_DOC : displayAddress(url))
    }
  })
})

describe('the gallery of the Tweaks', () => {
  afterEach(() => setLanguage('fr'))

  it.each([
    ['fr', 'https://lucium.app/retouches/'],
    ['en', 'https://lucium.app/en/tweaks/'],
    ['es', 'https://lucium.app/en/tweaks/']
  ] as const)('is the page of the site in the language %s', (language, address) => {
    setLanguage(language)
    expect(aboutUrl('tweaks')).toBe(address)
  })
})

describe('the texts', () => {
  it('say what the brief says', () => {
    expect(aboutTagline()).toBe('Navigateur libre et communautaire, gratuit, code ouvert — licence GPL-3.0-or-later')
    expect(aboutCopyright()).toBe('© 2026 les contributeurs de Lucium — un projet de ConsilioWEB')
    expect(aboutCredit()).toBe('Un projet de ConsilioWEB')
    expect(aboutFootnote()).toBe('Rien n’est envoyé à ConsilioWEB. Un lien ne s’ouvre que si vous cliquez dessus.')
  })

  it('are read in the language of the interface when they are shown, the macOS panel included', () => {
    setLanguage('en')
    try {
      expect(aboutTagline()).toBe('A free, community-made, open-source browser that costs nothing — GPL-3.0-or-later license')
      expect(ABOUT_ROWS[0]!.label).toBe('A ConsilioWEB project')
      expect(aboutVersionLabel('')).toBe('Unknown version')
      const panel = aboutPanelOptions(undefined)
      expect(panel.applicationVersion).toBe('unknown')
      expect(panel.copyright).toBe('© 2026 the Lucium contributors — a ConsilioWEB project')
      expect(panel.credits).toBe('A free, community-made, open-source browser that costs nothing.\nGPL-3.0-or-later license.\nhttps://consilioweb.fr')
    } finally {
      setLanguage('fr')
    }
  })
})

describe('aboutVersion', () => {
  it('keeps a version and nothing else', () => {
    expect(aboutVersion('0.1.0')).toBe('0.1.0')
    expect(aboutVersion('1.2')).toBe('1.2')
    expect(aboutVersion('2.0.0-beta.1')).toBe('2.0.0-beta.1')
    expect(aboutVersion('1.0.0+build.5')).toBe('1.0.0+build.5')
  })

  it('answers an empty text for what is not one (markup, a long text, another type)', () => {
    for (const raw of ['', ' 0.1.0', '0.1.0 ', 'v0.1.0', 'dev', '0.1.0<script>', '<b>1</b>', '1.2.3.4.5', `1.0.0-${'x'.repeat(40)}`, undefined, null, 1, {}, ['0.1.0']]) {
      expect(aboutVersion(raw), String(raw)).toBe('')
    }
  })

  it('is formatted as "Version 0.1.0", or "Version inconnue" without one', () => {
    expect(aboutVersionLabel('0.1.0')).toBe('Version 0.1.0')
    expect(aboutVersionLabel('')).toBe('Version inconnue')
    expect(aboutVersionLabel('<b>')).toBe('Version inconnue')
    expect(aboutVersionLabel(undefined)).toBe('Version inconnue')
  })
})

describe('aboutPanelOptions', () => {
  it('carries the name, the version, the copyright, the licence and the site', () => {
    const options = aboutPanelOptions('0.1.0')
    expect(options.applicationName).toBe('Lucium')
    expect(options.applicationVersion).toBe('0.1.0')
    expect(options.copyright).toBe(aboutCopyright())
    expect(options.credits).toBe('Navigateur libre et communautaire, gratuit, code ouvert.\nLicence GPL-3.0-or-later.\nhttps://consilioweb.fr')
    expect(options.credits).toContain(ABOUT_LICENSE)
    expect(options.credits).toContain(COMPANY_URL)
  })

  it('shows no second number in parentheses after the version', () => {
    expect(aboutPanelOptions('0.1.0').version).toBe('')
  })

  it('never hands the panel a version it was not given as one', () => {
    expect(aboutPanelOptions('<script>').applicationVersion).toBe('inconnue')
    expect(aboutPanelOptions(undefined).applicationVersion).toBe('inconnue')
  })

  it('is text only', () => {
    for (const value of Object.values(aboutPanelOptions('0.1.0'))) expect(typeof value).toBe('string')
  })
})

describe('what the About window says of the engine', () => {
  const engine = aboutEngine({ chrome: '156.0.7339.41', electron: '45.2.0' }, 'darwin')

  it('keeps the major versions and names the system', () => {
    expect(engine).toEqual({ chromium: '156', electron: '45', platform: 'macOS' })
    expect(aboutEngineLabel(engine)).toBe('Chromium 156 · Electron 45 · macOS')
    expect(aboutEngine({}, 'freebsd').platform).toBe('freebsd')
  })

  it('says on Linux, which has no update installer, that updates are by hand; and nothing on macOS or Windows (their answer keeps its three words)', () => {
    expect(engine).not.toHaveProperty('updatesByHand')
    expect(aboutEngine({}, 'linux').updatesByHand).toBe(true)
    expect(aboutEngine({}, 'win32')).not.toHaveProperty('updatesByHand')
    // A Linux copy that is an AppImage or a .deb has an update path; one that is neither has none.
    expect(aboutEngine({}, 'linux', 'appimage')).not.toHaveProperty('updatesByHand')
    expect(aboutEngine({}, 'linux', 'deb')).not.toHaveProperty('updatesByHand')
    expect(aboutEngine({}, 'linux', null).updatesByHand).toBe(true)
    // The processor is a Mac's alone: « Mac Intel » is never read elsewhere (off-mac-texts.test.ts).
    for (const platform of ['linux', 'win32']) expect(aboutEngine({}, platform, null, 'x64')).not.toHaveProperty('mac')
    // Windows names its processor too; Linux names none.
    setLanguage('fr')
    expect(aboutVersionLine('1.0.0', aboutEngine({}, 'win32', null, 'x64'))).toContain('Windows 64 bits (x64)')
    expect(aboutVersionLine('1.0.0', aboutEngine({}, 'win32', null, 'arm64'))).toContain('Windows 64 bits (Arm)')
    expect(aboutEngine({}, 'linux', null, 'x64')).not.toHaveProperty('windows')
    expect(aboutEngine({}, 'win32')).toEqual({ chromium: '', electron: '', platform: 'Windows' })
    // The flags are not part of what a bug report copies.
    expect(aboutReport('0.1.0', aboutEngine({ chrome: '156.0', electron: '45.2' }, 'linux'))).toBe('Lucium 0.1.0 · Chromium 156 · Electron 45 · Linux')
    expect(aboutReport('0.1.0', aboutEngine({ chrome: '156.0', electron: '45.2' }, 'win32'))).toBe('Lucium 0.1.0 · Chromium 156 · Electron 45 · Windows')
  })

  it('keeps the note of macOS, and asks Windows and Linux to check by hand with the day of the build', () => {
    setLanguage('fr')
    const macNote = frenchSpaces('Ce bouton vérifie tout de suite, que « Rechercher les mises à jour automatiquement » soit activé ou non.')
    expect(aboutCheckNote(null)).toBe(macNote)
    const mac = aboutEngine({}, 'darwin', null, 'arm64', false, '26.2', '2026-12-28')
    expect(mac).not.toHaveProperty('built')
    expect(aboutCheckNote(mac)).toBe(macNote)
    expect(aboutShowsCheckNote(mac)).toBe(false)
    expect(aboutShowsCheckNote(null)).toBe(false)
    for (const platform of ['win32', 'linux']) {
      const built = aboutEngine({}, platform, 'appimage', 'x64', false, undefined, '2026-12-28')
      expect(aboutShowsCheckNote(built), platform).toBe(true)
      expect(aboutCheckNote(built), platform).toBe(frenchSpaces('Vérifiez à la main si une version plus récente existe : cette copie a été construite le 28 décembre 2026.'))
    }
    setLanguage('en')
    expect(aboutCheckNote(aboutEngine({}, 'win32', null, 'x64', false, undefined, '2026-12-28'))).toBe('Check by hand whether a newer version exists: this copy was built on December 28, 2026.')
    setLanguage('fr')
  })

  it('invents no date when the build wrote none, or something that is not a day', () => {
    setLanguage('fr')
    for (const built of [undefined, '', 'hier', '2026-13-01', '2026-02-30', '2026-12-28T10:00']) {
      const engine = aboutEngine({}, 'linux', null, 'x64', false, undefined, built)
      expect(engine, String(built)).not.toHaveProperty('built')
      expect(aboutCheckNote(engine), String(built)).toBe(frenchSpaces('Vérifiez à la main si une version plus récente existe.'))
    }
  })

  it('leaves a package of the Microsoft Store to the Store', () => {
    setLanguage('fr')
    const store = aboutEngine({}, 'win32', null, 'x64', true, undefined, '2026-12-28')
    expect(aboutShowsCheckNote(store)).toBe(true)
    expect(aboutCheckNote(store)).toContain('Microsoft Store')
  })

  it('leaves out a version that is not one, rather than printing it', () => {
    expect(aboutEngineLabel(aboutEngine({ chrome: undefined, electron: '<b>45</b>' }, 'win32'))).toBe('Windows')
  })

  it('starts a bug report with the version and the engine, in one line', () => {
    expect(aboutReport('0.1.0', engine)).toBe('Lucium 0.1.0 · Chromium 156 · Electron 45 · macOS')
    expect(aboutReport(42, engine)).toBe('Lucium version inconnue · Chromium 156 · Electron 45 · macOS')
  })
})

describe('the card of the updates and the report of a bug', () => {
  const at = new Date(2026, 11, 26, 9, 12).getTime()

  it('says when the last look was, today or another day, and that Lucium made it', () => {
    setLanguage('fr')
    expect(aboutCheckedLine({ kind: 'current', checkedAt: at, automatic: true }, at + 60_000)).toBe('Vérifié aujourd’hui à 09:12 · automatiquement')
    expect(aboutCheckedLine({ kind: 'current', checkedAt: at }, at + 86_400_000)).toBe('Vérifié le 26 décembre à 09:12')
    expect(aboutCheckedLine({ kind: 'current' }, at)).toBe('')
    expect(aboutCheckedLine(null, at)).toBe('')
  })

  it('names the version of macOS in the report, and never on another system', () => {
    expect(aboutEngineLabel(aboutEngine({ chrome: '156.0', electron: '45.2' }, 'darwin', null, 'arm64', false, '26.2'))).toBe('Chromium 156 · Electron 45 · macOS 26.2')
    expect(aboutEngineLabel(aboutEngine({ chrome: '156.0', electron: '45.2' }, 'win32', null, 'x64', false, '10.0'))).toBe('Chromium 156 · Electron 45 · Windows')
    expect(aboutEngine({}, 'darwin', null, 'arm64', false, 'not a version').system).toBeUndefined()
  })
})

describe('a newer version that waits', () => {
  it('is named by the card of the updates', () => {
    expect(aboutStatusTitle({ kind: 'available', version: '1.1.31' })).toMatch(/1\.1\.31/)
  })
})

describe('what a row shows of where it leads', () => {
  it('names the list of the licences instead of the path of its file, and leaves an address alone', () => {
    expect(aboutShownDetail(LICENSES_DOC)).toBe('Voir la liste')
    expect(aboutShownDetail('consilioweb.fr')).toBe('consilioweb.fr')
  })
})
