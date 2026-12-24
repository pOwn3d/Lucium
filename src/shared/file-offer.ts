// The recent downloads and captures offered when a page asks for a file (setting `offerRecentFiles`, off by default). The preload
// (src/preload/file-offer.ts) holds the field and says so; the window shows its own sheet (main/shell/file-offer.ts, renderer/FileOfferSheet.tsx)
// and the chosen file is put in the field (main/engine/file-chooser.ts). No runtime import: the preload is built with everything this file reaches.

export const FILE_OFFER = {
  /** Sent by the preload for every eligible click, with the `accept` of the field and whether it takes several files. */
  wanted: 'lucium:file-offer:wanted',
  /** The functions of the preload's isolated world: open the system's chooser for the held field, or tell it nothing was chosen. */
  reopen: '__luciumReopenFileField',
  cancel: '__luciumCancelFileField'
} as const

/** The rows of the sheet, at most. */
export const OFFERED_FILES = 6

/**
 * Nothing of the sheet answers before this long after it opened: the second click of a double click made on the page, or a key already on its way,
 * must not choose a file.
 */
export const OFFER_ARM_MS = 500

/** A row of the sheet. It names no path: the window keeps them, and the interface answers with `key`. */
export interface FileOfferRow {
  key: number
  name: string
  /** When the download started or the capture was taken (ms). */
  at: number
  source: 'download' | 'capture'
  /** A picture: the sheet asks for its thumbnail. */
  image: boolean
  /** Moved or deleted since it was noted: listed, greyed, and never chosen. */
  gone?: boolean
}

/** What the interface answers. */
export type FileOfferAnswer = { id: string; action: 'attach'; keys: number[] } | { id: string; action: 'browse' } | { id: string; action: 'cancel' }

/** What the window answers back: the sheet is gone (`done`), it was asked too soon, or some files are no longer where they were. */
export type FileOfferReply = { ok: true } | { ok: false; reason: 'refused' | 'early' } | { ok: false; reason: 'gone'; keys: number[] }

/** An answer of the interface, checked; null when it is not one. */
export function parseFileOfferAnswer(raw: unknown): FileOfferAnswer | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { id, action, keys } = raw as Record<string, unknown>
  if (typeof id !== 'string' || id.length === 0 || id.length > 64) return null
  if (action === 'browse' || action === 'cancel') return { id, action }
  if (action !== 'attach' || !Array.isArray(keys) || keys.length === 0 || keys.length > OFFERED_FILES) return null
  if (!keys.every((key): key is number => Number.isInteger(key) && key >= 0 && key < OFFERED_FILES) || new Set(keys).size !== keys.length) return null
  return { id, action, keys: [...keys] }
}

/** The world of Electron's preloads under context isolation (documented with `webFrame.executeJavaScriptInIsolatedWorld`). */
export const PRELOAD_WORLD = 999

/** A page writes `accept`: nothing longer than this is read. */
const ACCEPT_MAX = 1000

const TYPES: Readonly<Record<string, string>> = {
  pdf: 'application/pdf', zip: 'application/zip', json: 'application/json',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', heic: 'image/heic', avif: 'image/avif',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg',
  txt: 'text/plain', csv: 'text/csv', html: 'text/html', md: 'text/markdown',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet'
}

/**
 * Whether a file passes the `accept` of a field, as the system's chooser would filter it: extensions, `image/*` and exact types; no
 * `accept` takes everything. The type is the file's extension's when known, else what the server announced.
 */
export function acceptsFile(accept: unknown, filename: string, announced?: string): boolean {
  const tokens = (typeof accept === 'string' ? accept.slice(0, ACCEPT_MAX) : '').toLowerCase().split(',').map((token) => token.trim()).filter(Boolean)
  if (tokens.length === 0) return true
  const name = filename.toLowerCase()
  const extension = name.slice(name.lastIndexOf('.') + 1)
  const type = TYPES[extension] ?? announced?.toLowerCase().split(';')[0]?.trim() ?? ''
  return tokens.some((token) => {
    // The last extension only: a longer suffix would let a page probe the names of the files (« .client-x.pdf » and a cancel).
    if (token.startsWith('.')) return token.slice(token.lastIndexOf('.') + 1) === extension
    if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1))
    return type === token
  })
}

const NAME_MAX = 48
const NAME_TAIL = 18

/** A file name for a row: cut in the middle when long, so that its beginning and its extension stay. */
export function middleCut(filename: string): string {
  const chars = [...filename]
  return chars.length <= NAME_MAX ? filename : `${chars.slice(0, NAME_MAX - NAME_TAIL - 1).join('')}…${chars.slice(-NAME_TAIL).join('')}`
}

/** How old a row is: minutes, then hours within the day, « hier », then the date (the sheet writes the words). */
export type FileOfferAge = { unit: 'now' | 'yesterday' | 'date' } | { unit: 'minutes' | 'hours'; count: number }

export function fileOfferAge(at: number, now: number): FileOfferAge {
  const minutes = Math.max(0, Math.floor((now - at) / 60_000))
  if (minutes < 1) return { unit: 'now' }
  if (minutes < 60) return { unit: 'minutes', count: minutes }
  const today = new Date(now)
  if (new Date(at).toDateString() === today.toDateString()) return { unit: 'hours', count: Math.floor(minutes / 60) }
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  return { unit: new Date(at).toDateString() === yesterday.toDateString() ? 'yesterday' : 'date' }
}

export type FileFamily = 'pdf' | 'image' | 'photo' | 'archive' | 'document' | 'other'

const FAMILIES: ReadonlyArray<readonly [FileFamily, readonly string[]]> = [
  ['pdf', ['pdf']],
  ['photo', ['jpg', 'jpeg', 'heic']],
  ['image', ['png', 'gif', 'webp', 'svg', 'avif']],
  ['archive', ['zip', 'gz', 'tgz', 'rar', '7z', 'tar', 'dmg']],
  ['document', ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'txt', 'md', 'csv', 'rtf']]
]

/** The box that stands for a file with no thumbnail: its extension, four letters at most, and the family that colours it. */
export function fileBadge(filename: string): { label: string; family: FileFamily } {
  const dot = filename.lastIndexOf('.')
  const extension = dot > 0 ? filename.slice(dot + 1).toLowerCase() : ''
  return { label: [...extension].slice(0, 4).join('').toUpperCase(), family: FAMILIES.find(([, extensions]) => extensions.includes(extension))?.[0] ?? 'other' }
}
