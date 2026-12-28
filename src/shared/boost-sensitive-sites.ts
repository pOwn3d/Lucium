// Pure rules around the static list of sensitive sites (banks, mail, health…): is a host one of them, and is a Tweak aimed too widely
// to be shared without a warning. No network, no Electron: the list is the JSON next to this file.

import sensitive from './boost-sensitive-sites.json'
import { isPublicSuffix } from './party'

/** A shared Tweak aimed at more sites than this (or at every site) deserves a warning before it is imported. */
export const BROAD_TWEAK_SITE_LIMIT = 20

const LISTED: readonly string[] = Object.values(sensitive as Record<string, string[]>).flat()

/**
 * The host as the network sees it: lower case, no port, no trailing dot, internationalised names as punycode. '' when the text is not
 * a bare `host[:port]` (a path, credentials or a space make it suspect, so it never matches).
 */
export function normalizeHost(input: string): string {
  const text = input.trim()
  if (text === '' || /[\s/@?#\\]/.test(text)) return ''
  let hostname: string
  try {
    hostname = new URL(`http://${text}`).hostname
  } catch {
    // An unparsable address is not a host: the empty name matches nothing, so isSensitiveHost answers false.
    return ''
  }
  return hostname.replace(/\.+$/, '').toLowerCase()
}

/** Every leading "www." off: a file or an entry may carry one, or several, and they all name the same site here. */
const bare = (name: string): string => name.replace(/^(?:www\.)+/, '')

/**
 * True when the host is a listed domain, one of its subdomains (`login.paypal.com`), or a parent of one (`google.com` for
 * `mail.google.com`: a Tweak matches its host and every subdomain, so it would style the listed host too). "www." counts on neither side.
 * A public suffix (`com`, `gouv.fr`) is no parent: it is no site, and no shared Tweak may target it. Whole labels only: a name that
 * merely contains the domain (`maboutique-paypal.com`) or starts with it (`paypal.com.evil.fr`) is not a match.
 */
export function isSensitiveHost(host: string, list: readonly string[] = LISTED): boolean {
  const name = bare(normalizeHost(host))
  if (name === '') return false
  const mayBeParent = !isPublicSuffix(name)
  return list.some((listed) => {
    const entry = bare(listed)
    return name === entry || name.endsWith(`.${entry}`) || (mayBeParent && entry.endsWith(`.${name}`))
  })
}

/** True when the host is a listed domain or one of its subdomains: the pages a script of someone else never runs on. */
export function isListedHost(host: string): boolean {
  const name = bare(normalizeHost(host))
  return name !== '' && LISTED.some((listed) => name === bare(listed) || name.endsWith(`.${bare(listed)}`))
}

/** True when a Tweak targets every site (`*`) or more than {@link BROAD_TWEAK_SITE_LIMIT} sites. */
export function isBroadTweakTarget(sites: readonly string[]): boolean {
  return sites.includes('*') || sites.length > BROAD_TWEAK_SITE_LIMIT
}
