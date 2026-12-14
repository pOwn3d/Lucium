// Which main documents the JSON viewer (json-view-engine.ts) looks at: told from the headers of the answer, which is all the hook of the answers has
// (the body is never read there), or from the address of a local file. Pure: a table of cases in json-document.test.ts.
//
// The viewer is laid over a page only when this says the page may be JSON, and the engine then checks the page itself (the one Chromium makes for a text,
// a text that starts with `{` or `[`, that scans as JSON): a wrong guess here costs a look at a page, never a change to it.

/** `json`: the server says it is JSON. `maybe`: a plain text or an unnamed type from an address that ends like a JSON file: the page decides. */
export type JsonDocumentKind = 'json' | 'maybe'

/** The addresses that name a JSON file, whatever the type the server gave it. */
const JSON_FILE = /\.(?:json|geojson|jsonld)$/i

/** The path of an address, without its query and its fragment (a string cut, not a parse: this runs for a page that may be nothing at all). */
function pathOf(address: string): string {
  const cut = address.search(/[?#]/)
  return cut === -1 ? address : address.slice(0, cut)
}

/** Whether an address ends like a JSON file. */
export function namesJsonFile(address: string): boolean {
  return JSON_FILE.test(pathOf(address))
}

/** A JSON file opened from the disk: no answer, so no header; the address and the page decide. */
export function jsonFileUrl(address: string): boolean {
  return address.startsWith('file:') && namesJsonFile(address)
}

/** The media types that are JSON: `application/json`, `text/json`, and every `+json` (`ld+json`, `problem+json`, `vnd.api+json`, `geo+json`…). */
function isJsonType(type: string): boolean {
  return type === 'application/json' || type === 'text/json' || (type.endsWith('+json') && type.indexOf('/') > 0)
}

/**
 * What the main document of an answer is, for the viewer: null for a page that is not JSON (the usual case, told by one look at the type), for a
 * download (`Content-Disposition: attachment`) and for a status that carries no document (a redirect, no content).
 */
export function jsonDocumentKind(answer: { url: string; statusCode?: number; responseHeaders?: Readonly<Record<string, string | readonly string[]>> | undefined }): JsonDocumentKind | null {
  const status = answer.statusCode
  if (status !== undefined && ((status >= 300 && status < 400) || status === 204 || status === 205)) return null
  let type: string | null = null
  let download = false
  for (const name in answer.responseHeaders) {
    // Two names only, told by their length first: nothing else of the headers is looked at.
    if (name.length === 12 && type === null && name.toLowerCase() === 'content-type') {
      const value = answer.responseHeaders[name]
      const first = typeof value === 'string' ? value : value?.[0]
      type = typeof first === 'string' ? (first.split(';', 1)[0] ?? '').trim().toLowerCase() : ''
    } else if (name.length === 19 && name.toLowerCase() === 'content-disposition') {
      const value = answer.responseHeaders[name]
      const first = typeof value === 'string' ? value : value?.[0]
      download = typeof first === 'string' && /^\s*attachment\b/i.test(first)
    }
  }
  if (download) return null
  if (type !== null && isJsonType(type)) return 'json'
  if ((type === null || type === '' || type === 'text/plain') && namesJsonFile(answer.url)) return 'maybe'
  return null
}

/** What the address of a document is called, for the label of its tree: the last part of its path, decoded, or nothing. */
export function documentName(address: string): string {
  const path = URL.canParse(address) ? new URL(address).pathname : pathOf(address)
  const last = path.split('/').filter(Boolean).pop() ?? ''
  try {
    return decodeURIComponent(last).slice(0, 80)
  } catch (error) {
    console.warn('[json-view] an address that cannot be decoded gives no name to its page:', error instanceof Error ? error.message : error)
    return ''
  }
}
