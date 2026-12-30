// Which page or surface has the keyboard. On macOS the page of a hidden tab, taken out of its window, still says it is focused (Electron only checks that
// its window is the key one when it has a window), and Electron answers with the first contents that says so: Edit › Undo could then act on a tab nobody
// sees. So on macOS only what is in a window, and the developer tools of what is in a window, can be the answer.

import { BaseWindow, BrowserWindow, webContents, type View, type WebContents } from 'electron'

type Placed = Pick<View, 'children'> & { webContents?: WebContents }

/** The contents of a view and of every view inside it. A view whose contents are gone has none. */
function contentsIn(view: Placed): WebContents[] {
  return [...(view.webContents ? [view.webContents] : []), ...view.children.flatMap((child) => contentsIn(child as Placed))]
}

/** What a window shows: its own contents (a BaseWindow has none) and those of its views. */
function contentsOf(win: BaseWindow & { webContents?: WebContents }): WebContents[] {
  if (win.isDestroyed()) return []
  return [...(win.webContents ? [win.webContents] : []), ...contentsIn(win.contentView)].filter((contents) => !contents.isDestroyed())
}

/**
 * The contents that have the keyboard in the window in front (the floating window of a document Picture-in-Picture is a BaseWindow), or in its developer
 * tools: docked ones are in no view of the window. With no window in front, the keyboard may be in tools opened in a window of their own.
 * Null otherwise on macOS; Windows and Linux, where a page out of its window loses the focus, keep what Electron says.
 */
export function focusedContents(platform: NodeJS.Platform = process.platform): WebContents | null {
  const front = BrowserWindow.getFocusedWindow() ?? BaseWindow.getFocusedWindow()
  const shown = front ? contentsOf(front) : BaseWindow.getAllWindows().flatMap(contentsOf)
  const tools = shown.flatMap((contents) => contents.devToolsWebContents ?? [])
  const found = [...(front ? shown : []), ...tools].find((contents) => !contents.isDestroyed() && contents.isFocused())
  return found ?? (platform === 'darwin' ? null : webContents.getFocusedWebContents())
}
