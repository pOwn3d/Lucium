// The boxes of the system that hang on a window. On macOS a question, a save box or a choice of file given a window is a sheet of that window, and macOS takes no
// window that carries one into full screen: it ignores the request and says nothing. Electron 45 has by then noted that the window is on its way (NativeWindowMac::
// SetFullScreen) and waits for an end that never comes: the page is told it is in full screen in a window that is not, neither Escape nor `exitFullscreen()` brings it
// back, and the window ignores every later request. So a page waits for the box to close (electron-engine-permissions.ts). The other systems have no sheet: nothing waits.

/** What is asked of a window (a BrowserWindow of Electron). */
export interface SheetWindow {
  on(event: 'sheet-begin' | 'sheet-end', listener: () => void): unknown
  once(event: 'closed', listener: () => void): unknown
  removeListener(event: 'sheet-end' | 'closed', listener: () => void): unknown
}

const sheets = new WeakMap<object, number>()

/** Counts the sheets of every window made from now on: called before the first one is made, since Electron says when a sheet comes and goes but not whether one is there. */
export function watchSheets(app: { on(event: 'browser-window-created', listener: (event: unknown, window: SheetWindow) => void): unknown }): void {
  app.on('browser-window-created', (_event, window) => {
    window.on('sheet-begin', () => void sheets.set(window, (sheets.get(window) ?? 0) + 1))
    window.on('sheet-end', () => void sheets.set(window, Math.max(0, (sheets.get(window) ?? 0) - 1)))
  })
}

export const hasSheet = (window: object): boolean => (sheets.get(window) ?? 0) > 0

/** Calls `go` with true: at once when nothing hangs on the window, else when the last sheet is gone. With false when the window closes first. */
export function onceWithoutSheet(window: SheetWindow, go: (free: boolean) => void): void {
  if (!hasSheet(window)) return go(true)
  let waiting = true
  const settle = (free: boolean): void => {
    if (!waiting) return
    waiting = false
    window.removeListener('sheet-end', ended)
    window.removeListener('closed', closed)
    go(free)
  }
  const closed = (): void => settle(false)
  // Another box can have been waiting behind the one that went: it is on the window by the next turn.
  const ended = (): void => void setTimeout(() => {
    if (!hasSheet(window)) settle(true)
  }, 0)
  window.on('sheet-end', ended)
  window.once('closed', closed)
}
