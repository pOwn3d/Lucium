// « Vérification de sécurité » (Réglages › Vie privée et sécurité): one page that reads, and changes nothing, what protects the browsing: the
// extensions, the answers remembered for the sites, the protections, the updates and the vault. Every line comes from what the settings, the list of
// extensions and the answers to the sites already say: nothing is measured, asked of the network or sent to draw it, and no button here writes a setting.
// The one button that reaches the network is the look for a newer version, on a click.
//
// Pure: the page (src/renderer/SecurityCheck.tsx) draws what this gives. The words are keys of the catalogues, read when the page is drawn.

import { engineReleaseDate as engineDate } from './engine-date'
import { systemOffers } from './settings-platform'
import { autoUpdateKey, autoUpdateOn } from './platform'
import { adsBlockingOn } from './blocker'
import { tp, t, type MessageKey } from './i18n'
import type { EngineInfo, ExtensionInfo, SettingsPage } from './ipc'
import { categoryOfKey, type SettingKey } from './settings-catalog'
import { SETTINGS_PLACES, type SettingsPlace } from './settings-path'
import type { PermissionDecision, Settings } from './model'
import { ALL_SITES, permissionName, sitesWithAnswers } from './permissions'
import { PRESETS, presetOf } from './settings-presets'

/** How a line stands: `good` is in order, `check` is worth a look, `info` only says what is. */
export type CheckStatus = 'good' | 'check' | 'info'

export type CheckArea = 'extensions' | 'permissions' | 'protection' | 'updates' | 'vault'

/** The areas, in the order the page shows them. */
export const CHECK_AREAS: readonly CheckArea[] = ['extensions', 'permissions', 'protection', 'updates', 'vault']

export interface CheckRow {
  id: string
  area: CheckArea
  status: CheckStatus
  /** One sentence, in the language of the moment. */
  text: string
  /** Where the line is set, when a setting changes it (the id of a place of `SETTINGS_PLACES`, shared/settings-path.ts). */
  where?: 'httpsUpgrade' | 'sendGpc' | 'stripTrackingParams' | 'reduceFingerprint' | 'blockers' | 'thirdPartyCookies' | 'forgetUnusedPermissions' | 'lock' | 'passwords' | 'extensions' | 'autoUpdate' | 'sitePermissions' | 'protection'
  /** Something the line offers to do itself, where no setting answers it: a click of the person, never on its own. */
  action?: 'checkUpdates'
}

/** What the lines are read from: the settings, the answers to the sites, the extensions as the interface lists them, and the engine. */
export interface SecurityFacts {
  settings: Settings
  sitePermissions: Readonly<Record<string, Readonly<Record<string, PermissionDecision>>>>
  extensions: ReadonlyArray<Pick<ExtensionInfo, 'id' | 'name' | 'enabled' | 'source' | 'update'>>
  engine?: Pick<EngineInfo, 'name' | 'version'>
  /** The system the application runs on (`snapshot.platform`): it says which switch of the automatic check is the person's (shared/platform.ts, `autoUpdateOn`). Absent, the macOS one. */
  platform?: string
  /** A package of the Microsoft Store (`snapshot.updatesByStore`): the Store updates it, whatever the switch says. */
  updatesByStore?: boolean
  /** A Linux copy that reads no update address (`snapshot.updatesByHand`): a look for updates would find nothing. */
  updatesByHand?: boolean
  /** Linux without a keyring (`snapshot.cookiesWithoutKeyring`): the engine seals with a key written in its own code. */
  cookiesWithoutKeyring?: boolean
}

/** The permissions that give a site a view of the person or of the screen: a remembered « allow » for one of them is worth a second look. */
export const SENSITIVE_PERMISSIONS: ReadonlySet<string> = new Set(['media', 'camera', 'microphone', 'geolocation', 'display-capture'])

const distinctIds = (extensions: SecurityFacts['extensions']): string[] => [...new Set(extensions.map((extension) => extension.id))]

/** The sites that were allowed a sensitive permission and keep that answer. */
export function sitesAllowedSensitive(sitePermissions: SecurityFacts['sitePermissions']): number {
  return sitesWithAnswers(sitePermissions as Record<string, Record<string, PermissionDecision>>).filter(([, answers]) => Object.entries(answers).some(([permission, decision]) => decision === 'allow' && SENSITIVE_PERMISSIONS.has(permission))).length
}

/** One line per extension, whatever the number of profiles that hold a copy of it. */
function extensionLines(extensions: SecurityFacts['extensions']): CheckRow[] {
  return distinctIds(extensions).map((id) => {
    const copies = extensions.filter((extension) => extension.id === id)
    const on = copies.filter((extension) => extension.enabled).length
    const key: MessageKey = on === 0 ? 'security-check.ext-line-off' : on === copies.length ? 'security-check.ext-line-on' : 'security-check.ext-line-some'
    return { id: `ext-item:${id}`, area: 'extensions', status: 'info', text: t(key, { name: copies[0]!.name }) }
  })
}

