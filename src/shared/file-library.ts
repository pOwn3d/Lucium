// The file library: one read-only list of the downloads, the captures and the exports. It keeps nothing of its own: the rows are built on each
// request from what already exists (the downloads of this launch, the captures folder, the exports written since the launch).

import { foldAccents } from './fold'
import type { DownloadInfo } from './model'

export type LibraryKind = 'download' | 'capture' | 'export'
export const LIBRARY_KINDS: readonly LibraryKind[] = ['download', 'capture', 'export']

/** The rows one list holds at most (newest first); what is beyond is counted, not sent. */
export const LIBRARY_MAX = 500

export interface LibraryEntry {
  /** `kind:path`. The main process only acts on an id it finds again in its own list. */
  id: string
  kind: LibraryKind
  name: string
  /** The name of the folder the file is in. */
  folder: string
  /** Epoch milliseconds. */
  at: number
  /** Null when the size is not known (an export). */
  bytes: number | null
}

/** A file of the captures folder, as read on the disk. */
export interface CaptureFile {
  path: string
  at: number
  bytes: number
}

/** A file Lucium wrote where the user chose (a PDF, a page, bookmarks, data…), kept in memory until the application quits. */
export interface ExportRecord {
  path: string
  at: number
}

export interface LibrarySources {
  downloads: readonly DownloadInfo[]
  captures: readonly CaptureFile[]
  exports: readonly ExportRecord[]
  /** Files made from a private window or tab: none of them is ever listed. */
  privatePaths: ReadonlySet<string>
}

export const libraryId = (kind: LibraryKind, path: string): string => `${kind}:${path}`

/** The last part of a path, whichever separator it uses, and the name of the folder before it. */
function nameAndFolder(path: string): { name: string; folder: string } {
  const parts = path.split(/[\\/]/).filter((part) => part !== '')
  return { name: parts.at(-1) ?? path, folder: parts.at(-2) ?? '' }
}

const row = (kind: LibraryKind, path: string, at: number, bytes: number | null): LibraryEntry => ({ id: libraryId(kind, path), kind, ...nameAndFolder(path), at, bytes })

/**
 * The rows, newest first, one per file (the latest of what wrote it). A download is listed once it is complete and kept: one that is running has
 * its buttons in the downloads panel, one opened without being kept goes when the application quits, one of a private tab is never listed.
 */
export function libraryEntries(sources: LibrarySources): LibraryEntry[] {
  const found = [
    ...sources.downloads
      .filter((d) => d.state === 'completed' && d.temporary !== true)
      .map((d) => row('download', d.path, d.startedAt, d.totalBytes > 0 ? d.totalBytes : d.receivedBytes)),
    ...sources.captures.map((c) => row('capture', c.path, c.at, c.bytes)),
    ...sources.exports.map((e) => row('export', e.path, e.at, null))
  ]
  // One rule for the three kinds: a private file is hidden by its path, so that no other row can name it either.
  const hidden = new Set(sources.privatePaths)
  for (const d of sources.downloads) if (d.private === true) hidden.add(d.path)
  const byPath = new Map<string, LibraryEntry>()
  for (const entry of found.sort((a, b) => b.at - a.at)) {
    const path = entry.id.slice(entry.kind.length + 1)
    if (!hidden.has(path) && !byPath.has(path)) byPath.set(path, entry)
  }
  return [...byPath.values()]
}

/** The rows of one kind (or all) whose name holds every word of the query, whatever the case and the accents. */
export function filterLibrary(entries: readonly LibraryEntry[], kind: LibraryKind | 'all', query: string): LibraryEntry[] {
  const fold = (text: string) => foldAccents(text.toLowerCase())
  const words = fold(query).split(/\s+/).filter((word) => word !== '')
  return entries.filter((e) => (kind === 'all' || e.kind === kind) && words.every((word) => fold(e.name).includes(word)))
}

// ---------- the channel ----------

export type LibraryRequest = { action: 'list' } | { action: 'open' | 'reveal'; id: string } | { action: 'captures-folder' }

export interface LibraryView {
  entries: LibraryEntry[]
  /** Every file found, the rows beyond `LIBRARY_MAX` included. */
  total: number
  /** The captures folder exists and could not be read. */
  capturesUnreadable: boolean
}

export interface LibraryReply {
  ok: boolean
  /** What to say when the action could not be done. */
  message?: string
  view: LibraryView
}

export const EMPTY_LIBRARY: LibraryView = { entries: [], total: 0, capturesUnreadable: false }

/** The longest id the channel takes: a path and its kind. */
const ID_MAX = 4200

export function parseLibraryRequest(raw: unknown): LibraryRequest | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { action, id } = raw as { action?: unknown; id?: unknown }
  if (action === 'list' || action === 'captures-folder') return { action }
  if ((action === 'open' || action === 'reveal') && typeof id === 'string' && id.length > 0 && id.length <= ID_MAX) return { action, id }
  return null
}
