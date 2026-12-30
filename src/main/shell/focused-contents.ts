// Which page or surface has the keyboard. On macOS the page of a hidden tab, taken out of its window, still says it is focused, and Electron answers with
// the first contents that says so, in an order of its own: Edit › Undo could then act on a tab nobody sees. The window in front is asked first.

import { BrowserWindow, webContents, type View, type WebContents } from 'electron'

type Placed = Pick<View, 'children'> & { webContents?: WebContents }

/** The contents of a view and of every view inside it. A view whose contents are gone has none. */
function contentsIn(view: Placed): WebContents[] {
  return [...(view.webContents ? [view.webContents] : []), ...view.children.flatMap((child) => contentsIn(child as Placed))]
}

/** The contents that have the keyboard: the ones of the window in front, else what Electron says (docked developer tools are in no view of the window). */
export function focusedContents(): WebContents | null {
  const win = BrowserWindow.getFocusedWindow()
  const shown = win && !win.isDestroyed() ? [win.webContents, ...contentsIn(win.contentView)] : []
  return shown.find((contents) => !contents.isDestroyed() && contents.isFocused()) ?? webContents.getFocusedWebContents()
}
