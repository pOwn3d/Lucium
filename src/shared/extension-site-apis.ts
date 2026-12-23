// What an extension may ask about a site, as pure rules: `chrome.contentSettings.javascript` and `chrome.pageCapture.saveAsMHTML`. Both end
// in a question to the person (src/main/shell/extension-site-apis.ts); these say what is a request that can be asked at all.

import { isRecord } from './record'
import { javascriptHostOf } from './site-javascript'

/** The biggest copy of a page handed to an extension, in bytes: it crosses to the extension in one message. */
export const PAGE_CAPTURE_MAX = 32 * 1024 * 1024

export type JavascriptChange = { ok: true; host: string; off: boolean } | { ok: false; error: string }

const refused = (error: string): JavascriptChange => ({ ok: false, error })

/**
 * `contentSettings.javascript.set`. Lucium's switch is one host, on or off, so only a pattern that names exactly one host can be asked about:
 * a wildcard would change sites the question could not name.
 */
export function javascriptChange(details: unknown): JavascriptChange {
  if (!isRecord(details)) return refused('Invalid details.')
  if (details['setting'] !== 'allow' && details['setting'] !== 'block') return refused("The setting must be 'allow' or 'block'.")
  const secondary = details['secondaryPattern']
  if ((secondary !== undefined && secondary !== '<all_urls>') || details['resourceIdentifier'] !== undefined) return refused('Lucium has no secondary pattern or resource for this setting.')
  if (details['scope'] !== undefined && details['scope'] !== 'regular') return refused("Lucium: Only the 'regular' scope exists in Lucium.")
  const pattern = details['primaryPattern']
  const match = typeof pattern === 'string' && pattern.length <= 2048 ? /^(?:\*|https?):\/\/([^/*?#@\s]+)\/\*$/.exec(pattern) : null
  const host = match ? javascriptHostOf(`https://${match[1]}/`) : null
  if (host === null) return refused('Lucium changes this setting for one site at a time: the pattern must be like "https://example.com/*".')
  return { ok: true, host, off: details['setting'] === 'block' }
}
