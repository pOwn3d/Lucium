// The three choices for cookie banners (refuse for me, hide, leave), general and per site. Pure.
// The general choice is two switches of the settings: `blockCookieBanners` (deal with banners at all, the one that was there before) and
// `refuseCookieBanners` (refuse them, not only hide them), so that a profile made before keeps exactly what it did.

import { isBlockingExempt, normalizeBlockHost } from './blocker'
import type { Settings } from './model'

export type CookieChoice = 'refuse' | 'hide' | 'leave'

export const COOKIE_CHOICES: readonly CookieChoice[] = ['refuse', 'hide', 'leave']

export const isCookieChoice = (value: unknown): value is CookieChoice => (COOKIE_CHOICES as readonly unknown[]).includes(value)

export type CookieSettings = Pick<Settings, 'blockCookieBanners' | 'refuseCookieBanners' | 'cookieBannerSites' | 'blockExceptions'>

export function generalCookieChoice(settings: Pick<Settings, 'blockCookieBanners' | 'refuseCookieBanners'>): CookieChoice {
  if (!settings.blockCookieBanners) return 'leave'
  return settings.refuseCookieBanners ? 'refuse' : 'hide'
}

export function cookieChoicePatch(choice: CookieChoice): Pick<Settings, 'blockCookieBanners'> & Partial<Pick<Settings, 'refuseCookieBanners'>> {
  // « Laisser » keeps the refusal as it was: switching the banners back on from a plain switch gives the same choice as before.
  return choice === 'leave' ? { blockCookieBanners: false } : { blockCookieBanners: true, refuseCookieBanners: choice === 'refuse' }
}

const hostOfPage = (url: string): string | null => (/^https?:/i.test(url) ? normalizeBlockHost(url) : null)

/** The choice a page's site has of its own (its host, else the nearest parent domain), or null. */
export function siteCookieChoiceOf(choices: Readonly<Record<string, CookieChoice>> | undefined, pageUrl: string | null): CookieChoice | null {
  const host = pageUrl ? hostOfPage(pageUrl) : null
  if (!choices || host === null) return null
  const labels = host.split('.')
  for (let at = 0; at < labels.length; at++) {
    const key = labels.slice(at).join('.')
    // Own keys only: a host called "constructor" must not read the prototype.
    if (Object.hasOwn(choices, key)) return choices[key] ?? null
  }
  return null
}

/** What is done on a page: nothing on a site where blocking is off, else the site's choice, else the general one. */
export function cookieChoiceFor(settings: Partial<CookieSettings> & Pick<Settings, 'blockCookieBanners'>, pageUrl: string | null): CookieChoice {
  if (isBlockingExempt(pageUrl, settings.blockExceptions ?? [])) return 'leave'
  return siteCookieChoiceOf(settings.cookieBannerSites, pageUrl) ?? generalCookieChoice({ blockCookieBanners: settings.blockCookieBanners, refuseCookieBanners: settings.refuseCookieBanners === true })
}

/** Whether any page may have its banner dealt with: the general choice or the one of a site. */
export function cookieBannersMayAct(settings: Pick<Settings, 'blockCookieBanners' | 'cookieBannerSites'>): boolean {
  return settings.blockCookieBanners || Object.values(settings.cookieBannerSites).some((choice) => choice !== 'leave')
}

/** Sites with a choice of their own: more than anyone sets by hand, and a bound for a hand-edited file. */
export const COOKIE_SITES_MAX = 200

/** The per-site choices of a saved file: hosts only, known choices only, bounded. */
export function cleanCookieSites(raw: unknown): Record<string, CookieChoice> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const out = new Map<string, CookieChoice>()
  for (const [site, choice] of Object.entries(raw)) {
    const host = normalizeBlockHost(site)
    if (host === null || !isCookieChoice(choice)) continue
    if (!out.has(host) && out.size >= COOKIE_SITES_MAX) continue
    out.set(host, choice)
  }
  return Object.fromEntries(out)
}

/** The choices with `choice` set for `site`; `null` gives the site back to the general choice (parent entries that cover it included). */
export function withSiteCookieChoice(choices: Readonly<Record<string, CookieChoice>>, site: unknown, choice: unknown): Record<string, CookieChoice> {
  const host = normalizeBlockHost(site)
  if (host === null) return { ...choices }
  if (choice === null) return Object.fromEntries(Object.entries(choices).filter(([entry]) => entry !== host && !host.endsWith(`.${entry}`)))
  if (!isCookieChoice(choice)) return { ...choices }
  if (!Object.hasOwn(choices, host) && Object.keys(choices).length >= COOKIE_SITES_MAX) return { ...choices }
  return { ...choices, [host]: choice }
}
