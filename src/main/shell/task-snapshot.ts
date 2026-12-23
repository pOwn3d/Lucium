// « Enregistrer un relevé » of the task manager (planche TG01): one click writes, in Downloads, what the browser uses and the domains of the open
// tabs. Never a title nor a whole address. The page of the task manager gives no path: it is proposed here, or picked by the person in the dialog
// of the system, and « reveal » shows the file that was written here and no other.

import { writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { app, dialog, shell, type BrowserWindow } from 'electron'
import { resourceSnapshotName, resourceSnapshotText, type ResourceSnapshotInput } from '@shared/resource-snapshot'
import type { TaskSnapshotResult } from '@shared/ipc'
import { writeFailureReason } from '../importers/read-error'
import { noteExport } from './file-library'

export type TaskSnapshotFacts = Omit<ResourceSnapshotInput, 'takenAt' | 'version' | 'platform'>

/** The folder cannot be written to at all, whatever the file. */
const NO_ACCESS = new Set(['EACCES', 'EPERM', 'ENOENT', 'ENOTDIR', 'EROFS'])

export class TaskSnapshot {
  private written: string | null = null
  private saving = false

  /** One save at a time: a second click before the answer writes no second file, and is answered like a dialog given up (nothing changes on screen). */
  async save(win: BrowserWindow | null, facts: () => TaskSnapshotFacts, choose: boolean): Promise<TaskSnapshotResult> {
    if (this.saving) {
      console.warn('[task manager] the statement was not saved: a save is already running')
      return { status: 'cancelled' }
    }
    this.saving = true
    return this.write(win, facts, choose).finally(() => (this.saving = false))
  }

  private async write(win: BrowserWindow | null, facts: () => TaskSnapshotFacts, choose: boolean): Promise<TaskSnapshotResult> {
    const downloads = app.getPath('downloads')
    let folder = downloads
    if (choose) {
      const options = { properties: ['openDirectory' as const, 'createDirectory' as const], defaultPath: downloads }
      const picked = await (win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options))
      if (picked.canceled || !picked.filePaths[0]) return { status: 'cancelled' }
      folder = picked.filePaths[0]
    }
    const takenAt = new Date()
    const text = resourceSnapshotText({ ...facts(), takenAt, version: app.getVersion(), platform: process.platform })
    const where = folder === downloads ? { inDownloads: true as const } : { folder: basename(folder) }
    try {
      const path = await writeNew(folder, takenAt, text)
      this.written = path
      noteExport(path)
      return { status: 'saved', file: basename(path), ...where }
    } catch (error) {
      console.error(`[task manager] the statement could not be written in ${folder}:`, error)
      const code = (error as NodeJS.ErrnoException).code ?? ''
      return { status: 'failed', ...where, ...(NO_ACCESS.has(code) ? {} : { reason: writeFailureReason(error) }) }
    }
  }

  reveal(): void {
    if (this.written) shell.showItemInFolder(this.written)
  }
}

/** Never over a file that is there: a second statement of the same minute gets a number. Returns the path written. */
export async function writeNew(folder: string, takenAt: Date, text: string): Promise<string> {
  for (let n = 1; ; n++) {
    const path = join(folder, resourceSnapshotName(takenAt, n))
    try {
      await writeFile(path, text, { encoding: 'utf8', flag: 'wx' })
      return path
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || n >= 20) throw error
    }
  }
}
