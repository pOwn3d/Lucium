import { afterEach, describe, expect, it } from 'vitest'
import { setKeyPlatform, setLanguage } from './i18n'
import { defaultSettings, type Settings } from './model'
import { CHECK_AREAS, SENSITIVE_PERMISSIONS, checksToReview, securityCheck, securityCheckSummary, sitesAllowedSensitive, type SecurityFacts, checkTarget } from './security-check'
import { PRESETS, presetChange } from './settings-presets'

afterEach(() => {
  setLanguage('fr')
  setKeyPlatform(undefined)
})

const facts = (over: Partial<Settings> = {}, rest: Partial<SecurityFacts> = {}): SecurityFacts => ({ settings: { ...defaultSettings(), ...over }, sitePermissions: {}, extensions: [], ...rest })
const row = (rows: ReturnType<typeof securityCheck>, id: string) => rows.find((r) => r.id === id)

describe('the lines of the security check', () => {
  it('files every line under one of the five areas, in the order the page shows them, and gives each a sentence', () => {
    const rows = securityCheck(facts({ passwordManager: true }, { engine: { name: 'Electron', version: '45.2.1' } }))
    for (const r of rows) {
      expect(CHECK_AREAS).toContain(r.area)
      expect(r.text.length).toBeGreaterThan(10)
    }
    expect(new Set(rows.map((r) => r.area))).toEqual(new Set(CHECK_AREAS))
  })

  it('says each protection as it stands: on is in order, off is worth a look', () => {
    const on = securityCheck(facts({ blockAds: true, httpsUpgrade: true, blockThirdPartyCookies: true, stripTrackingParams: true, sendGpc: true, reduceFingerprint: true, autoUpdate: true }))
    for (const id of ['prot-blocker', 'prot-https', 'prot-cookies', 'prot-params', 'prot-gpc', 'prot-fingerprint', 'upd-auto']) expect(row(on, id)?.status, id).toBe('good')
    const off = securityCheck(facts({ blockAds: false, blockTrackers: false, httpsUpgrade: false, blockThirdPartyCookies: false, stripTrackingParams: false, sendGpc: false, reduceFingerprint: false, autoUpdate: false }))
    for (const id of ['prot-blocker', 'prot-https', 'prot-cookies', 'prot-params', 'prot-gpc', 'prot-fingerprint', 'upd-auto']) expect(row(off, id)?.status, id).toBe('check')
    expect(checksToReview(off)).toBeGreaterThanOrEqual(7)
  })

  it('says the automatic check is on, and promises no frequency: a build with no feed address makes no request at all', () => {
    for (const language of ['fr', 'en'] as const) {
      setLanguage(language)
      const text = row(securityCheck(facts({ autoUpdate: true })), 'upd-auto')?.text ?? ''
      expect(text, language).not.toMatch(/chaque jour|every day|daily|quotidien/i)
    }
  })

  it('reads the switch of the system for the automatic check: on Windows and Linux its own, off by default and said without asking for a look; on macOS autoUpdate', () => {
    // Windows and Linux: the old autoUpdate (true in every profile of the 1.1.5) says nothing; the line follows windowsAutoUpdate.
    for (const platform of ['win32', 'linux']) {
      const ownDefault = row(securityCheck(facts({ autoUpdate: true, windowsAutoUpdate: false }, { platform })), 'upd-auto')
      expect(ownDefault?.status, platform).toBe('info')
      expect(ownDefault?.where, platform).toBe('autoUpdate')
      expect(row(securityCheck(facts({ autoUpdate: false, windowsAutoUpdate: true }, { platform })), 'upd-auto')?.status, platform).toBe('good')
    }
    // macOS and a snapshot without a system read autoUpdate, and keep « to review » when it is off.
    for (const platform of ['darwin', undefined]) {
      expect(row(securityCheck(facts({ autoUpdate: true, windowsAutoUpdate: false }, { platform })), 'upd-auto')?.status, String(platform)).toBe('good')
      expect(row(securityCheck(facts({ autoUpdate: false, windowsAutoUpdate: true }, { platform })), 'upd-auto')?.status, String(platform)).toBe('check')
    }
    // Off by default on Windows and Linux is not a line to review: the count is the one of a Mac where the check is on.
    for (const platform of ['win32', 'linux']) expect(checksToReview(securityCheck(facts({ autoUpdate: true, windowsAutoUpdate: false }, { platform })))).toBe(checksToReview(securityCheck(facts({ autoUpdate: true }, { platform: 'darwin' }))))
  })

  it('names the engine that runs, only when the interface knows it', () => {
    expect(row(securityCheck(facts()), 'upd-version')).toBeUndefined()
    expect(row(securityCheck(facts({}, { engine: { name: 'Electron', version: '45.2.1' } })), 'upd-version')?.text).toBe('Moteur du navigateur\u00a0: Electron 45.2.1.')
  })

  it('counts the extensions that are on once each, and flags a folder and a pending update', () => {
    expect(row(securityCheck(facts()), 'ext-none')?.status).toBe('good')
    const extensions: SecurityFacts['extensions'] = [
      { id: 'a', name: 'A', enabled: true, source: 'store' },
      // The same folder extension, loaded in two profiles: one extension.
      { id: 'b', name: 'B', enabled: true, source: 'unpacked' },
      { id: 'b', name: 'B', enabled: true, source: 'unpacked' },
      { id: 'c', name: 'C', enabled: false, source: 'unpacked' },
      { id: 'd', name: 'D', enabled: true, source: 'store', update: { version: '2.0' } }
    ]
    const rows = securityCheck(facts({}, { extensions }))
    expect(row(rows, 'ext-count')?.text).toBe('3 extensions sont actives.')
    expect(row(rows, 'ext-unpacked')?.text).toContain('1 extension vient d’un dossier')
    expect(row(rows, 'ext-update')?.text).toContain('1 extension attend votre accord')
    expect(row(rows, 'ext-none')).toBeUndefined()
  })

  it('counts the sites that keep an answer, and those allowed the camera, microphone, location or screen', () => {
    const sitePermissions = {
      'https://a.example': { media: 'allow', notifications: 'allow' },
      'https://b.example': { notifications: 'allow' },
      'https://c.example': { geolocation: 'deny' },
      '*': { notifications: 'allow' }
    } as const
    expect(sitesAllowedSensitive(sitePermissions)).toBe(1)
    const rows = securityCheck(facts({}, { sitePermissions }))
    expect(row(rows, 'perm-sites')?.text).toBe('3 sites ont une réponse mémorisée, autorisation ou blocage.')
    expect(row(rows, 'perm-sensitive')?.status).toBe('check')
    expect(row(securityCheck(facts()), 'perm-none')?.status).toBe('good')
    expect(row(securityCheck(facts()), 'perm-sensitive')).toBeUndefined()
    for (const permission of ['media', 'camera', 'microphone', 'geolocation', 'display-capture']) expect(SENSITIVE_PERMISSIONS.has(permission)).toBe(true)
    expect(SENSITIVE_PERMISSIONS.has('notifications')).toBe(false)
  })

  it('names each extension once with its state, the switched off ones included', () => {
    const extensions: SecurityFacts['extensions'] = [
      { id: 'a', name: 'Alpha', enabled: true, source: 'store' },
      { id: 'b', name: 'Bravo', enabled: false, source: 'store' },
      { id: 'c', name: 'Charlie', enabled: true, source: 'unpacked' },
      { id: 'c', name: 'Charlie', enabled: false, source: 'unpacked' }
    ]
    const lines = securityCheck(facts({}, { extensions })).filter((r) => r.id.startsWith('ext-item:'))
    expect(lines.map((r) => r.text)).toEqual(['Alpha\u00a0: activée.', 'Bravo\u00a0: désactivée.', 'Charlie\u00a0: activée dans certains profils seulement.'])
    expect(lines.every((r) => r.status === 'info' && r.area === 'extensions')).toBe(true)
  })

  it('names the sites that were really allowed, with what they were allowed: a refusal is never listed', () => {
    const sitePermissions = {
      'https://a.example': { media: 'allow', geolocation: 'deny', 'clipboard-read': 'allow', 'deprecated-sync-clipboard-read': 'allow' },
      'https://c.example': { geolocation: 'deny' },
      '*': { notifications: 'allow' }
    } as const
    const lines = securityCheck(facts({}, { sitePermissions })).filter((r) => r.id.startsWith('perm-allowed'))
    expect(lines.map((r) => r.text)).toEqual(['https://a.example peut, sans redemander\u00a0: Caméra et micro, Presse-papiers.', 'Tous les sites peuvent, sans redemander\u00a0: Notifications.'])
  })

  it('lists what a container allows while containers are on, and says nothing of them while they are off', () => {
    const containers: Settings['containers'] = [{ id: 'work', name: 'Travail', color: 'red', permissions: { 'https://b.example': { notifications: 'allow' }, 'https://c.example': { media: 'deny' } } }]
    const on = securityCheck(facts({ tabContainers: true, containers }))
    expect(on.filter((r) => r.id.startsWith('perm-allowed')).map((r) => r.text)).toEqual(['https://b.example, dans le conteneur Travail, peut, sans redemander\u00a0: Notifications.'])
    expect(row(on, 'perm-none')).toBeUndefined()
    const off = securityCheck(facts({ tabContainers: false, containers }))
    expect(off.some((r) => r.id.startsWith('perm-allowed'))).toBe(false)
    expect(row(off, 'perm-none')?.text).toBe('Aucun site n’a de réponse mémorisée.')
  })

  it('writes that no site is allowed when the remembered answers are all refusals', () => {
    const rows = securityCheck(facts({}, { sitePermissions: { 'https://c.example': { geolocation: 'deny' } } }))
    expect(row(rows, 'perm-sites')?.text).toBe('1 site a une réponse mémorisée, autorisation ou blocage.')
    expect(row(rows, 'perm-allowed-none')?.text).toBe('Aucun site n’a d’autorisation accordée.')
  })

  it('says the level of protection that the settings make, for the three levels and for a mix', () => {
    const level = (over: Partial<Settings>) => row(securityCheck(facts(over)), 'prot-level')?.text
    const at = (id: 'standard' | 'renforcee' | 'stricte') => presetChange(PRESETS.protection, defaultSettings(), id)?.patch ?? {}
    expect(level(at('standard'))).toBe('Niveau de protection\u00a0: Standard.')
    expect(level(at('renforcee'))).toBe('Niveau de protection\u00a0: Renforcée.')
    expect(level(at('stricte'))).toBe('Niveau de protection\u00a0: Stricte.')
    expect(level({ blockAds: false, blockTrackers: false })).toBe('Niveau de protection\u00a0: Personnalisé.')
  })

  it('says whether the permissions of an unvisited site are forgotten, with the delay', () => {
    expect(row(securityCheck(facts({ forgetUnusedPermissionsDays: 90 })), 'perm-forget')).toMatchObject({ status: 'good', text: 'Les autorisations d’un site non visité depuis 90 jours sont oubliées.' })
    expect(row(securityCheck(facts({ forgetUnusedPermissionsDays: 0 })), 'perm-forget')?.status).toBe('info')
  })

  it('speaks of the vault’s lock and fingerprint only while the password manager is on', () => {
    const off = securityCheck(facts({ passwordManager: false }))
    expect(row(off, 'vault-off')?.status).toBe('info')
    expect(row(off, 'vault-lock')).toBeUndefined()
    expect(row(off, 'vault-touch')).toBeUndefined()
    const on = securityCheck(facts({ passwordManager: true, lockEnabled: true, passwordTouchIdOnFill: true }))
    expect(row(on, 'vault-off')).toBeUndefined()
    expect(row(on, 'vault-lock')?.status).toBe('good')
    expect(row(on, 'vault-touch')?.status).toBe('good')
    const bare = securityCheck(facts({ passwordManager: true, lockEnabled: false, passwordTouchIdOnFill: false }))
    expect(row(bare, 'vault-lock')?.status).toBe('check')
    expect(row(bare, 'vault-touch')?.status).toBe('info')
  })

  it('says nothing of the fingerprint away from macOS, whatever the setting holds: there is none and nothing asks for it', () => {
    for (const platform of ['linux', 'win32'] as const) {
      for (const passwordTouchIdOnFill of [true, false]) {
        expect(row(securityCheck(facts({ passwordManager: true, passwordTouchIdOnFill }, { platform })), 'vault-touch'), platform).toBeUndefined()
      }
    }
    expect(row(securityCheck(facts({ passwordManager: true, passwordTouchIdOnFill: true }, { platform: 'darwin' })), 'vault-touch')?.status).toBe('good')
  })

  it('says in both languages how many lines are worth a look', () => {
    const quiet = securityCheck(facts({ blockAds: true, httpsUpgrade: true, blockThirdPartyCookies: true, stripTrackingParams: true, sendGpc: true, reduceFingerprint: true, autoUpdate: true, passwordManager: false }))
    expect(securityCheckSummary(quiet)).toBe('Rien à relire')
    const loud = securityCheck(facts({ httpsUpgrade: false, sendGpc: false }))
    expect(securityCheckSummary(loud)).toMatch(/points? à relire/)
    setLanguage('en')
    expect(securityCheckSummary(quiet)).toBe('Nothing to look at')
    expect(securityCheckSummary(securityCheck(facts({ httpsUpgrade: false, blockAds: true, blockTrackers: true, blockThirdPartyCookies: true, stripTrackingParams: true, sendGpc: true, reduceFingerprint: true, autoUpdate: true, passwordManager: false })))).toBe('1 point worth a look')
  })

  it('writes nothing: the facts it reads are not changed', () => {
    const input = facts({ passwordManager: true })
    const before = JSON.stringify(input)
    securityCheck(input)
    expect(JSON.stringify(input)).toBe(before)
  })
})

