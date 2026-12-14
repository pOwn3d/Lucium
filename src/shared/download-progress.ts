import type { DownloadInfo } from './model'

/** What the Dock or taskbar icon shows: a share between 0 and 1, a bar without a measure, or no bar (`null`). */
export interface DownloadProgress {
  fraction: number | 'indeterminate' | null
}

/**
 * One bar for every running download that is not private. A paused download is still `progressing`: it counts and keeps the bar.
 * One unknown size (`totalBytes` <= 0) makes the whole bar indeterminate: a share of the others alone would be false.
 */
export function downloadProgress(downloads: readonly DownloadInfo[]): DownloadProgress {
  const running = downloads.filter((d) => d.state === 'progressing' && d.private !== true)
  if (running.length === 0) return { fraction: null }
  if (running.some((d) => d.totalBytes <= 0)) return { fraction: 'indeterminate' }
  let received = 0
  let total = 0
  for (const download of running) {
    received += download.receivedBytes
    total += download.totalBytes
  }
  // A server may send more than it announced, and Electron reads a value above 1 as indeterminate.
  return { fraction: Math.min(1, received / total) }
}

/** The value `BrowserWindow.setProgressBar` takes: below 0 removes the bar, above 1 makes it indeterminate (not drawn on Linux). */
export function progressBarValue({ fraction }: DownloadProgress): number {
  if (fraction === null) return -1
  return fraction === 'indeterminate' ? 2 : fraction
}
