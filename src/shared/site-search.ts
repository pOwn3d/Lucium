// The quick searches and shortcuts of the command bar (Settings › Navigation › "Recherche dans un site"): a keyword, a name and an address.
// An address with `%s` searches the site ("yt lofi" + Tab); an address without it is a shortcut: the keyword alone ("tw") opens it.

import { DEFAULT_SITE_SEARCHES, type SiteSearch } from './model'
import { t } from './i18n'

/** How many searches and shortcuts the list holds. Past it, the cleaners drop entries: every place that adds one must refuse first. */
export const SITE_SEARCHES_MAX = 200

/** The address of a site search or shortcut: web address, no space, no control character. `%s` is optional. */
export const isSiteAddress = (value: unknown): value is string => typeof value === 'string' && value.length <= 2048 && /^https:\/\/\S+$/i.test(value) && !/\p{Cc}/u.test(value)

/** The hosts of this very machine: a site being built is served there, in plain http. */
export const LOOPBACK_HOST = /^(localhost|127\.\d{1,3}\.\d{1,3}\.\d{1,3}|\[::1\])$/

/**
 * The address a search is kept at: an https address (`isSiteAddress`), or plain http on this machine (a search a site being built declares, which
 * the discovery of searches offers: docs/recherche.md). Never http elsewhere, and never an address with a login in it.
 */
