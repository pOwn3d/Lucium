// The finished downloads the list keeps from one launch to the next (UX-10). Pure: which rows are kept, how a line of the file is read back,
// and which rows an erasure of the history takes. A row of a private window or tab, a file opened without being kept and a profile that keeps
// no history leave nothing. The address is kept as its host and path alone: what follows « ? » is often a pass to the file.

import type { ClosedPagesScope } from './closed-history'
import { isOnSite } from './closed-history'
import { displayAddress } from './download-resume'
import { visitLabel } from './history-days'
import type { DownloadInfo } from './model'

/** The longest text of a row read back; nothing Lucium writes is longer. */
const TEXT_MAX = 4096

/** One line of the file. */
export type KeptDownload = Pick<DownloadInfo, 'filename' | 'path' | 'url' | 'totalBytes' | 'startedAt' | 'mimeType' | 'unmarked'> & { profileId: string }

/** The rows the file holds: finished, asked for in a normal window, of a profile whose history is kept. */
export function keptDownloads(rows: readonly DownloadInfo[], records: (profileId: string) => boolean): KeptDownload[] {
  return rows.flatMap((row): KeptDownload[] => {
    if (row.state !== 'completed' || row.private === true || row.temporary === true || row.profileId === undefined || !records(row.profileId)) return []
    return [
      {
        profileId: row.profileId,
        filename: row.filename,
        path: row.path,
        url: displayAddress(row.url),
        totalBytes: row.totalBytes > 0 ? row.totalBytes : row.receivedBytes,
        startedAt: row.startedAt,
        ...(row.mimeType !== undefined ? { mimeType: row.mimeType } : {}),
        ...(row.unmarked === true ? { unmarked: true } : {})
      }
    ]
  })
}

const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= TEXT_MAX
const count = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

/** The rows of a file, each checked: a line that is not one of ours is left out. `isPath` says whether a text is a whole path on this system. */
export function readKeptDownloads(raw: unknown, isPath: (path: string) => boolean, max: number): DownloadInfo[] {
  const rows: DownloadInfo[] = []
  for (const item of Array.isArray(raw) ? raw : []) {
    if (rows.length >= max) break
    const { profileId, filename, path, url, totalBytes, startedAt, mimeType, unmarked } = (item ?? {}) as Partial<Record<keyof KeptDownload, unknown>>
    if (!text(profileId) || !text(filename) || !text(path) || !isPath(path) || !count(totalBytes) || !count(startedAt)) continue
    rows.push({
      // Never an id of this launch (`dl-…`, `rs-…`): the engine counts them again from one.
      id: `kept-${rows.length + 1}`,
      kept: true,
      profileId,
      filename,
      path,
      url: typeof url === 'string' ? displayAddress(url) : '',
      state: 'completed',
      receivedBytes: totalBytes,
      totalBytes,
      startedAt,
      ...(text(mimeType) ? { mimeType } : {}),
      ...(unmarked === true ? { unmarked: true } : {})
    })
  }
  return rows
}

/** What an erasure of the history takes from the list. A download that still runs, or that waits to be resumed, is not a trace: it stays. */
export type DownloadErasure = ClosedPagesScope | { profileId: string; from: number; to: number }

export function downloadsAfterForgetting(rows: readonly DownloadInfo[], what: DownloadErasure): readonly DownloadInfo[] {
  const goes = (row: DownloadInfo): boolean => {
    if ((row.state !== 'completed' && row.state !== 'cancelled') || row.profileId !== what.profileId) return false
    if ('from' in what) return row.startedAt >= what.from && row.startedAt < what.to
    return what.site === undefined || isOnSite(row.url, what.site)
  }
  const left = rows.filter((row) => !goes(row))
  return left.length === rows.length ? rows : left
}

/** Where a file of an earlier launch came from and when (« exemple.fr · hier »); '' for a download of this launch, which the person has just seen. */
export function keptOrigin(row: Pick<DownloadInfo, 'kept' | 'url' | 'startedAt'>, now: number): string {
  if (row.kept !== true) return ''
  return [URL.canParse(row.url) ? new URL(row.url).host.replace(/^www\./, '') : '', visitLabel(row.startedAt, now)].filter(Boolean).join(' · ')
}
