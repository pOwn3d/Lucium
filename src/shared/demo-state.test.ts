import { afterEach, describe, expect, it } from 'vitest'
import { DEMO_HOST_RULES, DEMO_STATES, demoFlagFromArgv, demoImportCommit, demoImportPreview, demoImportSources, demoImportUndo, demoLaunchOf, demoNextVersion, demoOverlayRequest, demoPasswordReply, demoPasswordRows, demoPasswordsView, demoProfileRefusal, demoSettingsPatch, demoSyncConflicts, demoUpdateOffer, type DemoSelection, type DemoZone } from './demo-state'
import { setKeyPlatform, setLanguage } from './i18n'
import { parseImportToken } from './import-sources'
import { defaultSettings } from './model'
import { parsePasswordRequest } from './passwords'
import { lastSession, readSettledConflict, viewOf } from './sync-conflicts'
import { checksToReview, securityCheck, type SecurityFacts } from './security-check'

const EXE = '/Applications/Lucium.app/Contents/MacOS/Lucium'
const TMP = '/private/var/folders/ab/cd/T'
const flag = (...args: string[]) => demoFlagFromArgv([EXE, ...args])

afterEach(() => {
  setLanguage('fr')
  setKeyPlatform(undefined)
})

describe('--demo-state: the flag is read and refused when it is badly written', () => {
  it('is absent from a command line that does not carry it', () => {
    expect(flag()).toEqual({ kind: 'absent' })
    expect(flag('--new-window', '--user-data-dir=/tmp/x')).toEqual({ kind: 'absent' })
    // What follows a bare `--` is not a switch.
    expect(flag('--', '--demo-state=vault:unlocked')).toEqual({ kind: 'absent' })
  })

  it('accepts every zone and state of the table, and only those', () => {
    const zones = Object.keys(DEMO_STATES) as DemoZone[]
    expect(zones.sort()).toEqual(['import', 'security', 'sync-conflict', 'update', 'vault'])
    for (const zone of zones) {
      for (const state of DEMO_STATES[zone]) expect(flag(`--demo-state=${zone}:${state}`)).toEqual({ kind: 'ready', selection: { zone, state } })
    }
  })

  it.each([
    ['without a value', '--demo-state'],
    ['with an empty value', '--demo-state='],
    ['without a state', '--demo-state=vault'],
    ['with an empty state', '--demo-state=vault:'],
    ['with an empty zone', '--demo-state=:unlocked'],
    ['with three words', '--demo-state=vault:unlocked:more'],
    ['with an unknown zone', '--demo-state=cookies:unlocked'],
    ['with an unknown state', '--demo-state=vault:locked'],
    ['with a state of another zone', '--demo-state=vault:offered'],
    ['with a name of the prototype chain', '--demo-state=constructor:unlocked'],
    ['with a single dash', '-demo-state=vault:unlocked'],
    ['with another case', '--demo-state=Vault:unlocked']
  ])('refuses the switch %s', (_what, arg) => {
    const result = flag(arg)
    expect(result.kind).toBe('refused')
    expect(result.kind === 'refused' && result.reason).toContain('--demo-state')
  })

  it('refuses the switch written twice, even with the same value', () => {
    expect(flag('--demo-state=vault:unlocked', '--demo-state=vault:unlocked').kind).toBe('refused')
  })

  it('does not count the case of the name on Windows, and reads /name there', () => {
    expect(demoFlagFromArgv(['Lucium.exe', '--DEMO-STATE=vault:unlocked'], true)).toEqual({ kind: 'ready', selection: { zone: 'vault', state: 'unlocked' } })
    expect(demoFlagFromArgv(['Lucium.exe', '/demo-state=vault:unlocked'], true).kind).toBe('refused')
    expect(flag('--DEMO-STATE=vault:unlocked')).toEqual({ kind: 'absent' })
  })
})

