// What the application does when its windows are gone or hidden. Pure: main/index.ts hands in what it reads
// from Electron and does what these rules answer.

/**
 * What closing the last window does. macOS keeps the application running with no window, as its other applications do (⌘Q quits it); everywhere else
 * the application quits.
 */
export function lastWindowClosedStep(platform: string): 'keep-running' | 'quit' {
  return platform === 'darwin' ? 'keep-running' : 'quit'
}

/**
 * What closing the main window (the close button, ⇧⌘W / Ctrl+Shift+W, an extension) does. The main window holds what the whole session runs on (the
 * hooks of the engine, the downloads, the menus, the way back of the mini windows): on macOS, where the application outlives its windows, it is put
 * away (hidden, its pages dropped, the other windows closed with it as before) and comes back from the Dock, ⌘N, a link of another application or a
 * menu entry. Destroying it left a record the menus and the Dock kept using ("Object has been destroyed" at each click). On the other systems closing
 * it takes the other windows and the application with it, so it is a quit: `quit` holds the close and asks the application to quit, which puts the
 * question of "Avertir avant de quitter" (and the one about downloads) while the windows are still there to come back to. Asked once they are gone,
 * "Cancel" would leave a process with no window. Once the quit is decided, it closes for real everywhere.
 */
export function mainCloseStep(platform: string, quitting: boolean): 'put-away' | 'quit' | 'close' {
  if (quitting) return 'close'
  return lastWindowClosedStep(platform) === 'keep-running' ? 'put-away' : 'quit'
}

/** What the application knows of one of its windows. */
export interface WindowFacts {
  destroyed: boolean
  visible: boolean
  minimized: boolean
}

/**
 * What a click on the icon of the Dock does (the `activate` event, which also fires at launch). `nothing`: a window is on screen already. `open-window`:
 * every window was closed, the last one cannot be shown again, so a new one opens. `show-last`: the windows are minimized or hidden, the last one comes back.
 */
export function dockClickStep(windows: readonly WindowFacts[]): 'nothing' | 'open-window' | 'show-last' {
  if (windows.some((win) => !win.destroyed && win.visible && !win.minimized)) return 'nothing'
  if (windows.every((win) => win.destroyed)) return 'open-window'
  return 'show-last'
}

/** A window as the Dock click sees it: what the application knows of it, and the id that finds it again (the id of its record). */
export interface DockWindowFacts extends WindowFacts {
  id: string
}

/** What a click on the icon of the Dock does to the windows: `open` a new one (every window is gone), or `raise` these ones, in this order. */
export interface DockClickPlan {
  open: boolean
  raise: string[]
}

/**
 * What a click on the icon of the Dock does (macOS only: the Dock does not exist elsewhere). Every window that is not destroyed comes back to the front,
 * whether it sat behind another application, was minimized or was hidden, as the Dock of other applications does; the last used one is raised last, so that
 * it ends on top and keeps the keyboard focus. The event also fires at launch: the windows are on screen already then and raising them changes nothing, and
 * a new window opens only when none is left, as `dockClickStep` says. A locked window comes back too: the lock screen covers it, it shows nothing more.
 */
export function dockClickPlan(platform: string, windows: readonly DockWindowFacts[], lastUsedId: string, raiseAll = true): DockClickPlan {
  if (platform !== 'darwin') return { open: false, raise: [] }
  if (dockClickStep(windows) === 'open-window') return { open: true, raise: [] }
  const alive = windows.filter((win) => !win.destroyed)
  // The setting `raiseAllWindows` off: the Dock brings back the last used window only, as before.
  if (!raiseAll) return { open: false, raise: alive.filter((win) => win.id === lastUsedId).map((win) => win.id) }
  const rest = alive.filter((win) => win.id !== lastUsedId)
  const last = alive.filter((win) => win.id === lastUsedId)
  return { open: false, raise: [...rest, ...last].map((win) => win.id) }
}

/**
 * What switching to the application does to its windows (macOS, the `did-become-active` event: ⌘⇥, a click in a window, the Dock). Every window that is on
 * screen comes forward, so that the windows of Lucium appear together as those of the other applications do; the window that has the focus (or, with none,
 * the last one of the list) goes last, so that it stays on top. Only what is already shown moves: the switcher does not restore a minimized window (the Dock click
 * does, `dockClickPlan`), nor show a hidden or destroyed one, and a locked window is not unveiled (its lock screen covers it as before). The plan never gives
 * the focus away: whoever has it keeps it.
 */
export function activationPlan(platform: string, windows: readonly DockWindowFacts[], focusedId: string | null, raiseAll = true): string[] {
  if (platform !== 'darwin' || !raiseAll) return []
  const shown = windows.filter((win) => !win.destroyed && win.visible && !win.minimized)
  return [...shown.filter((win) => win.id !== focusedId), ...shown.filter((win) => win.id === focusedId)].map((win) => win.id)
}
