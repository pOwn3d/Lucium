// The demonstration mode of the captures: `--demo-state=<zone>:<state>` opens a screen that cannot be reached on a clean machine (the unlocked vault, an offered update,
// a finished import, the result of the security check) with made-up data. Pure: the flag, the guard of the profile and the data of each zone are decided here and
// tested here; main/shell/demo-answers.ts and main/index.ts only apply them. Everything is made up: the reserved domain `.example`, no secret, nothing fetched.
// The designer's export asked for it (docs/demo-state.md).

import { formatSize } from './translate-local'
import { t } from './i18n'
import { IMPORT_SOURCES, importSummary, noReport, parseImportToken, previewSummary, type ImportCategory, type ImportReport, type ImportSourceInfo } from './import-sources'
import type { OverlayRequest } from './ipc'
import type { Settings } from './model'
import type { SettledConflict } from './sync-conflicts'
import type { PasswordReply, PasswordRequest, PasswordRow, PasswordsView } from './passwords'

/** The switch, as the command line writes it. */
export const DEMO_SWITCH = '--demo-state'

/** The zones that can be shown, each with the states it knows. A state is a word of the command line: nothing else is accepted. */
export const DEMO_STATES = {
  vault: ['unlocked'],
  update: ['offered'],
  import: ['done'],
  security: ['to-review'],
  'sync-conflict': ['settled']
} as const

export type DemoZone = keyof typeof DEMO_STATES
export type DemoSelection = { [Z in DemoZone]: { zone: Z; state: (typeof DEMO_STATES)[Z][number] } }[DemoZone]

export type DemoLaunch = { kind: 'absent' } | { kind: 'ready'; selection: DemoSelection } | { kind: 'refused'; reason: string }

const asDemoZone = (word: string): DemoZone | undefined => (Object.hasOwn(DEMO_STATES, word) ? (word as DemoZone) : undefined)

/** The name of a switch as Chromium reads it (`--name`, `-name`; on Windows also `/name`, the case not counting). Undefined for anything else. */
function switchName(arg: string, windows: boolean): string | undefined {
  const prefix = arg.startsWith('--') ? 2 : arg.startsWith('-') || (windows && arg.startsWith('/')) ? 1 : 0
  if (prefix === 0) return undefined
  const name = arg.slice(prefix).split('=', 1)[0] ?? ''
  return windows ? name.toLowerCase() : name
}

/**
 * What the command line says about the demonstration: absent, a zone and a state, or a refusal with its reason. The switch is exactly `--demo-state=<zone>:<state>` with a
 * zone and a state of `DEMO_STATES`; written twice, without a value, with a single dash, or with an unknown word, it is refused (the launch ends, nothing opens in the
 * real profile). What follows a bare `--` is not a switch.
 */
export function demoFlagFromArgv(argv: readonly string[], windows: boolean = false): DemoLaunch {
  const end = argv.indexOf('--')
  const found = (end === -1 ? argv : argv.slice(0, end)).filter((arg) => switchName(arg, windows) === 'demo-state')
  if (found.length === 0) return { kind: 'absent' }
  if (found.length > 1) return { kind: 'refused', reason: `${DEMO_SWITCH} is written ${found.length} times: give it once` }
  const arg = found[0] ?? ''
  const equals = arg.indexOf('=')
  const form = `${DEMO_SWITCH}=<zone>:<state>`
  if (!(windows ? arg.toLowerCase() : arg).startsWith(`${DEMO_SWITCH}=`)) return { kind: 'refused', reason: `${DEMO_SWITCH} must be written ${form}` }
  const value = arg.slice(equals + 1)
  const words = value.split(':')
  if (words.length !== 2 || words.some((word) => word === '')) return { kind: 'refused', reason: `${DEMO_SWITCH} must be written ${form}` }
  const [zoneWord = '', state = ''] = words
  const zone = asDemoZone(zoneWord)
  if (zone === undefined) return { kind: 'refused', reason: `${DEMO_SWITCH}: unknown zone "${zoneWord.slice(0, 40)}" (known: ${Object.keys(DEMO_STATES).join(', ')})` }
  const states: readonly string[] = DEMO_STATES[zone]
  if (!states.includes(state)) return { kind: 'refused', reason: `${DEMO_SWITCH}: unknown state "${state.slice(0, 40)}" for the zone ${zone} (known: ${states.join(', ')})` }
  return { kind: 'ready', selection: { zone, state } as DemoSelection }
}

