// The language announced to one site (`Accept-Language`). A site has none unless the user picks one: nothing is rewritten by default. The header
// goes to the chosen host alone, so third parties of the page learn nothing of the choice. `navigator.language` is not changed.

import { autoplayHostOf, autoplayKeyOf } from './autoplay'
import { OTHER_LANGUAGES } from './translate-quick'

/** The languages offered: the common ones the translation offers too. */
export const SITE_LANGUAGES = OTHER_LANGUAGES

export const SITE_LANGUAGE_MAX = 500

const isSiteLanguage = (value: unknown): value is string => typeof value === 'string' && SITE_LANGUAGES.includes(value)

// Kept for a subdomain that was given Lucium's language back while a parent domain has one: without it, the subdomain would follow the parent again.
const FOLLOWS_LUCIUM = ''

/** The choice of `host`, else of its nearest parent domain. */
function choiceOfHost(choices: Readonly<Record<string, string>>, host: string): string | undefined {
  const labels = host.split('.')
  for (let at = 0; at < labels.length; at++) {
    const key = labels.slice(at).join('.')
    if (Object.hasOwn(choices, key)) return choices[key]
  }
  return undefined
}

/** Without the "follows Lucium" entries that no parent domain makes useful: they would switch the header hook on for nothing. */
function withoutIdleEntries(choices: Readonly<Record<string, string>>): Record<string, string> {
  const hasLanguage = (key: string): boolean => Object.hasOwn(choices, key) && choices[key] !== FOLLOWS_LUCIUM
  return Object.fromEntries(Object.entries(choices).filter(([site, language]) => language !== FOLLOWS_LUCIUM || site.split('.').some((_, at, labels) => at > 0 && hasLanguage(labels.slice(at).join('.')))))
}

/** The choices with `language` kept for `site`; null gives the site Lucium's language. An unknown language or a full list changes nothing. */
export function withSiteLanguage(choices: Readonly<Record<string, string>>, site: unknown, language: unknown): Record<string, string> {
  const key = autoplayKeyOf(site)
  if (key === null || (language !== null && !isSiteLanguage(language))) return { ...choices }
  const { [key]: _old, ...rest } = choices
  const value = language ?? (choiceOfHost(rest, key) ? FOLLOWS_LUCIUM : null)
  if (value === null) return withoutIdleEntries(rest)
  if (!Object.hasOwn(choices, key) && Object.keys(choices).length >= SITE_LANGUAGE_MAX) return { ...choices }
  return { ...rest, [key]: value }
}

/** The choices of a saved file: canonical hosts with a known language (or following Lucium under a parent), no prototype key, at most `SITE_LANGUAGE_MAX`. */
export function cleanSiteLanguage(raw: unknown): Record<string, string> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const out = new Map<string, string>()
  for (const [site, language] of Object.entries(raw)) {
    const key = site === '__proto__' ? null : autoplayKeyOf(site)
    if (key === null || (language !== FOLLOWS_LUCIUM && !isSiteLanguage(language))) continue
    if (!out.has(key) && out.size >= SITE_LANGUAGE_MAX) continue
    out.set(key, language)
  }
  return withoutIdleEntries(Object.fromEntries(out))
}

/** The language chosen for the host of `url`, else for the nearest parent domain; null when none. */
export function siteLanguageOf(choices: Readonly<Record<string, string>>, url: string): string | null {
  // The request filter sees WebSockets too.
  const host = autoplayHostOf(url.replace(/^ws(s?):/i, 'http$1:'))
  return host === null ? null : choiceOfHost(choices, host) || null
}

/** The headers of a request to `url`, with the language of its site; the same object when the site has none. */
export function withSiteAcceptLanguage(choices: Readonly<Record<string, string>>, url: string, headers: Record<string, string>): Record<string, string> {
  const language = siteLanguageOf(choices, url)
  if (language === null) return headers
  return { ...Object.fromEntries(Object.entries(headers).filter(([name]) => name.toLowerCase() !== 'accept-language')), 'Accept-Language': language }
}
