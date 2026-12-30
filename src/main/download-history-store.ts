// The finished downloads across a relaunch: `downloads.json` in the data folder, next to state.json but never part of it, so that it is neither
// copied into the session backups, the exports or the synchronisation. It holds what the list shows and nothing more (the rules:
// shared/download-history.ts): a row taken off the list leaves it, and so does what an erasure of the history takes. A file that cannot be read is
// logged and written over: a copy set aside would keep names the person can no longer erase.

import { existsSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { keptDownloads, readKeptDownloads, type KeptDownload } from '@shared/download-history'
import type { DownloadInfo } from '@shared/model'
import { isHeld, readJsonBounded, writeFileAtomic } from './persist'

/** How long after a change the file is written: « Effacer la liste » takes the rows one by one. */
export const DOWNLOAD_HISTORY_SAVE_DELAY_MS = 500
/** Far above what a full list weighs: a larger file is not one of ours. */
const FILE_MAX_BYTES = 4 * 1024 * 1024

export class DownloadHistoryStore {
  private rows: readonly KeptDownload[] = []
  private written = ''
  /** The list was given since the launch: before that, `flush` would write an empty one over the file. */
  private given = false
  private timer: ReturnType<typeof setTimeout> | null = null

  /** `path` null: nothing is read nor written (a test, before the application gave it a file). */
  constructor(private readonly path: string | null) {}

  /** The rows of the last run, at most `max`. */
  read(max: number): DownloadInfo[] {
    if (this.path === null || isHeld(this.path) || !existsSync(this.path)) return []
    try {
      const raw = (readJsonBounded(this.path, FILE_MAX_BYTES) as { downloads?: unknown } | null)?.downloads
      if (!Array.isArray(raw)) throw new Error('not a list of downloads')
      return readKeptDownloads(raw, isAbsolute, max)
    } catch (error) {
      console.warn(`[downloads] ${this.path} cannot be read; the list starts empty:`, (error as Error).message)
      return []
    }
  }

  /** The list as it is now. `now` true writes it at once: an erasure does not wait. */
  save(list: readonly DownloadInfo[], records: (profileId: string) => boolean, now = false): void {
    if (this.path === null) return
    this.rows = keptDownloads(list, records)
    this.given = true
    if (now) return this.flush()
    if (this.timer !== null || this.text() === this.written) return
    this.timer = setTimeout(() => this.flush(), DOWNLOAD_HISTORY_SAVE_DELAY_MS)
    // A timer must not keep the application alive at quit: `flush` is called there.
    this.timer.unref()
  }

  private text(): string {
    return JSON.stringify({ version: 1, downloads: this.rows })
  }

  /** Writes now what is waiting to be written. A failure is logged; the next change tries again. */
  flush(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    const text = this.text()
    if (this.path === null || !this.given || text === this.written) return
    // No file is made for a list that never held anything.
    if (this.rows.length === 0 && this.written === '' && !existsSync(this.path)) return
    try {
      writeFileAtomic(this.path, text)
      this.written = text
    } catch (error) {
      console.error(`[downloads] cannot write ${this.path}:`, error)
    }
  }
}

let service = new DownloadHistoryStore(null)

/** The kept downloads of the application (nothing until `initDownloadHistory` gave them a file). */
export const downloadHistory = (): DownloadHistoryStore => service

export function initDownloadHistory(path: string | null): DownloadHistoryStore {
  service = new DownloadHistoryStore(path)
  return service
}