export function isSearchAddress(value: unknown): value is string {
  if (isSiteAddress(value)) return true
  if (typeof value !== 'string' || value.length > 2048 || !/^http:\/\/\S+$/i.test(value) || /\p{Cc}/u.test(value) || !URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'http:' && LOOPBACK_HOST.test(url.hostname) && url.username === '' && url.password === ''
}

/** Whether the address takes what is typed after the keyword. */
export const takesTerm = (url: string): boolean => url.includes('%s')

export type SiteSearchProblem = 'full' | 'keyword' | 'taken' | 'name' | 'address'

/**
 * What stops a site search from being saved, in words: one message per problem, the same in the Settings and in the sheet « Créer un raccourci
 * pour ce site… », which check a draft with the same rule (`siteSearchProblem`). Read when it is shown: the language is not known earlier.
 */
export function siteSearchProblemText(problem: SiteSearchProblem): string {
  switch (problem) {
    case 'full':
      return t('settings-profiles.raccourci-full', { max: SITE_SEARCHES_MAX })
    case 'keyword':
      return t('settings-profiles.raccourci-keyword')
    case 'taken':
      return t('settings-profiles.raccourci-taken')
    case 'name':
      return t('settings-profiles.raccourci-name')
    case 'address':
      return t('settings-profiles.raccourci-address')
  }
}

/** A leading comma is allowed (",net" beside "net"): 1 to 12 letters or digits after it, and nowhere else. */
export const isKeyword = (value: string): boolean => /^,?[a-z0-9]{1,12}$/i.test(value)

/** What stops a draft from being added, in the order the form is filled in; null when it can be added. */
export function siteSearchProblem(draft: SiteSearch, existing: readonly SiteSearch[]): SiteSearchProblem | null {
  if (existing.length >= SITE_SEARCHES_MAX) return 'full'
  if (!isKeyword(draft.keyword)) return 'keyword'
  if (existing.some((s) => s.keyword === draft.keyword.toLowerCase())) return 'taken'
  if (draft.name.trim() === '') return 'name'
  if (!isSearchAddress(draft.url)) return 'address'
  return null
}

/**
 * The keywords typed in the one field of the sheet, separated by spaces or commas, in lower case and each once. A comma at the head of a
 * word is part of its keyword (",net"), so only the other commas separate.
 */
export function splitKeywords(input: string): string[] {
  const words = input.split(/\s+/).flatMap((word) => {
    const parts = word.split(',').filter(Boolean)
    if (word.startsWith(',') && parts.length > 0) parts[0] = `,${parts[0]}`
    return parts
  })
  return [...new Set(words.map((word) => word.toLowerCase()))]
}

export type SiteShortcutPlan = {
  /** What stops the whole draft; null when `entries` can be added. */
  problem: SiteSearchProblem | null
  /** One search per free keyword, with the same name and address. */
  entries: SiteSearch[]
  /** Keywords that already open this very address: nothing to add for them. */
  already: string[]
  /** Keywords that another search holds, with its name. */
  taken: { keyword: string; name: string }[]
}

const sameAddress = (a: string, b: string): boolean => (URL.canParse(a) && URL.canParse(b) ? new URL(a).href === new URL(b).href : a === b)

/**
 * What the sheet makes of a draft whose keyword field may hold several keywords. A keyword already in the list is left out and reported, without
 * stopping the others. One badly written keyword, or more entries than the list has room for, stops the whole draft: nothing is added by halves.
 */
export function planSiteShortcuts(draft: SiteSearch, existing: readonly SiteSearch[]): SiteShortcutPlan {
  const plan: SiteShortcutPlan = { problem: null, entries: [], already: [], taken: [] }
  const stop = (problem: SiteSearchProblem): SiteShortcutPlan => ({ ...plan, problem, entries: [] })
  if (existing.length >= SITE_SEARCHES_MAX) return stop('full')
  const keywords = splitKeywords(draft.keyword)
  if (keywords.length === 0) return stop('keyword')
  const free: string[] = []
  for (const keyword of keywords) {
    const holder = existing.find((s) => s.keyword.toLowerCase() === keyword)
    if (!holder) free.push(keyword)
    else if (sameAddress(holder.url, draft.url)) plan.already.push(keyword)
    else plan.taken.push({ keyword, name: holder.name })
  }
  // Each free keyword is held to the rule of the Settings form: format, name, address.
  for (const keyword of free) {
    const problem = siteSearchProblem({ ...draft, keyword }, existing)
    if (problem) return stop(problem)
  }
  if (free.length === 0) return stop('taken')
  if (existing.length + free.length > SITE_SEARCHES_MAX) return stop('full')
  plan.entries = free.map((keyword) => ({ keyword, name: draft.name.trim(), url: draft.url }))
  return plan
}

/**
 * What « Rétablir les recherches par défaut » makes of the list (Settings › Navigation › Recherche dans un site): the user's own searches as they are and in
 * their order, then the default searches whose keyword is not in the list, in their order. A keyword the user gave to a search of their own keeps theirs.
 * `added` is how many come back: 0, and there is nothing to do (the button is grey). The list is never emptied nor reordered by it.
 * Only what the list has room for comes back.
 */
export function restoreDefaultSiteSearches(current: readonly SiteSearch[], defaults: readonly SiteSearch[] = DEFAULT_SITE_SEARCHES): { list: SiteSearch[]; added: number } {
  const taken = new Set(current.map((search) => search.keyword.toLowerCase()))
  const missing = defaults.filter((search) => !taken.has(search.keyword.toLowerCase()))
  const fitting = missing.slice(0, Math.max(0, SITE_SEARCHES_MAX - current.length))
  return { list: [...current, ...fitting.map((search) => ({ ...search }))], added: fitting.length }
}

/** Whether two lists of searches are the same, entry by entry (the undo of a restore is offered only while the list is still the one it made). */
export const sameSiteSearches = (a: readonly SiteSearch[], b: readonly SiteSearch[]): boolean =>
  a.length === b.length && a.every((search, i) => search.keyword === b[i]!.keyword && search.name === b[i]!.name && search.url === b[i]!.url)

/** The searches as a person counts them: the keywords of one name and address are one search, in the order of its first keyword. */
export function groupSiteSearches(list: readonly SiteSearch[]): { name: string; url: string; keywords: string[] }[] {
  const groups = new Map<string, { name: string; url: string; keywords: string[] }>()
  for (const { keyword, name, url } of list) {
    const key = JSON.stringify([name, url])
    const group = groups.get(key)
    if (group) group.keywords.push(keyword)
    else groups.set(key, { name, url, keywords: [keyword] })
  }
  return [...groups.values()]
}

/** The searches as the settings page lists them: by name (no usage is counted anywhere), those whose name or a keyword holds what is typed. */
export function listedSiteSearches(list: readonly SiteSearch[], needle: string): { name: string; url: string; keywords: string[] }[] {
  const typed = needle.trim().toLowerCase()
  return groupSiteSearches(list)
    .filter(({ name, keywords }) => typed === '' || name.toLowerCase().includes(typed) || keywords.some((keyword) => keyword.toLowerCase().includes(typed)))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}
