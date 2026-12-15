import { dialog, type BrowserWindow } from 'electron'
import type { OverlayRequest } from '@shared/ipc'
import type { BackupListing } from '@shared/session-backups'
import { noticeDialog, onPersistenceNotice, rememberNewerDataCopy, type PersistenceNotice } from '../persistence-notices'

/** When the newest automatic copy of the session was made, from the listing of the copies (newest first, see SessionBackups.list); null without one. */
export function newestCopyAt(listing: Pick<BackupListing, 'entries'>): number | null {
  return listing.entries[0]?.createdAt ?? null
}

/** What the sheet « Ces données viennent de Lucium {version} » needs of the window: to wait until the layer of the panels can draw it, and to open it. */
export interface NewerDataSheetHost {
  /** Calls `show` once the layer of the panels has drawn its first page (shell/launch-sheets.ts `scheduleLaunchSheet`). */
  whenReady(show: () => void): void
  /** Opens the sheet; false when the window did not show it (the application is locked, or the panel was refused): the notice is then told in a dialog, as it always was. */
  open(request: OverlayRequest): boolean
}

/**
 * Shows a dialog for every file that could not be read or written (see persistence-notices.ts), those of the start-up included.
 * Call it once the first window exists; answers the function that stops it. `newestCopy` says when the newest automatic copy of the session was made, for the dialog of a state that could not be read.
 * With `sheet`, the state of a more recent version that was read, and copied before anything is written, is told in the sheet of the design handoff (§ 14) instead of a dialog:
 * the dialog stays for every other notice, and for that one too when no sheet can be given or the window does not show it.
 */
export function announcePersistenceNotices(win: BrowserWindow, newestCopy: () => number | null, sheet?: NewerDataSheetHost): () => void {
  const showDialog = (notice: PersistenceNotice): void => {
    // A window gone (the quit) asks nothing.
    if (win.isDestroyed()) return
    const options = { type: 'warning' as const, ...noticeDialog(notice, newestCopy()) }
    // A sheet on a hidden window (the main window put away on macOS) is never seen: the box stands alone then.
    const shown = win.isVisible() ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options)
    void shown.catch((error: unknown) => console.error('[persistence] cannot show the notice:', error))
  }
  return onPersistenceNotice((notice) => {
    if (win.isDestroyed()) return
    if (notice.kind === 'older-version' && sheet) {
      rememberNewerDataCopy(notice.copy)
      sheet.whenReady(() => {
        if (!sheet.open({ panel: 'newerdata', writer: notice.writer, running: notice.running })) showDialog(notice)
      })
      return
    }
    showDialog(notice)
  })
}
