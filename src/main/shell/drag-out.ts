// A file dragged out of Lucium: a finished download, onto a page, the desktop or a mail. The interface only names the download by its id; the
// path comes from the list of its own window, and the file is read again here, because what is at that place may have changed since it arrived.

import { lstatSync } from 'node:fs'
import type { DownloadInfo } from '@shared/model'

export type DragVerdict =
  | { ok: true; download: DownloadInfo }
  | { ok: false; why: 'unknown' | 'unfinished' }
  | { ok: false; why: 'missing' | 'not-a-file'; download: DownloadInfo }

/**
 * Whether the download `id` of this list can be handed to another application. A link is refused and not followed: put at the place of the
 * file, it would hand whatever it points to, to the page it is dropped on.
 */
export function draggableDownload(downloads: readonly DownloadInfo[], id: unknown): DragVerdict {
  const download = typeof id === 'string' ? downloads.find((d) => d.id === id) : undefined
  if (!download) return { ok: false, why: 'unknown' }
  if (download.state !== 'completed') return { ok: false, why: 'unfinished' }
  try {
    return lstatSync(download.path).isFile() ? { ok: true, download } : { ok: false, why: 'not-a-file', download }
  } catch {
    // Gone, or no longer readable: either way there is nothing to hand over, and the person is told so.
    return { ok: false, why: 'missing', download }
  }
}
