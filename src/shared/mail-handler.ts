// The web mail service the user picked to open `mailto:` links (Gmail, Fastmail, a company webmail…). Electron 45 gives the application no word of
// `navigator.registerProtocolHandler`, so a site cannot register itself: the user gives the address of the service in the settings, as the form a
// site would have registered, an https address with `%s` where the whole `mailto:` link goes. Nothing is written here for any service.

import type { Settings } from './model-settings'

/** A mail link is not an essay, and the address of the service has to leave room for it. */
export const MAIL_HANDLER_MAX = 2048

/** The settings that say how a mail link opens. */
export type MailHandlerPrefs = Pick<Settings, 'mailtoWebHandler' | 'mailtoWebHandlerUrl'>

/**
 * Whether this text is the address of a web mail service: https, a host that does not depend on the link, no name or password, no control
 * character, and a `%s` for the link to go in. A service that is not served over https never gets a link, and a `%s` in the host would let a
 * link choose the site.
 */
export function isMailHandlerTemplate(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAIL_HANDLER_MAX || !value.includes('%s') || /[\p{Cc}\s]/u.test(value)) return false
  const withA = value.split('%s').join('a')
  const withB = value.split('%s').join('b')
  if (!URL.canParse(withA) || !URL.canParse(withB)) return false
  const a = new URL(withA)
  return a.protocol === 'https:' && a.hostname !== '' && a.username === '' && a.password === '' && a.origin === new URL(withB).origin
}

/** The address of the service when the user turned it on and gave a usable one, else null (the link goes to the system, as ever). */
export function mailHandlerTemplate(prefs: MailHandlerPrefs): string | null {
  return prefs.mailtoWebHandler && isMailHandlerTemplate(prefs.mailtoWebHandlerUrl) ? prefs.mailtoWebHandlerUrl : null
}

/** Where a `mailto:` link opens in the service: its address with the link, percent-encoded, in place of every `%s`. Null for anything but a `mailto:` link. */
export function mailHandlerAddress(template: string | null, link: string): string | null {
  if (template === null || !isMailHandlerTemplate(template) || !link.startsWith('mailto:')) return null
  const address = template.split('%s').join(encodeURIComponent(link))
  return address.length <= MAIL_HANDLER_MAX * 2 ? address : null
}
