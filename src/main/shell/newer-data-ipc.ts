// « Afficher la copie » of the sheet « Ces données viennent de Lucium {version} » (renderer/NewerDataSheet.tsx, design handoff § 14).
// The message carries nothing: the main process shows the copy it made itself (persistence-notices.ts), and only while that sheet is the panel on screen in
// the window the message comes from. A window that sends it with no such sheet, or a page that cannot even reach the channel, makes nothing open.
// Registered for each window with the window's own scoped IPC and guard (see registerIpc).

import { shell, type WebContents } from 'electron'
import { Channel } from '@shared/ipc'
import type { OverlayRequest } from '@shared/ipc'
import { revealNewerDataCopy } from '../persistence-notices'
import type { ScopedIpc } from './ipc-scope'

export function registerNewerDataIpc(
  ipcMain: ScopedIpc,
  guard: (sender: WebContents, channel: string) => boolean,
  browser: { currentPanel(): OverlayRequest['panel'] | null },
  reveal: (path: string) => void = (path) => shell.showItemInFolder(path)
): void {
  ipcMain.on(Channel.revealNewerDataCopy, (e) => {
    if (!guard(e.sender, Channel.revealNewerDataCopy)) return
    if (!revealNewerDataCopy(browser.currentPanel() === 'newerdata', reveal)) console.warn('[persistence] the copy of a more recent version was asked for, and none is shown')
  })
}
