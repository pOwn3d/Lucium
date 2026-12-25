// The files that may be offered when a page asks for one (file-offer.ts): the downloads and captures finished during this launch, outside private
// windows and tabs, with what they were when they were finished. A file that is no longer the one that was noted (replaced, rewritten, a link put
// in its place) is not offered. Memory only; nothing is listed from the disk.

import { lstatSync } from 'node:fs'
import type { DownloadInfo } from '@shared/model'

export interface FileIdentity {
  dev: number
  ino: number
  size: number
  mtimeMs: number
}

export interface RecentFile {
  path: string
  /** When the download started or the capture was saved (ms). */
  at: number
  source: 'download' | 'capture'
  identity: FileIdentity
}

const CAPTURES_KEPT = 10
const DOWNLOADS_KEPT = 200

let captures: RecentFile[] = []
const downloads = new Map<string, RecentFile>()

/** What the file at `path` is now; null when it is gone or is not a plain file (a link would hand over whatever it points to). */
function identityOf(path: string): FileIdentity | null {
  try {
    const found = lstatSync(path)
    return found.isFile() ? { dev: found.dev, ino: found.ino, size: found.size, mtimeMs: found.mtimeMs } : null
  } catch {
    // Gone or unreadable is the answer: the file is not offered, and the sheet says so when it was.
    return null
  }
}

/** Nothing is at this path any more (moved or deleted). Another file or a link in its place is not "gone": it is simply not offered. */
function missing(path: string): boolean {
  try {
    lstatSync(path)
    return false
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT'
  }
}

export function unchanged(file: RecentFile): boolean {
  const now = identityOf(file.path)
  return now !== null && now.dev === file.identity.dev && now.ino === file.identity.ino && now.size === file.identity.size && now.mtimeMs === file.identity.mtimeMs
}

/** A capture Lucium has just saved, outside a private window or tab. */
export function rememberCapture(path: string, at = Date.now()): void {
  const identity = identityOf(path)
  if (!identity) return
  captures = [{ path, at, source: 'capture' as const, identity }, ...captures.filter((one) => one.path !== path)].slice(0, CAPTURES_KEPT)
}

/** A row of the downloads that changed: its file is noted the first time it is seen finished. */
export function rememberDownload(download: DownloadInfo): void {
  if (download.state !== 'completed' || download.private === true || download.temporary === true || downloads.has(download.id)) return
  const identity = identityOf(download.path)
  if (!identity) return
  downloads.set(download.id, { path: download.path, at: download.startedAt, source: 'download', identity })
  if (downloads.size > DOWNLOADS_KEPT) downloads.delete(downloads.keys().next().value!)
}

/**
 * Newest first: the captures, and the downloads still in the list (a row the person removed is not offered), each still the file that was noted,
 * or gone from its place (the sheet lists it greyed).
 */
export function recentFiles(rows: readonly DownloadInfo[]): Array<RecentFile & { gone: boolean }> {
  const listed = rows.flatMap((row) => downloads.get(row.id) ?? [])
  const seen = new Set<string>()
  return [...listed, ...captures]
    .sort((a, b) => b.at - a.at)
    .filter((file) => !seen.has(file.path) && seen.add(file.path))
    .flatMap((file): Array<RecentFile & { gone: boolean }> => (unchanged(file) ? [{ ...file, gone: false }] : missing(file.path) ? [{ ...file, gone: true }] : []))
}

/** For the tests: the lists of a new launch. */
export function forgetRecentFiles(): void {
  captures = []
  downloads.clear()
}
