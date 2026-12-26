// The hosts the blocker cancelled requests for ("Détail des traqueurs par site"): which hosts, and how many requests each, for one page since its last load
// and for one site since Lucium started. Counted in memory by the blocking service and read by the panel of the site while it is open; nothing is written,
// kept after Lucium quits or sent (a private tab has none).

/** How many different hosts the list of one page holds: a page that talks to more still counts them, it only does not name the rest. */
export const BLOCKED_HOSTS_PER_PAGE_MAX = 100

/** A host a page's requests were cancelled for, and how many. */
export interface BlockedHost {
  host: string
  count: number
}

/** How many sites the report of the session holds: past it the one blocked on longest ago is dropped. */
export const SITE_REPORT_SITES_MAX = 500

/** What the panel of the site shows: the page on screen, and its site since Lucium started. */
export interface BlockedReport {
  page: BlockedHost[]
  site: BlockedHost[]
}

export const NO_BLOCKED_REPORT: BlockedReport = { page: [], site: [] }

/** Counts of blocked hosts under a key (a page, or a site), the key used last at the end. */
export type BlockedTally = Map<string, Map<string, number>>

/** One more request blocked for `host` under `key`. A full list of hosts takes no new name; past `keysMax` keys the oldest goes. */
export function noteBlockedHost(tally: BlockedTally, key: string, host: string, keysMax: number): void {
  const listed = tally.get(key) ?? new Map<string, number>()
  if (!listed.has(host) && listed.size >= BLOCKED_HOSTS_PER_PAGE_MAX) return
  listed.set(host, (listed.get(host) ?? 0) + 1)
  tally.delete(key)
  tally.set(key, listed)
  if (tally.size > keysMax) tally.delete(tally.keys().next().value!)
}

/** The hosts under a key, the most blocked first (a copy: the caller may keep it or cut it). */
export function listBlockedHosts(tally: BlockedTally, key: string): BlockedHost[] {
  return [...(tally.get(key) ?? [])].map(([host, count]) => ({ host, count })).sort((a, b) => b.count - a.count || a.host.localeCompare(b.host))
}