describe('--demo-state: only in a temporary data folder', () => {
  it('refuses the real profile of the application, however it is spelt', () => {
    for (const real of ['/Users/example/Library/Application Support/Lucium', '/Users/example/Library/Application Support/Lucium/', '/home/example/.config/Lucium', 'C:\\Users\\example\\AppData\\Roaming\\Lucium']) {
      expect(demoProfileRefusal(real, TMP), real).not.toBeNull()
    }
  })

  it('accepts a new folder inside the temporary folder of the system', () => {
    expect(demoProfileRefusal(`${TMP}/lucium-demo.x1Y2z3`, TMP)).toBeNull()
    expect(demoProfileRefusal(`${TMP}/a/b/profile/`, TMP)).toBeNull()
    expect(demoProfileRefusal('C:\\Users\\example\\AppData\\Local\\Temp\\demo', 'c:\\users\\example\\appdata\\local\\temp', true)).toBeNull()
  })

  it('refuses the temporary folder itself, a lookalike, a relative path and a way out with ".."', () => {
    expect(demoProfileRefusal(TMP, TMP)).not.toBeNull()
    expect(demoProfileRefusal(`${TMP}2/demo`, TMP)).not.toBeNull()
    expect(demoProfileRefusal('T/demo', 'T')).not.toBeNull()
    expect(demoProfileRefusal(`${TMP}/../../../Users/example/Library/Application Support/Lucium`, TMP)).not.toBeNull()
    expect(demoProfileRefusal('', TMP)).not.toBeNull()
    expect(demoProfileRefusal(`${TMP}/demo`, '')).not.toBeNull()
  })

  const facts = (over: Partial<Parameters<typeof demoLaunchOf>[0]> = {}) => ({ argv: [EXE, '--demo-state=vault:unlocked', `--user-data-dir=${TMP}/demo`], smoke: false, userData: `${TMP}/demo`, tempRoot: TMP, published: false, ...over })

  it('is ready for a flag, a temporary profile and no engine test', () => {
    expect(demoLaunchOf(facts())).toEqual({ kind: 'ready', selection: { zone: 'vault', state: 'unlocked' } })
  })

  it('leaves a launch without the flag alone, in whatever profile it runs', () => {
    expect(demoLaunchOf(facts({ argv: [EXE], userData: '/Users/example/Library/Application Support/Lucium' }))).toEqual({ kind: 'absent' })
  })

  it('refuses the flag in the real profile (no --user-data-dir: the data folder is the real one)', () => {
    const result = demoLaunchOf(facts({ argv: [EXE, '--demo-state=vault:unlocked'], userData: '/Users/example/Library/Application Support/Lucium' }))
    expect(result.kind).toBe('refused')
    expect(result.kind === 'refused' && result.reason).toContain('temporary')
  })

  it('refuses the flag with the engine test, and a badly written flag whatever the folder', () => {
    expect(demoLaunchOf(facts({ smoke: true })).kind).toBe('refused')
    expect(demoLaunchOf(facts({ argv: [EXE, '--demo-state=vault'] })).kind).toBe('refused')
  })

  it('is inactive in a published version: every demonstration switch ends the launch, even in a temporary profile', () => {
    for (const zone of Object.keys(DEMO_STATES) as DemoZone[]) {
      const result = demoLaunchOf(facts({ argv: [EXE, `--demo-state=${zone}:${DEMO_STATES[zone][0]}`], published: true }))
      expect(result.kind, zone).toBe('refused')
      expect(result.kind === 'refused' && result.reason).toContain('published')
    }
    expect(demoLaunchOf(facts({ argv: [EXE], published: true }))).toEqual({ kind: 'absent' })
  })
})

describe('--demo-state: no network', () => {
  it('makes every name fail to resolve but the machine itself', () => {
    expect(DEMO_HOST_RULES.startsWith('MAP * ~NOTFOUND')).toBe(true)
    for (const host of ['localhost', '127.0.0.1', '[::1]']) expect(DEMO_HOST_RULES).toContain(`EXCLUDE ${host}`)
  })
})