/** A path with `/` only, no trailing separator, and its case folded on Windows: the form in which two paths are compared. */
const flat = (path: string, windows: boolean): string => {
  const slashed = path.replace(/\\/g, '/').replace(/\/+$/, '')
  return windows ? slashed.toLowerCase() : slashed
}

/**
 * Why the folder of the data of this run is not a temporary one, or null when it is: it must be absolute, with no `..`, and lie strictly inside the temporary folder of
 * the system (`tempRoot`). The demonstration writes there (the state file, the settings it needs) and never in the profile of the person: without
 * `--user-data-dir=<a new temporary folder>` the data folder is the real one and the launch is refused. Both paths are given as the system reports them (real paths).
 */
export function demoProfileRefusal(userData: string, tempRoot: string, windows: boolean = false): string | null {
  const dir = flat(userData, windows)
  const root = flat(tempRoot, windows)
  const absolute = dir.startsWith('/') || /^[a-z]:\//i.test(dir)
  if (dir === '' || !absolute || dir.split('/').includes('..')) return 'the data folder of the demonstration must be an absolute path without ".."'
  if (root === '' || !dir.startsWith(`${root}/`)) return `${DEMO_SWITCH} runs only in a temporary data folder (--user-data-dir=<a new folder inside the temporary folder of the system>), never in the profile of the application`
  return null
}

export interface DemoLaunchFacts {
  argv: readonly string[]
  /** The engine test has a mode of its own. */
  smoke: boolean
  /** The folder of the data of this run (`app.getPath('userData')`), as a real path. */
  userData: string
  /** The temporary folder of the system, as a real path. */
  tempRoot: string
  windows?: boolean
  /** A version that is given to people: the built application, unless it was built for the captures (LUCIUM_DEMO_BUILD=1, electron.vite.config.ts). */
  published: boolean
}

/** The whole decision of the launch: no flag leaves the run as it is; a flag asks for a made-up screen, in a temporary profile and outside the engine test, or is refused. */
export function demoLaunchOf(facts: DemoLaunchFacts): DemoLaunch {
  const flag = demoFlagFromArgv(facts.argv, facts.windows)
  // A published version has no demonstration: the switch is not read, it ends the launch like any badly written one.
  if (facts.published && flag.kind !== 'absent') return { kind: 'refused', reason: `${DEMO_SWITCH} is not available in a published version of the application` }
  if (flag.kind !== 'ready') return flag
  if (facts.smoke) return { kind: 'refused', reason: `${DEMO_SWITCH} cannot be combined with --smoke` }
  const refusal = demoProfileRefusal(facts.userData, facts.tempRoot, facts.windows)
  return refusal === null ? flag : { kind: 'refused', reason: refusal }
}

/**
 * Chromium's rule that makes every name fail to resolve, but the machine itself (the pages of the interface of a run from the sources come from there): no request leaves
 * the machine, whatever a module of the application would ask. The demonstration also starts none of the services that call out (the check for updates, the module of the DRM).
 */
export const DEMO_HOST_RULES = 'MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE [::1]'

/** The settings a zone needs in the temporary profile (the vault must be on to open its panel; the security check reads these to say what is worth a second look). */
export function demoSettingsPatch(selection: DemoSelection): Partial<Settings> {
  switch (selection.zone) {
    case 'vault':
      return { passwordManager: true }
    case 'security':
      // A mix of lines in order and lines to read again: the page is not all green, and not all amber.
      return { passwordManager: true, lockEnabled: false, httpsUpgrade: false, blockThirdPartyCookies: false, sendGpc: false, forgetUnusedPermissionsDays: 0 }
    default:
      return {}
  }
}

