// "Exporter l'historique…": the pages visited in the profile of the window, as a CSV file. Same rules as the bookmarks export (bookmarks-export.ts):
// the one path written is the one the user chose in the save dialog, the file is written only after that choice and in place (no temporary file
// beside it), nothing is sent anywhere, and a private window exports nothing and opens no dialog. The text comes from shared/history-csv.ts.

import { writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { dialog, type BrowserWindow } from 'electron'
import { historyCsv } from '@shared/history-csv'
import type { HistoryEntry } from '@shared/model'
import { t } from '@shared/i18n'
import { writeFailureReason } from '../importers/read-error'

// Functions, not constants: the language of the process is set after this module is loaded.
export const privateHistoryExportMessage = (): string => t('history-export.l-export-de-l-historique-n-est-pas-disponible')
export const nothingToExportHistoryMessage = (): string => t('history-export.rien-a-exporter-l-historique-est-vide')

export interface HistoryExportTarget {
  win: BrowserWindow
  isPrivate: boolean
  /** Read only once the window is known not to be private, and after nothing else could refuse. */
  entries: () => HistoryEntry[]
}

export interface HistoryExportOutcome {
  /** The file written; null when nothing was (the person gave up, or `message` says why). An empty message is a person who gave up. */
  path: string | null
  message: string
}

export async function exportHistory(target: HistoryExportTarget): Promise<HistoryExportOutcome> {
  if (target.isPrivate) return { path: null, message: privateHistoryExportMessage() }
  const entries = target.entries()
  if (entries.length === 0) return { path: null, message: nothingToExportHistoryMessage() }
  const saved = await dialog.showSaveDialog(target.win, {
    title: t('history-export.dialogue-titre'),
    message: t('history-export.dialogue-message'),
    defaultPath: 'lucium-historique.csv',
    filters: [{ name: t('history-export.fichier-csv'), extensions: ['csv'] }]
  })
  // Giving up writes nothing and says nothing.
  if (saved.canceled || !saved.filePath) return { path: null, message: '' }
  try {
    await writeFile(saved.filePath, historyCsv(entries), 'utf8')
  } catch (error) {
    // The log names the file, never what is in it.
    console.error(`[history] cannot write ${saved.filePath}:`, error)
    return { path: null, message: t('signets.enregistrement-impossible-dans', { file: basename(saved.filePath), reason: writeFailureReason(error) }) }
  }
  return { path: saved.filePath, message: t('history-export.enregistre-dans', { path: saved.filePath }) }
}
