// The HSTS list Chromium carries inside its engine (net/http/transport_security_state_static.json): the names that require https before any
// visit. Electron does not say whether a name is on it, so Lucium carries its own copy (resources/hsts-preload/, packed like the lists of Safe
// browsing) to refuse « Continuer quand même » there. No import here: scripts/build-hsts-preload.mjs reads this file with Node directly.

/** The most the two packed sets may weigh together, in bytes: they travel in every download of the application. */
export const HSTS_PRELOAD_MAX_BYTES = 2_000_000

export interface PreloadNames {
  /** Names held strict with every name under them. */
  subdomains: string[]
  /** Names held strict alone. */
  exact: string[]
}

/** A name of the list: labels of letters, digits, `-` and `_`; a single label is a top-level domain preloaded as a whole. */
const NAME = /^(?=.{1,253}$)[a-z0-9_-]{1,63}(?:\.[a-z0-9_-]{1,63})*$/

/**
 * The names the file of Chromium holds as `force-https`. The file is JSON with `//` comment lines, read as data and never run. It throws rather
 * than leave a name out: a list that lost names would offer the button again on them without anyone knowing.
 */
export function parsePreloadList(text: string): PreloadNames {
  const json = text
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('//'))
    .join('\n')
  const entries: unknown = (JSON.parse(json) as { entries?: unknown } | null)?.entries
  if (!Array.isArray(entries)) throw new Error('the preload list has no "entries" array')
  const names: PreloadNames = { subdomains: [], exact: [] }
  for (const entry of entries as unknown[]) {
    const { name, mode, include_subdomains: includeSubDomains } = (entry ?? {}) as Record<string, unknown>
    // An entry without this mode only pins keys: it does not require https.
    if (mode !== 'force-https') continue
    if (typeof name !== 'string' || !NAME.test(name)) throw new Error(`the preload list has a name that cannot be read: ${JSON.stringify(name)}`)
    ;(includeSubDomains === true ? names.subdomains : names.exact).push(name)
  }
  return names
}

export interface PreloadSets {
  subdomains: { has(name: string): boolean }
  exact: { has(name: string): boolean }
}

/** Whether `host` (lower case, no final dot) is on the list: itself, or a parent that covers its subdomains. */
export function preloadCovers(sets: PreloadSets, host: string): boolean {
  if (sets.exact.has(host)) return true
  const labels = host.split('.')
  return labels.some((_, i) => sets.subdomains.has(labels.slice(i).join('.')))
}
