// « Enregistrer un relevé » of the resource panel. A click writes the file in Downloads at once: a dialog would take the focus and close the panel,
// which is where the outcome is said. « Choisir un autre dossier… », offered when Downloads cannot be written, opens the save dialog and says the
// outcome by a toast. Nothing is sent anywhere, and nothing runs before the click.

import { writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { app, dialog, shell, type BrowserWindow } from 'electron'
import { t } from '@shared/i18n'
import { resourceSnapshotName, resourceSnapshotText, type ResourceSnapshotInput } from '@shared/resource-snapshot'
import { writeFailureReason } from '../importers/read-error'
import { noteExport } from './file-library'

export interface ResourceSnapshotTarget extends Omit<ResourceSnapshotInput, 'takenAt' | 'version' | 'platform'> {
  win: BrowserWindow
  toast(message: string): void
}

/** The path written, or null: nothing written (the person gave up, or the write failed, which is logged). */
export async function saveResourceSnapshot(target: ResourceSnapshotTarget, elsewhere: boolean): Promise<string | null> {
  const takenAt = new Date()
  const text = resourceSnapshotText({ ...target, takenAt, version: app.getVersion(), platform: process.platform })
  let path = join(app.getPath('downloads'), resourceSnapshotName(takenAt))
  if (elsewhere) {
    const saved = await dialog.showSaveDialog(target.win, {
      title: t('resources.enregistrer-etat'),
      message: t('resources.enregistrer-etat-detail'),
      defaultPath: path,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    // Giving up writes nothing and says nothing.
    if (saved.canceled || !saved.filePath) return null
    path = saved.filePath
  }
  try {
    await writeFile(path, text, 'utf8')
    noteExport(path)
  } catch (error) {
    console.error(`[resources] cannot write ${path}:`, error)
    if (elsewhere) target.toast(t('signets.enregistrement-impossible-dans', { file: basename(path), reason: writeFailureReason(error) }))
    return null
  }
  if (elsewhere) target.toast(t('export-data.enregistre-dans', { path }))
  return path
}

export function revealResourceSnapshot(path: string): void {
  shell.showItemInFolder(path)
}