/** The names of what an answer record allows, each once: two permissions of the engine can carry the same name. */
const allowedNames = (answers: Readonly<Record<string, PermissionDecision>>): string =>
  [...new Set(Object.entries(answers).filter(([, decision]) => decision === 'allow').map(([permission]) => permissionName(permission)))].join(', ')

/** One line per site that was allowed something: in the profile, for every site at once, and in each container while containers are on. A refusal gives no line. */
function allowedLines(facts: SecurityFacts): CheckRow[] {
  const lines: CheckRow[] = []
  const add = (id: string, key: MessageKey, answers: Readonly<Record<string, PermissionDecision>>, params: Record<string, string> = {}): void => {
    const permissions = allowedNames(answers)
    if (permissions !== '') lines.push({ id, area: 'permissions', status: 'info', text: t(key, { ...params, permissions }) })
  }
  for (const [site, answers] of Object.entries(facts.sitePermissions)) {
    if (site !== ALL_SITES) add(`perm-allowed:${site}`, 'security-check.perm-allowed', answers, { site })
  }
  add('perm-allowed-all', 'security-check.perm-allowed-all', facts.sitePermissions[ALL_SITES] ?? {})
  for (const container of facts.settings.tabContainers ? facts.settings.containers : []) {
    for (const [site, answers] of Object.entries(container.permissions ?? {})) add(`perm-allowed:${container.id}:${site}`, 'security-check.perm-allowed-container', answers, { site, name: container.name })
  }
  return lines
}

/** The level of protection, named as its row of the settings names it; « Personnalisé » when the settings are none of the three. */
function protectionLevelLine(settings: Settings): CheckRow {
  const chosen = presetOf(PRESETS.protection, settings)
  const label = PRESETS.protection.options.find((option) => option.id === chosen)?.label ?? 'settings.personnalise'
  return { id: 'prot-level', area: 'protection', status: chosen === 'renforcee' || chosen === 'stricte' ? 'good' : 'info', text: t('security-check.prot-level', { level: t(label) }), where: 'protection' }
}

/** A line that is in order when a setting is on, and worth a look when it is off. */
const switched = (area: CheckArea, on: boolean, id: string, onKey: MessageKey, offKey: MessageKey, where: CheckRow['where']): CheckRow => ({
  id,
  area,
  status: on ? 'good' : 'check',
  text: t(on ? onKey : offKey),
  where
})

