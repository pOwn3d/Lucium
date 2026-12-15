/** The most bytes of a request's body `chrome.webRequest.onBeforeRequest` hands to an extension: past it the extension is told so, and gets none. */
export const REQUEST_BODY_MAX = 256 * 1024

/** A part of an upload as the browser engine tells it (the fields of Electron's `UploadData` that matter here). */
export interface UploadPart {
  bytes?: Uint8Array
  file?: string
  blobUUID?: string
}

/**
 * `details.requestBody` of the extension platform, as far as Lucium fills it: the form (`formData`) when the body is one, else the raw parts, or an error. As on the
 * platform, an extension is given one or the other, never both.
 */
export interface RequestBody {
  error?: string
  raw?: Array<{ bytes?: ArrayBuffer; file?: string }>
  formData?: Record<string, string[]>
}

const fileName = (path: string): string => path.split(/[\\/]/).pop() ?? ''

/** What `encodeURIComponent`, `URLSearchParams` and the form of a page leave unescaped, with the `%` and `+` of the escapes and the `=` and `&` of the pairs: nothing else is in an encoded form. */
const URL_ENCODED = /^[A-Za-z0-9\-_.!~*'()%+=&]+$/

/** One name or value of an urlencoded form, decoded; null when it holds a `%` that is no escape or bytes that are not UTF-8. */
function decodeUrlEncoded(piece: string): string | null {
  if (/%(?![0-9A-Fa-f]{2})/.test(piece)) return null
  const spaced = piece.replace(/\+/g, ' ')
  const bytes: number[] = []
  for (let at = 0; at < spaced.length; at++) {
    if (spaced[at] === '%') {
      bytes.push(Number.parseInt(spaced.slice(at + 1, at + 3), 16))
      at += 2
    } else bytes.push(spaced.charCodeAt(at))
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes))
  } catch {
    // Not UTF-8: the platform reads no form from it either, so the extension gets the raw bytes (the caller falls back to them).
    return null
  }
}

/**
 * Reads `application/x-www-form-urlencoded` text. The engine does not tell the content type at this point (the headers of the request come later), so the
 * body is told by its look: only the characters an encoder leaves, and every pair written `name=value` with one `=`. JSON or plain text fails one of these.
 * Null when it is not a form, or a malformed one, as the platform gives no form then.
 */
function readUrlEncoded(text: string): Record<string, string[]> | null {
  if (!URL_ENCODED.test(text)) return null
  const fields = new Map<string, string[]>()
  for (const pair of text.split('&')) {
    if (pair === '') continue
    const cut = pair.split('=')
    if (cut.length !== 2 || cut[0] === '') return null
    const name = decodeUrlEncoded(cut[0] as string)
    const value = decodeUrlEncoded(cut[1] as string)
    if (name === null || value === null) return null
    fields.set(name, [...(fields.get(name) ?? []), value])
  }
  return fields.size === 0 ? null : Object.fromEntries(fields)
}

/** The parameters of a `Content-Disposition` header (`form-data; name="x"; filename="y"`), their keys in lower case. */
function dispositionOf(header: string): { type: string; params: Map<string, string> } {
  const type = (header.split(';')[0] ?? '').trim().toLowerCase()
  const params = new Map<string, string>()
  for (const match of header.matchAll(/;\s*([A-Za-z*-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]*))/g)) params.set((match[1] as string).toLowerCase(), (match[2] ?? match[3] ?? '').trim())
  return { type, params }
}

/**
 * Reads `multipart/form-data`. The text starts with its own delimiter, which tells the boundary. A file field gives its file name and nothing of its content: the
 * path of a file on this machine is never handed over. Null when it is not a form, when it is cut short (no closing delimiter), or when a part names no field.
 */
function readMultipart(text: string): Record<string, string[]> | null {
  const start = /^--([0-9A-Za-z'()+_,./:=?-]{1,70})\r\n/.exec(text)
  if (!start) return null
  const sections = `\r\n${text}`.split(`\r\n--${start[1]}`)
  const fields = new Map<string, string[]>()
  let closed = false
  for (const section of sections.slice(1)) {
    if (section.startsWith('--')) {
      closed = true
      break
    }
    if (!section.startsWith('\r\n')) return null
    const end = section.indexOf('\r\n\r\n')
    if (end < 0) return null
    const header = section
      .slice(2, end)
      .split('\r\n')
      .find((line) => /^content-disposition\s*:/i.test(line))
    if (header === undefined) return null
    const { type, params } = dispositionOf(header.slice(header.indexOf(':') + 1))
    const name = params.get('name')
    if (type !== 'form-data' || name === undefined) return null
    const filename = params.get('filename')
    const value = filename !== undefined ? fileName(filename) : section.slice(end + 4)
    fields.set(name, [...(fields.get(name) ?? []), value])
  }
  return closed && fields.size > 0 ? Object.fromEntries(fields) : null
}

/**
 * The form a body holds, when it is one of the two the platform reads (`application/x-www-form-urlencoded` and `multipart/form-data`). Called with a body already
 * within `REQUEST_BODY_MAX`. The content of a file or of a blob is not among the bytes the engine hands over for a multipart body, which loses nothing: only the name of
 * a file field is told.
 */
function formDataOf(parts: readonly UploadPart[]): Record<string, string[]> | null {
  const sent = parts.flatMap((part) => (part.bytes ? [part.bytes] : []))
  const joined = new Uint8Array(sent.reduce((size, bytes) => size + bytes.byteLength, 0))
  let at = 0
  for (const bytes of sent) {
    joined.set(bytes, at)
    at += bytes.byteLength
  }
  const text = new TextDecoder().decode(joined)
  const multipart = readMultipart(text)
  if (multipart) return multipart
  // An urlencoded form holds no file: a part that is not bytes means the body is something else.
  return sent.length === parts.length ? readUrlEncoded(text) : null
}

/**
 * What an extension that asked for `requestBody` is told of the upload of a request, bounded. A form is decoded into `formData`; anything else is handed over as the
 * raw bytes, copied (the engine's buffers are not the extension's); a file is named by its own name and not by its path (the path is on this machine and says who the
 * person is), and what cannot be read here (a blob) is left out.
 */
export function requestBodyOf(parts: readonly UploadPart[] | undefined): RequestBody | undefined {
  if (!parts || parts.length === 0) return undefined
  let total = 0
  for (const part of parts) total += part.bytes?.byteLength ?? 0
  if (total > REQUEST_BODY_MAX) return { error: 'The body of the request is too large to be handed over.' }
  const form = total > 0 ? formDataOf(parts) : null
  if (form) return { formData: form }
  const raw: NonNullable<RequestBody['raw']> = []
  for (const part of parts) {
    if (part.bytes) raw.push({ bytes: part.bytes.slice().buffer as ArrayBuffer })
    else if (typeof part.file === 'string' && part.file !== '') raw.push({ file: fileName(part.file) })
  }
  return { raw }
}
