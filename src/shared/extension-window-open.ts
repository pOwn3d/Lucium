// What a `window.open` (or a `target=_blank` link) made in a window of an extension is answered with: the popup of its icon, or the background page
// of a Manifest V2 one. Those are not tabs, so the rules of a page (electron-page.ts) do not reach them, and without an answer Electron makes a bare
// window of its own: no address bar, none of the guards. No window is ever made: a tab, or nothing.

import { isPageOpenUrl, schemeOf } from './external-links'

export type ExtensionOpenPlan = { kind: 'tab'; url: string; active: boolean } | { kind: 'deny'; why: string }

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
  const own = extensionId !== '' && parsed.protocol === 'chrome-extension:' && parsed.host === extensionId
  if (!web && !own) return { kind: 'deny', why: `a window.open to ${schemeOf(url)}` }
  if (own && !askedByExtensionOnly(extensionId, request.origins())) return { kind: 'deny', why: 'a window.open to a page of the extension while another origin is in the window' }
  if (!gesture()) return { kind: 'deny', why: 'a window.open that no click explains' }
  return { kind: 'tab', url: parsed.href, active: request.disposition !== 'background-tab' }
}