describe('where « Régler… » leads', () => {
  it('names the page and the setting of a line', () => {
    expect(checkTarget({ where: 'thirdPartyCookies' })).toEqual({ pane: 'protection', key: 'blockThirdPartyCookies' })
    expect(checkTarget({ where: 'sendGpc' })).toEqual({ pane: 'protection', key: 'sendGpc' })
    expect(checkTarget({ where: 'sitePermissions' })).toEqual({ pane: 'protection', sub: 'permissions' })
    expect(checkTarget({ where: 'protection' })).toEqual({ pane: 'protection' })
  })

  it('names the group, for a place that is no setting', () => {
    expect(checkTarget({ where: 'extensions' })).toEqual({ pane: 'tools', group: 'extensions' })
  })

  it('leads nowhere for a line that names no place', () => {
    expect(checkTarget({})).toBeNull()
  })
})

describe('a system without a keyring', () => {
  it('is worth a look, and nothing is said where there is one', () => {
    expect(row(securityCheck(facts({}, { cookiesWithoutKeyring: true })), 'vault-keyring')?.status).toBe('check')
    expect(row(securityCheck(facts()), 'vault-keyring')).toBeUndefined()
  })
})

describe('how the level of protection is marked', () => {
  it('is in order at the recommended level and above, and only information below', () => {
    const status = (over: Partial<Settings>) => securityCheck(facts(over)).find((each) => each.id === 'prot-level')?.status
    const at = (id: 'standard' | 'renforcee' | 'stricte') => presetChange(PRESETS.protection, defaultSettings(), id)?.patch ?? {}
    expect(status(at('renforcee'))).toBe('good')
    expect(status(at('stricte'))).toBe('good')
    expect(status(at('standard'))).toBe('info')
  })
})