describe('--demo-state: the made-up data', () => {
  const everything = (): string =>
    JSON.stringify([demoPasswordsView(), demoUpdateOffer('1.1.23'), demoImportSources(), demoImportPreview({ source: 'chrome', categories: ['bookmarks', 'history'] }), demoImportCommit('de0de0de-0000-4000-8000-000000000001'), demoSyncConflicts()])

  it('holds only addresses under the reserved domain .example, and no password', () => {
    const text = everything()
    const hosts = [...text.matchAll(/https?:\/\/([^/"\\\s]+)/g)].map((match) => match[1])
    expect(hosts.length).toBeGreaterThan(0)
    for (const host of hosts) expect(host, host).toMatch(/\.example$/)
    expect(text.toLowerCase()).not.toMatch(/"password"|passwd|secret|token":"(?!de0de0de)/)
    for (const row of demoPasswordRows()) {
      expect(row.host).toMatch(/\.example$/)
      expect(row.username).toMatch(/^alex[@.-]/)
      expect(Object.keys(row).sort()).toEqual(['host', 'id', 'origin', 'reused', 'totp', 'updatedAt', 'username', 'weak'])
    }
  })

  it('shows an unlocked vault with entries, weak and reused ones among them', () => {
    const view = demoPasswordsView()
    expect(view).toMatchObject({ enabled: true, vault: 'unlocked', retryInMs: 0 })
    expect(view.entries.length).toBeGreaterThanOrEqual(6)
    expect(view.entries.some((entry) => entry.weak)).toBe(true)
    expect(view.entries.some((entry) => entry.reused)).toBe(true)
    expect(view.entries.some((entry) => entry.totp)).toBe(true)
    expect(new Set(view.entries.map((entry) => entry.id)).size).toBe(view.entries.length)
    for (const entry of view.entries) expect(entry.id).toMatch(/^[0-9a-f]{32}$/)
  })

  it('answers `status` with the vault and refuses everything else in words', () => {
    expect(demoPasswordReply({ kind: 'status' })).toMatchObject({ ok: true, view: { vault: 'unlocked' } })
    for (const raw of [{ kind: 'lock' }, { kind: 'unlock', phrase: 'x' }, { kind: 'destroy', phrase: 'x' }, { kind: 'export', phrase: 'x' }]) {
      const request = parsePasswordRequest(raw)
      expect(request).not.toBeNull()
      const reply = demoPasswordReply(request!)
      expect(reply.ok).toBe(false)
      expect(reply.message).toContain('Mode démonstration')
      expect(reply.view.vault).toBe('unlocked')
    }
  })

  it('offers the next version, with three points and a size, in the language of the interface', () => {
    expect(demoNextVersion('1.1.23')).toBe('1.1.24')
    expect(demoNextVersion('weird')).toBe('1.0.1')
    expect(demoUpdateOffer('1.1.23')).toMatchObject({ version: '1.1.24', current: '1.1.23', size: expect.stringMatching(/Mo/) })
    expect(demoUpdateOffer('1.1.23').points).toHaveLength(3)
    setLanguage('en')
    expect(demoUpdateOffer('1.1.23').size).toMatch(/MB/)
  })

  it('lists browsers found, previews an import, finishes it with a key to undo, and refuses a stranger', () => {
    const sources = demoImportSources()
    expect(sources.map((source) => source.id)).toEqual(['chrome', 'firefox', 'safari'])
    expect(sources.every((source) => source.found && source.profiles.length === 1)).toBe(true)
    const preview = demoImportPreview({ source: 'chrome', categories: ['bookmarks', 'history'] })
    expect(preview).toMatchObject({ ok: true, bookmarks: 128, history: 2140 })
    expect(parseImportToken(preview.token)).toBe(preview.token)
    expect(demoImportPreview({ source: 'chrome', categories: ['bookmarks'] }).history).toBe(0)
    const done = demoImportCommit(preview.token)
    expect(done).toMatchObject({ ok: true, bookmarks: 128 })
    expect(done.token).toBeUndefined()
    expect(parseImportToken(done.undoToken)).toBe(done.undoToken)
    for (const stranger of [demoImportPreview({ source: 'arc', categories: ['sidebar'] }), demoImportCommit('00000000-0000-4000-8000-000000000000'), demoImportCommit(42), demoImportUndo()]) expect(stranger.ok).toBe(false)
  })

  it('turns the security check amber with the settings it asks for, and only for that zone', () => {
    const facts = (patch: object): SecurityFacts => ({ settings: { ...defaultSettings(), ...patch }, sitePermissions: {}, extensions: [], platform: 'darwin' })
    const select = (zone: DemoZone): DemoSelection => ({ zone, state: DEMO_STATES[zone][0] }) as DemoSelection
    const review = checksToReview(securityCheck(facts(demoSettingsPatch(select('security')))))
    expect(review).toBeGreaterThanOrEqual(3)
    expect(review).toBeGreaterThan(checksToReview(securityCheck(facts({}))))
    expect(Object.keys(demoSettingsPatch(select('security'))).every((key) => key in defaultSettings())).toBe(true)
    expect(demoSettingsPatch(select('vault'))).toEqual({ passwordManager: true })
    expect(demoSettingsPatch(select('update'))).toEqual({})
    expect(demoSettingsPatch(select('import'))).toEqual({})
  })

  it('tells two settled conflicts that the journal of the synchronisation would accept, one to compare and one deletion', () => {
    const entries = demoSyncConflicts()
    for (const entry of entries) expect(readSettledConflict(entry)).toEqual(entry)
    expect(lastSession(entries)).toHaveLength(2)
    expect(entries.map((entry) => viewOf(entry).compare).sort()).toEqual([false, true])
    expect(demoOverlayRequest({ zone: 'sync-conflict', state: 'settled' })).toMatchObject({ panel: 'syncconflict', entries })
  })

  it('opens a panel for the other zones and leaves the update to its own sheet', () => {
    expect(demoOverlayRequest({ zone: 'vault', state: 'unlocked' })).toEqual({ panel: 'passwords' })
    expect(demoOverlayRequest({ zone: 'import', state: 'done' })).toEqual({ panel: 'import' })
    expect(demoOverlayRequest({ zone: 'security', state: 'to-review' })).toEqual({ panel: 'settings', pane: 'protection' })
    expect(demoOverlayRequest({ zone: 'update', state: 'offered' })).toBeNull()
  })
})
