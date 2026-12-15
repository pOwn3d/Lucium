// The channel of the file library: the guard of the other channels, the request checked, then the window that asked lends its downloads.

import { mkdirSync } from 'node:fs'
import { shell, type WebContents } from 'electron'
import { EMPTY_LIBRARY, parseLibraryRequest, type LibraryReply } from '@shared/file-library'
import { Channel } from '@shared/ipc'
import { t } from '@shared/i18n'
import { currentPlatform } from '../platform'
import type { Browser } from './browser'
import { capturesFolder } from './capture'
import { handleFileLibrary } from './file-library'
import type { ScopedIpc } from './ipc-scope'

/** Shows the captures folder, made if it is not there yet: the button of the library and the right click on its button share it. Empty when it opened, else the system's reason. */
export function openCapturesFolder(): Promise<string> {
  mkdirSync(capturesFolder(), { recursive: true })
  return shell.openPath(capturesFolder())
}

export function registerFileLibraryIpc(ipcMain: ScopedIpc, guard: (sender: WebContents, channel: string) => boolean, browser: Browser): void {
  ipcMain.handle(Channel.fileLibrary, async (e, raw: unknown): Promise<LibraryReply> => {
    const request = guard(e.sender, Channel.fileLibrary) ? parseLibraryRequest(raw) : null
    if (!request) return { ok: false, message: t('feature.demande-invalide'), view: EMPTY_LIBRARY }
    return handleFileLibrary(request, {
      isPrivate: browser.isPrivate(),
      platform: currentPlatform().id,
      downloads: browser.snapshot().downloads,
      capturesFolder: capturesFolder(),
      openPath: (path) => shell.openPath(path),
      reveal: (path) => shell.showItemInFolder(path),
      openDownload: (id) => browser.openDownload(id),
      openCapturesFolder
    })
  })
}
