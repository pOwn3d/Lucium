// What the downloads ask of the system, behind one seam: the save box, the box that chooses an application, opening a file, the
// application it is opened with. The engine test (smoke-downloads2.ts) puts its own in place and answers without a dialog, as the
// Markdown export does (see markdown-export.ts).

import { shortenFileName } from '@shared/file-name'
import { app, dialog, shell, type BrowserWindow, type NativeImage, type WebContents } from 'electron'
import { DEFAULT_APP_ICON } from '@shared/icons'
import { loadIcon } from './app-icon'
import { join } from 'node:path'
import type { ExecutableRequest, SaveRequest } from '../engine/types'
import { applicationRefusal, openWithApplication, type OpenWithOutcome } from './open-with'
import type { PlatformId } from '@shared/platform'
import { currentPlatform } from '../platform'
import { t } from '@shared/i18n'
import { assertTestRun } from '../test-seam'

export interface DownloadUi {
  /** The system's save box, at the folder of the profile and with the clean name; null when the user gave up. */
  chooseSave(win: BrowserWindow | null, request: SaveRequest): Promise<string | null>
  /** The warning before a file that can run is saved: true to save it. The first button, « Annuler », is the default and the one Escape presses. */
  confirmExecutable(win: BrowserWindow | null, request: ExecutableRequest): Promise<boolean>
  /** Asked on Linux before a file that can run is opened from the list. */
  confirmOpen(win: BrowserWindow | null, filename: string): Promise<boolean>
  /** Asked before a site saves several files that no click asked for. */
  confirmMultiple(win: BrowserWindow | null, host: string): Promise<boolean>
  /** The box that chooses an application (where the system keeps them); null when the user gave up. */
  chooseApplication(win: BrowserWindow | null, fileName: string): Promise<string | null>
  /** The system's own way of opening a file: '' when it worked, else the reason. */
  openFile(path: string): Promise<string>
  openWith(app: string, file: string, mimeType?: string): Promise<OpenWithOutcome>
  /** Why an application may not be started on this system, or null. */
  applicationRefusal(app: string): string | null
  /** The picture that follows the pointer while the file is dragged: the system's own for this file. Never empty (macOS refuses to start a drag with one). */
  dragIcon(path: string): Promise<NativeImage>
  /** Starts the system's drag of a file from a view of the window; the engine test records it instead. */
  startDrag(source: WebContents, file: string, icon: NativeImage): void
}

/** Where the box that chooses an application starts, and what it lets through. */
export function applicationPicker(platform: PlatformId, programFiles = process.env['ProgramFiles']): { defaultPath: string; extension: string } {
  if (platform === 'win32') return { defaultPath: programFiles || 'C:\\Program Files', extension: 'exe' }
  if (platform === 'linux') return { defaultPath: '/usr/share/applications', extension: 'desktop' }
  return { defaultPath: '/Applications', extension: 'app' }
}

/** A question with « cancel » as its default answer. */
async function askToGoOn(win: BrowserWindow | null, message: string, detail: string, go: string): Promise<boolean> {
  const options = { type: 'warning' as const, message, detail, buttons: [go, t('confirm-box.annuler')], defaultId: 1, cancelId: 1 }
  const answer = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options)
  return answer.response === 0
}

const realUi: DownloadUi = {
  async chooseSave(win, request) {
    const options = { get title() { return t('download-ui.enregistrer-sous') }, defaultPath: join(request.folder, request.filename), message: request.url.slice(0, 200) }
    const saved = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    return saved.canceled || !saved.filePath ? null : saved.filePath
  },
  async confirmExecutable(win, request) {
    const options = {
      type: 'warning' as const,
      message: t('download-ui.enregistrer-ce-fichier'),
      detail: t('download-ui.fichier-executable-message', { filename: shortenFileName(request.filename, 120), host: request.host || '?' }),
      buttons: [t('download-ui.enregistrer'), t('confirm-box.annuler')],
      defaultId: 1,
      cancelId: 1
    }
    const answer = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options)
    return answer.response === 0
  },
  async confirmOpen(win, filename) {
    return askToGoOn(win, t('download-ui.ouvrir-ce-fichier'), t('download-ui.ouvrir-executable-message', { filename: shortenFileName(filename, 120) }), t('download-ui.ouvrir'))
  },
  async confirmMultiple(win, host) {
    return askToGoOn(win, t('download-ui.plusieurs-fichiers'), t('download-ui.plusieurs-fichiers-message', { host: host || '?' }), t('download-ui.autoriser'))
  },
  async chooseApplication(win, fileName) {
    const picker = applicationPicker(currentPlatform().id)
    const options = {
      get title() { return t('download-ui.choisir-une-application') },
      message: t('download-ui.choisissez-l-application-qui-ouvre-filename', { filename: fileName }),
      defaultPath: picker.defaultPath,
      buttonLabel: t('download-ui.ouvrir'),
      properties: ['openFile' as const],
      filters: [{ name: t('download-ui.applications'), extensions: [picker.extension] }]
    }
    const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return picked.canceled ? null : (picked.filePaths[0] ?? null)
  },
  openFile: (path) => shell.openPath(path),
  openWith: (app, file, mimeType) => openWithApplication(app, file, mimeType),
  applicationRefusal: (app) => applicationRefusal(app),
  async dragIcon(path) {
    try {
      const icon = await app.getFileIcon(path)
      if (!icon.isEmpty()) return icon
    } catch (error) {
      console.warn(`[downloads] no system icon to drag ${path} with:`, error)
    }
    return loadIcon(DEFAULT_APP_ICON, 32)
  },
  startDrag: (source, file, icon) => source.startDrag({ file, icon })
}

let ui: DownloadUi = realUi

export const downloadUi = (): DownloadUi => ui

/** Replaces some of the system calls (engine test only); returns what puts the real ones back. */
export function setDownloadUi(replacement: Partial<DownloadUi>): () => void {
  assertTestRun('setDownloadUi')
  ui = { ...realUi, ...replacement }
  return () => {
    ui = realUi
  }
}