/** The panel a zone opens at the start; none for the update, which is offered by the sheet of the main process (`demoUpdateOffer`). */
export function demoOverlayRequest(selection: DemoSelection): OverlayRequest | null {
  switch (selection.zone) {
    case 'vault':
      return { panel: 'passwords' }
    case 'import':
      return { panel: 'import' }
    case 'security':
      return { panel: 'settings', pane: 'protection' }
    case 'sync-conflict':
      return { panel: 'syncconflict', entries: demoSyncConflicts(), now: DEMO_EPOCH }
    default:
      return null
  }
}

// ---------- vault ----------

/** The made-up clock of the data: the first of December 2026, so that the dates of the captures do not move from one run to the next. */
const DEMO_EPOCH = Date.UTC(2026, 11, 1, 9, 0, 0)
const DAY = 86_400_000

/** A 32-character identifier of an entry (the shape the panel's requests check), made from its rank. */
const entryId = (rank: number): string => rank.toString(16).padStart(32, '0')

const row = (rank: number, host: string, username: string, flags: Partial<Pick<PasswordRow, 'totp' | 'weak' | 'reused'>> = {}): PasswordRow => ({
  id: entryId(rank),
  origin: `https://${host}`,
  host,
  username,
  totp: flags.totp === true,
  weak: flags.weak === true,
  reused: flags.reused === true,
  updatedAt: DEMO_EPOCH - rank * 9 * DAY
})

/** The logins of the demonstration, all under `.example`: no real site, no real name, and no password (the view never carries one). */
export function demoPasswordRows(): PasswordRow[] {
  return [
    row(1, 'courriel.example', 'alex@courriel.example', { totp: true }),
    row(2, 'banque.example', 'alex.demo', { totp: true }),
    row(3, 'boutique.example', 'alex@courriel.example', { weak: true }),
    row(4, 'forum.example', 'alex-demo', { reused: true }),
    row(5, 'nuage.example', 'alex@courriel.example', { reused: true }),
    row(6, 'voyage.example', 'alex@courriel.example'),
    row(7, 'musee.example', 'alex.demo'),
    row(8, 'recettes.example', 'alex-demo')
  ]
}

/** The unlocked vault, as the panel reads it from `status`: no Touch ID is asked, none is needed. */
export function demoPasswordsView(): PasswordsView {
  return { enabled: true, vault: 'unlocked', entries: demoPasswordRows(), page: null, capture: null, retryInMs: 0, touchId: { available: true, enabled: true, installed: true } }
}

/** The reply of the demonstration to a request of the vault panel: `status` shows the made-up vault; nothing else is done (the vault has no file, no keychain, no clipboard). */
export function demoPasswordReply(request: PasswordRequest): PasswordReply {
  return request.kind === 'status' ? { ok: true, view: demoPasswordsView() } : { ok: false, message: t('demo.read-only'), view: demoPasswordsView() }
}

// ---------- sync conflict ----------

/** Two conflicts the merge would have settled, the two shapes of the sheet: a tab renamed on both sides (« Comparer ») and a deletion that lost (« Le supprimer partout »). */
export function demoSyncConflicts(): SettledConflict[] {
  const at = DEMO_EPOCH - 15 * 60_000
  const common = { settledAt: DEMO_EPOCH, peer: 'ios' as const, keptAt: at, lostAt: at - 9 * 60_000 }
  return [
    {
      ...common,
      id: JSON.stringify(['tab', entryId(1), 'customTitle']),
      kind: 'tab',
      entityId: entryId(1),
      field: 'customTitle',
      reason: 'newer',
      winner: 'local',
      label: 'musee.example',
      kept: { t: 'text', text: 'Expositions 2027' },
      lost: { t: 'text', text: 'Billets du musée' },
      restore: { type: 'set', kind: 'tab', id: entryId(1), field: 'customTitle', value: 'Billets du musée' }
    },
    {
      ...common,
      id: JSON.stringify(['folder', entryId(2), null]),
      kind: 'folder',
      entityId: entryId(2),
      field: null,
      reason: 'modification-over-deletion',
      winner: 'local',
      label: 'recettes.example',
      kept: { t: 'absent' },
      lost: { t: 'absent' },
      restore: { type: 'delete', kind: 'folder', id: entryId(2) }
    }
  ]
}

