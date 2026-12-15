// Pure rules around the static list of sensitive sites (banks, mail, health…): is a host one of them, and is a Tweak aimed too widely
// to be shared without a warning. No network, no Electron: the list is the JSON next to this file.

import sensitive from './boost-sensitive-sites.json'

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

/**
 * True when the host is a listed domain or one of its subdomains (`login.paypal.com`). Whole labels only: a name that merely contains
 * the domain (`maboutique-paypal.com`) or starts with it (`paypal.com.evil.fr`) is not a match.
 */
export function isSensitiveHost(host: string, list: readonly string[] = LISTED): boolean {
  const name = normalizeHost(host)
  if (name === '') return false
  return list.some((entry) => name === entry || name.endsWith(`.${entry}`))
}

/** True when a Tweak targets every site (`*`) or more than {@link BROAD_TWEAK_SITE_LIMIT} sites. */
export function isBroadTweakTarget(sites: readonly string[]): boolean {
  return sites.includes('*') || sites.length > BROAD_TWEAK_SITE_LIMIT
}
