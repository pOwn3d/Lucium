// "Sound of this site": the sites on the list have the page of their tabs muted, today and in every tab opened on them later. Pure rules (which page
// the list covers, what it keeps, what a page does when its address or the list changes); the shell applies them to its pages. The mute of one tab
// (its speaker) is another thing: it lasts as long as its page and is never written.

import { autoplayHostOf, autoplayKeyOf } from './autoplay'
import { cleanSiteUnreadOff, withSiteUnreadOff } from './unread-sites'

/** A saved or imported list: the same shape and bound as the other lists of sites (canonical hosts, each once). */
export const cleanSiteMuted: (raw: unknown) => string[] = cleanSiteUnreadOff

/** The entry of the list that covers the page at `url` (its own host or a parent domain: "music.example.com" follows "example.com"), or null. */
export function siteMuteRuleOf(list: readonly string[], url: string): string | null {
  const host = autoplayHostOf(url)
  if (host === null) return null
  const labels = host.split('.')
  for (let at = 0; at < labels.length; at++) {
    const key = labels.slice(at).join('.')
    if (list.includes(key)) return key
  }
  return null
}

/**
 * The list with a site muted, or given its sound back. Giving it back takes out every entry that covers it: unchecking the box on
 * "music.example.com" must give that page its sound, even when "example.com" is what muted it. Something that is not a web host changes nothing.
 */
export function withSiteMuted(list: readonly string[], site: unknown, muted: boolean): string[] {
  if (muted) return withSiteUnreadOff(list, site, true)
  const key = autoplayKeyOf(site)
  return key === null ? [...list] : list.filter((entry) => entry !== key && !key.endsWith(`.${entry}`))
}

/** What the list did to a page: the entry that covers it, and whether the sound is ours to give back (the person did not mute or unmute it since). */
export interface SiteMute {
  rule: string
  lift: boolean
}

/**
 * A page was made, went to another address, or the list changed: what to remember, and the mute to set (`muted` absent: leave the page alone). Only a
 * change of the covering entry does anything, so that a tab the person unmuted stays so while it browses the same site.
 */
export function siteMuteStep(held: SiteMute | undefined, rule: string | null, muted: boolean): { held: SiteMute | undefined; muted?: boolean } {
  if (rule === (held?.rule ?? null)) return { held }
  if (rule === null) return held?.lift ? { held: undefined, muted: false } : { held: undefined }
  // A tab the person had muted before stays muted when it leaves the site.
  return { held: { rule, lift: !muted || held?.lift === true }, muted: true }
}
