// A new private window comes to the front with the keyboard (SPEC § 20.6): it opens with the command bar, as ⌘T does, and one left behind the main window
// is a defect, the person types into a window they cannot see.

/** The part of a window this needs: what Electron's `BrowserWindow` has. */
export interface FrontableWindow {
  isDestroyed(): boolean
  isMinimized(): boolean
  restore(): void
  show(): void
  moveTop(): void
  focus(): void
}

/** Shows `win` over the others and gives it the focus; false (and nothing done) for a window that is gone. */
export function bringToFront(win: FrontableWindow): boolean {
  if (win.isDestroyed()) return false
  if (win.isMinimized()) win.restore()
  win.show()
  win.moveTop()
  win.focus()
  return true
}
