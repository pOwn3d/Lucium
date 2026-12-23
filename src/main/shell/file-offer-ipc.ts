// IPC of the sheet of recent files (file-offer.ts, renderer/FileOfferSheet.tsx): what the person did in it, and the thumbnail of a picture row.
// Registered for each window with the window's own scoped IPC and guard (see registerIpc). The path of a file never crosses it.

import { nativeImage, type WebContents } from 'electron'
import { Channel } from '@shared/ipc'
import type { FileOfferReply } from '@shared/file-offer'
import type { Browser } from './browser'
import type { ScopedIpc } from './ipc-scope'

export function registerFileOfferIpc(ipcMain: ScopedIpc, guard: (sender: WebContents, channel: string) => boolean, browser: Browser): void {
  ipcMain.handle(Channel.fileOfferAnswer, (e, raw: unknown): FileOfferReply => {
    if (!guard(e.sender, Channel.fileOfferAnswer)) return { ok: false, reason: 'refused' }
    return browser.fileOffers().answer(raw)
  })

  ipcMain.handle(Channel.fileOfferThumbnail, async (e, id: unknown, key: unknown): Promise<string | null> => {
    if (!guard(e.sender, Channel.fileOfferThumbnail)) return null
    const path = browser.fileOffers().picturePath(id, key)
    if (path === null) return null
    try {
      return (await nativeImage.createThumbnailFromPath(path, { width: 64, height: 64 })).toDataURL()
    } catch (error) {
      // Linux has no system thumbnails, and a picture may be damaged: the row keeps its icon.
      console.warn('[file-offer] no thumbnail:', error instanceof Error ? error.message : String(error))
      return null
    }
  })
}
