// What Lucium remembers of a site because the person chose it from the page (its zoom, its language, its permissions…), as opposed to the lists written by
// hand in the settings (exceptions, muted sites, JavaScript off…): each of these entries names a site that was visited, so an erasure takes them with the
// data of the site. They are common to every profile. Pure rules, over the live state as over the text of a copy of it (session-backups.ts).

import { normalizeBlockHost } from './blocker'
import { isSiteKept } from './cookies'
import { ALL_SITES } from './permissions'
import { hostBelongsToSite } from './site-data'

/** The settings that are a table of sites, each under its host name (no « www. », no port). */
export const SITE_OWN_TABLES = ['siteZoom', 'siteAutoplay', 'siteLanguage', 'siteReadableMode', 'cookieBannerSites', 'blockModeSites'] as const

/** Which entries go: `table` answers for a host of a table, `origin` for the origin of a page (the permissions and the days of last visit). */
export interface SiteSelection {
  table(host: string): boolean
  origin(origin: string): boolean
}

/**
 * The entries of one site, and of its subdomains when asked. The tables have neither « www. » nor port: the setting of « localhost » is the one of all its
 * ports. The permissions are by origin, matched exactly like the rest of the data of the site.
 */
export function settingsOfSite(site: string, subdomains: boolean): SiteSelection {
  const base = normalizeBlockHost(site)
  return {
    table: (host) => base !== null && (host === base || (subdomains && host.endsWith(`.${base}`))),
    origin: (origin) => URL.canParse(origin) && hostBelongsToSite(new URL(origin).host, site, subdomains)
  }
}

/** The entries of every site but the spared ones (`clearAllKeepHosts`, which cover their subdomains). An answer given for all sites names none: it stays. */
export function settingsOfAllBut(keepHosts: readonly string[]): SiteSelection {
  return {
    table: (host) => !isSiteKept(host, keepHosts),
    origin: (origin) => origin !== ALL_SITES && !isSiteKept(origin, keepHosts)
  }
}

type Table = Record<string, unknown>
const isTable = (value: unknown): value is Table => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The table without what goes; the same one when nothing does. */
function without(table: unknown, goes: (key: string) => boolean): unknown {
  if (!isTable(table)) return table
  const entries = Object.entries(table)
  const kept = entries.filter(([key]) => !goes(key))
  return kept.length === entries.length ? table : Object.fromEntries(kept)
}

/** The containers without the selected answers (each container keeps its own, containers.ts); the same list when none goes. */
function withoutContainerAnswers(containers: unknown, selection: SiteSelection): unknown {
  if (!Array.isArray(containers)) return containers
  let changed = false
  const next = containers.map((container: unknown) => {
    if (!isTable(container)) return container
    const answers = without(container['permissions'], selection.origin)
    if (answers === container['permissions']) return container
    changed = true
    const { permissions: _gone, ...rest } = container
    return Object.keys(answers as Table).length > 0 ? { ...rest, permissions: answers } : rest
  })
  return changed ? next : containers
}

/** The answers to permission prompts, by origin: those of the profiles, then those of each container. */
function answerTables(state: SiteSettingsHolder): unknown[] {
  const containers = isTable(state.settings) ? state.settings['containers'] : undefined
  return [state.sitePermissions, ...(Array.isArray(containers) ? containers.map((container: unknown) => (isTable(container) ? container['permissions'] : undefined)) : [])]
}

/** The parts of a state (live, or read from a copy whose content is not trusted) that hold them. */
export interface SiteSettingsHolder {
  settings?: unknown
  sitePermissions?: unknown
  siteVisits?: unknown
}

/** The state without the selected entries: the same object when there was none. */
export function withoutSiteSettings<S extends SiteSettingsHolder>(state: S, selection: SiteSelection): S {
  const settings = state.settings
  const patch: Table = {}
  if (isTable(settings)) {
    for (const key of SITE_OWN_TABLES) {
      const next = without(settings[key], selection.table)
      if (next !== settings[key]) patch[key] = next
    }
    const containers = withoutContainerAnswers(settings['containers'], selection)
    if (containers !== settings['containers']) patch['containers'] = containers
  }
  const sitePermissions = without(state.sitePermissions, selection.origin)
  const siteVisits = without(state.siteVisits, selection.origin)
  if (Object.keys(patch).length === 0 && sitePermissions === state.sitePermissions && siteVisits === state.siteVisits) return state
  return {
    ...state,
    ...(Object.keys(patch).length > 0 ? { settings: { ...(settings as Table), ...patch } } : {}),
    ...(sitePermissions !== state.sitePermissions ? { sitePermissions } : {}),
    ...(siteVisits !== state.siteVisits ? { siteVisits } : {})
  }
}

/** What a selection holds: the choices (one per table, one per permission answered) and the sites they are about. The days of last visit are no choice. */
export function countSiteSettings(state: SiteSettingsHolder, selection: SiteSelection): { choices: number; sites: number } {
  const sites = new Set<string>()
  let choices = 0
  if (isTable(state.settings)) {
    for (const key of SITE_OWN_TABLES) {
      const table = state.settings[key]
      if (!isTable(table)) continue
      for (const host of Object.keys(table)) {
        if (!selection.table(host)) continue
        choices += 1
        sites.add(host)
      }
    }
  }
  for (const table of answerTables(state)) {
    if (!isTable(table)) continue
    for (const [origin, answers] of Object.entries(table)) {
      if (!selection.origin(origin)) continue
      choices += isTable(answers) ? Object.keys(answers).length : 0
      sites.add(normalizeBlockHost(origin) ?? origin)
    }
  }
  return { choices, sites: sites.size }
}