/** Every line of the page, area by area. */
export function securityCheck(facts: SecurityFacts): CheckRow[] {
  const { settings } = facts
  const rows: CheckRow[] = []

  // Extensions: the ones that are on, those loaded from a folder (no store looked at them), and the updates that wait for an answer.
  const active = facts.extensions.filter((extension) => extension.enabled)
  const unpacked = distinctIds(active.filter((extension) => extension.source === 'unpacked'))
  const waiting = distinctIds(facts.extensions.filter((extension) => extension.update !== undefined))
  const activeIds = distinctIds(active)
  rows.push(
    activeIds.length === 0
      ? { id: 'ext-none', area: 'extensions', status: 'good', text: t('security-check.ext-none'), where: 'extensions' }
      : { id: 'ext-count', area: 'extensions', status: 'info', text: tp('security-check.ext-count', activeIds.length), where: 'extensions' }
  )
  if (unpacked.length > 0) rows.push({ id: 'ext-unpacked', area: 'extensions', status: 'check', text: tp('security-check.ext-unpacked', unpacked.length), where: 'extensions' })
  if (waiting.length > 0) rows.push({ id: 'ext-update', area: 'extensions', status: 'check', text: tp('security-check.ext-update', waiting.length), where: 'extensions' })

  rows.push(...extensionLines(facts.extensions))

  // Permissions: how many sites keep an answer, how many may use the camera, the microphone, the position or the screen unasked, and the delay that forgets them.
  const remembered = sitesWithAnswers(facts.sitePermissions as Record<string, Record<string, PermissionDecision>>).length
  const allowed = allowedLines(facts)
  if (remembered > 0) rows.push({ id: 'perm-sites', area: 'permissions', status: 'info', text: tp('security-check.perm-sites', remembered) })
  else if (allowed.length === 0) rows.push({ id: 'perm-none', area: 'permissions', status: 'good', text: t('security-check.perm-none') })
  if (allowed.length > 0) rows.push(...allowed)
  else if (remembered > 0) rows.push({ id: 'perm-allowed-none', area: 'permissions', status: 'good', text: t('security-check.perm-allowed-none') })
  const sensitive = sitesAllowedSensitive(facts.sitePermissions)
  if (sensitive > 0) rows.push({ id: 'perm-sensitive', area: 'permissions', status: 'check', text: tp('security-check.perm-sensitive', sensitive), where: 'sitePermissions' })
  rows.push(
    settings.forgetUnusedPermissionsDays > 0
      ? { id: 'perm-forget', area: 'permissions', status: 'good', text: t('security-check.perm-forget-on', { days: String(settings.forgetUnusedPermissionsDays) }), where: 'forgetUnusedPermissions' }
      : { id: 'perm-forget', area: 'permissions', status: 'info', text: t('security-check.perm-forget-off'), where: 'forgetUnusedPermissions' }
  )

  // Protection: the level, then the blocker and the privacy options, each said on or off.
  rows.push(protectionLevelLine(settings))
  rows.push(switched('protection', adsBlockingOn(settings), 'prot-blocker', 'security-check.prot-blocker-on', 'security-check.prot-blocker-off', 'blockers'))
  rows.push(switched('protection', settings.httpsUpgrade, 'prot-https', 'security-check.prot-https-on', 'security-check.prot-https-off', 'httpsUpgrade'))
  rows.push(switched('protection', settings.blockThirdPartyCookies, 'prot-cookies', 'security-check.prot-cookies-on', 'security-check.prot-cookies-off', 'thirdPartyCookies'))
  rows.push(switched('protection', settings.stripTrackingParams, 'prot-params', 'security-check.prot-params-on', 'security-check.prot-params-off', 'stripTrackingParams'))
  rows.push(switched('protection', settings.sendGpc, 'prot-gpc', 'security-check.prot-gpc-on', 'security-check.prot-gpc-off', 'sendGpc'))
  rows.push(switched('protection', settings.reduceFingerprint, 'prot-fingerprint', 'security-check.prot-fingerprint-on', 'security-check.prot-fingerprint-off', 'reduceFingerprint'))

  // Updates: whether the automatic check is switched on (it makes no request in a build that has no feed address, so the line promises no frequency), and the version that runs.
  // On Windows the line reads that system's own switch, which is off by default: off is a choice there, said without asking for a look.
  const updateOn = autoUpdateOn(settings, facts.platform)
  // `where` is the place of « Mises à jour »: the Windows switch is on the same page as the other one.
  const updateRow = switched('updates', updateOn, 'upd-auto', 'security-check.upd-auto-on', 'security-check.upd-auto-off', 'autoUpdate')
  if (facts.updatesByStore) rows.push({ id: 'upd-auto', area: 'updates', status: 'good', text: t('settings.cette-version-vient-du-microsoft-store') })
  else rows.push(!updateOn && autoUpdateKey(facts.platform) === 'windowsAutoUpdate' ? { ...updateRow, status: 'info' } : updateRow)
  if (facts.engine) {
    const { name, version } = facts.engine
    const date = engineDate(version)
    // A dated engine warns of the fixes published since: the line offers the look for a newer version, where this copy can make one.
    const looks = date !== null && !facts.updatesByStore && !facts.updatesByHand
    rows.push({ id: 'upd-version', area: 'updates', status: 'info', text: date === null ? t('security-check.upd-version', { name, version }) : t('security-check.upd-version-datee', { name, version, date }), ...(looks ? { action: 'checkUpdates' as const } : {}) })
  }

  if (facts.cookiesWithoutKeyring) rows.push({ id: 'vault-keyring', area: 'vault', status: 'check', text: t('security-check.vault-no-keyring') })

  // The vault: said only when the password manager is on; its lock and its fingerprint at each fill.
  if (!settings.passwordManager) rows.push({ id: 'vault-off', area: 'vault', status: 'info', text: t('pwd.le-gestionnaire-de-mots-de-passe-est-desactive'), where: 'passwords' })
  else {
    rows.push(switched('vault', settings.lockEnabled, 'vault-lock', 'security-check.vault-lock-on', 'security-check.vault-lock-off', 'lock'))
    // Where there is no Touch ID the setting is not read (password-service.ts): nothing to say of it.
    if (systemOffers('touchId', facts.platform)) rows.push({ id: 'vault-touch', area: 'vault', status: settings.passwordTouchIdOnFill ? 'good' : 'info', text: t(settings.passwordTouchIdOnFill ? 'security-check.vault-touch-on' : 'security-check.vault-touch-off'), where: 'passwords' })
  }
  return rows
}

/**
 * Where « Régler… » of a line leads in the window of the Settings: the row of the setting (its page, its subpage and its fold are read from the map), or
 * the page of a place that is no setting. Null for a line that names no place.
 */
export function checkTarget(row: Pick<CheckRow, 'where'>): { pane: SettingsPage; sub?: 'permissions'; key?: SettingKey; group?: string } | null {
  if (row.where === undefined) return null
  // The answers remembered for the sites are a subpage of their own: it is opened, rather than one of its rows.
  if (row.where === 'sitePermissions') return { pane: 'protection', sub: 'permissions' }
  const place: SettingsPlace = SETTINGS_PLACES[row.where]
  const pane = place.key !== undefined ? categoryOfKey(place.key) : place.page
  if (!pane) return null
  // The list of extensions is a group with an id of its own, which a link lands on; the other places name a setting, or a whole page.
  return { pane, ...(place.key !== undefined ? { key: place.key } : {}), ...(row.where === 'extensions' ? { group: 'extensions' } : {}) }
}

/** How many lines are worth a look. */
export const checksToReview = (rows: readonly CheckRow[]): number => rows.filter((row) => row.status === 'check').length

/** What the row that opens the page says: how many lines are worth a look, or that none is. */
export const securityCheckSummary = (rows: readonly CheckRow[]): string => {
  const count = checksToReview(rows)
  return count === 0 ? t('security-check.summary-none') : tp('security-check.summary-check', count)
}
