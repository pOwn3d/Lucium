// « Enregistrer l'état » of the resource panel: the same rules as the other exports (history-export.ts). The one path written is the one chosen in
// the save dialog (proposed in Downloads), nothing is sent anywhere, and nothing runs before the click. The outcome is said by a toast of the
// window: the dialog takes the focus, which closes the panel that asked.

import { writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { app, dialog, type BrowserWindow } from 'electron'
import { t } from '@shared/i18n'
import { resourceSnapshotName, resourceSnapshotText, type ResourceSnapshotInput } from '@shared/resource-snapshot'
import { writeFailureReason } from '../importers/read-error'
import { noteExport } from './file-library'

export interface ResourceSnapshotTarget extends Omit<ResourceSnapshotInput, 'takenAt' | 'version' | 'platform'> {
  win: BrowserWindow
  toast(message: string): void
}

export async function saveResourceSnapshot(target: ResourceSnapshotTarget): Promise<void> {
  const takenAt = new Date()
  const text = resourceSnapshotText({ ...target, takenAt, version: app.getVersion(), platform: process.platform })
  const saved = await dialog.showSaveDialog(target.win, {
    title: t('resources.enregistrer-etat'),
    message: t('resources.enregistrer-etat-detail'),
    defaultPath: join(app.getPath('downloads'), resourceSnapshotName(takenAt)),
    filters: [{ name: 'JSON', extensions: ['json'] }]
  })
  // Giving up writes nothing and says nothing.
  if (saved.canceled || !saved.filePath) return
  try {
    await writeFile(saved.filePath, text, 'utf8')
    noteExport(saved.filePath)
  } catch (error) {
    console.error(`[resources] cannot write ${saved.filePath}:`, error)
    target.toast(t('signets.enregistrement-impossible-dans', { file: basename(saved.filePath), reason: writeFailureReason(error) }))
    return
  }
  target.toast(t('export-data.enregistre-dans', { path: saved.filePath }))
}
