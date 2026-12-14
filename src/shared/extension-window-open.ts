// What a `window.open` (or a `target=_blank` link) made in a window of an extension is answered with: the popup of its icon, or the background page
// of a Manifest V2 one. Those are not tabs, so the rules of a page (electron-page.ts) do not reach them, and without an answer Electron makes a bare
// window of its own: no address bar, none of the guards. No window is ever made: a tab, or nothing.
// And where the main frame of those windows without an address bar (the popup, the hidden relay page) may go by itself: the extension's pages alone.

import { appLinkOf, externalLinkOf, isPageOpenUrl, schemeOf } from './external-links'

export type ExtensionOpenPlan = { kind: 'tab'; url: string; active: boolean } | { kind: 'deny'; why: string }

/** A page of this extension, by its address. */
function isOwnPage(extensionId: string, url: URL): boolean {
  return extensionId !== '' && url.protocol === 'chrome-extension:' && url.host === extensionId
}

/**
 * `stay`: a page of the extension, or a `blob:` it made (an export it downloads). `external`: a mail, telephone or application link, which replaces no
 * document. `leave`: anything that would put another document in the window.
 */
export function extensionNavigationOf(url: string, extensionId: string): 'stay' | 'external' | 'leave' {
  const parsed = URL.canParse(url) ? new URL(url) : null
  if (parsed && extensionId !== '' && (isOwnPage(extensionId, parsed) || url.startsWith(`blob:chrome-extension://${extensionId}/`))) return 'stay'
  return externalLinkOf(url) !== null || appLinkOf(url) !== null ? 'external' : 'leave'
}

/** Whether every document of the window that asks is the extension's. None read: not known, so no. */
function askedByExtensionOnly(extensionId: string, origins: readonly string[]): boolean {
  return origins.length > 0 && origins.every((origin) => origin === `chrome-extension://${extensionId}`)
}

/**
 * A tab holds the web, and the pages of the extension that asks (what `chrome.tabs.create` already lets it do): nothing else, not even a blank page,
 * which the extension could not write into since it is given no window. A page of the extension is opened only when every document of the window is
 * the extension's (`origins`): the request does not say which frame made it, and a web page shown there, or framed there, must not reach inside the
 * extension. `gesture` says whether a click explains the opening, and uses it up: it is
 * asked last, so that a refused address costs no click.
 */
export function planExtensionOpen(request: { url: unknown; disposition?: unknown; extensionId: string; origins: () => readonly string[] }, gesture: () => boolean): ExtensionOpenPlan {
  const { url, extensionId } = request
  if (typeof url !== 'string' || !URL.canParse(url)) return { kind: 'deny', why: 'a window.open to no valid address' }
  const parsed = new URL(url)
  const web = url !== 'about:blank' && isPageOpenUrl(url)
  const own = isOwnPage(extensionId, parsed)
  if (!web && !own) return { kind: 'deny', why: `a window.open to ${schemeOf(url)}` }
  if (own && !askedByExtensionOnly(extensionId, request.origins())) return { kind: 'deny', why: 'a window.open to a page of the extension while another origin is in the window' }
  if (!gesture()) return { kind: 'deny', why: 'a window.open that no click explains' }
  return { kind: 'tab', url: parsed.href, active: request.disposition !== 'background-tab' }
}