// ---------- update ----------

/** The version the demonstration offers: the next patch of the one that runs, or 1.0.1 when it cannot be read. */
export function demoNextVersion(current: string): string {
  const parts = /^(\d+)\.(\d+)\.(\d+)/.exec(current)
  return parts ? `${parts[1]}.${parts[2]}.${Number(parts[3]) + 1}` : '1.0.1'
}

export interface DemoUpdateOffer {
  version: string
  current: string
  size: string
  points: string[]
}

/** The sheet « Lucium {version} est disponible » with made-up news: what `Browser.offerUpdateSheet` is given. Nothing is downloaded: the three answers close it, or leave it. */
export function demoUpdateOffer(current: string): DemoUpdateOffer {
  return { version: demoNextVersion(current), current, size: formatSize(118_000_000), points: [t('demo.update-point-1'), t('demo.update-point-2'), t('demo.update-point-3')] }
}

// ---------- import ----------

const DEMO_IMPORT_IDS = ['chrome', 'firefox', 'safari'] as const
const DEMO_PREVIEW_TOKEN = 'de0de0de-0000-4000-8000-000000000001'
const DEMO_UNDO_TOKEN = 'de0de0de-0000-4000-8000-000000000002'

/** Three browsers found on this made-up Mac, under the generic names the sheet gives a browser it cannot name. */
export function demoImportSources(): ImportSourceInfo[] {
  return DEMO_IMPORT_IDS.flatMap((id) => {
    const def = IMPORT_SOURCES.find((source) => source.id === id)
    if (!def) return []
    return [{ id: def.id, name: def.name, blurb: def.blurb(def.name), categories: [...def.categories], profiles: [{ id: 'Default', name: t('demo.import-profile') }], found: true }]
  })
}

const DEMO_COUNTS = { bookmarks: 128, folders: 9, history: 2140, skipped: 3 }

const nameOfSource = (id: string): string => IMPORT_SOURCES.find((source) => source.id === id)?.name ?? ''

/** The preview of the made-up import: what it would bring, with the key that « Confirmer » sends back. Nothing is read, nothing is written. */
export function demoImportPreview(request: { source: string; categories: readonly ImportCategory[] }): ImportReport {
  if (!(DEMO_IMPORT_IDS as readonly string[]).includes(request.source)) return noReport(t('demo.read-only'))
  const counts = { ...DEMO_COUNTS, history: request.categories.includes('history') ? DEMO_COUNTS.history : 0 }
  return { ok: true, message: previewSummary(nameOfSource(request.source), counts, request.categories), ...counts, token: DEMO_PREVIEW_TOKEN }
}

/** The report of the finished import (« import terminé »), with the key that takes it back. */
export function demoImportCommit(token: unknown): ImportReport {
  if (parseImportToken(token) !== DEMO_PREVIEW_TOKEN) return noReport(t('demo.read-only'))
  const categories: ImportCategory[] = ['bookmarks', 'history']
  return { ok: true, message: importSummary(nameOfSource('chrome'), DEMO_COUNTS, categories), ...DEMO_COUNTS, undoToken: DEMO_UNDO_TOKEN }
}

/** The undo is not made: the demonstration holds nothing to take back. */
export function demoImportUndo(): ImportReport {
  return noReport(t('demo.read-only'))
}
