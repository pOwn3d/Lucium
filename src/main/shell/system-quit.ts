// A quit the system asks for (SIGTERM from `kill` or a service manager, SIGINT and SIGHUP from a terminal, the Mac shutting down, restarting or logging
// the user out) is not ⌘Q: nobody is there to answer "Quitter Lucium ?", and a window of that question open on a shutdown keeps the Mac from
// shutting down (macOS ends by showing "Lucium empêche l'arrêt"). This module tells the rest of the application that the system is the one asking,
// saves what must survive, and makes sure the process ends: after SYSTEM_QUIT_DEADLINE_MS it is ended whatever holds the quit (a stuck window, an erasure).
// Windows asks differently: `watchSessionEnd`, at the end of this file.
// Only Node's signal and timer types are used here: Electron's `powerMonitor`, `app` and windows are handed in.

import { SYSTEM_QUIT_DEADLINE_MS } from '@shared/quit-decision'

/** The signals that mean "end now" for a program the system or its user wants gone. */
export const QUIT_SIGNALS = ['SIGTERM', 'SIGINT', 'SIGHUP'] as const

export interface SystemQuitDeps {
  /** `process`: its signal handlers replace Chromium's, which would call `app.quit()` and wait for the question. */
  proc: { on(signal: NodeJS.Signals, listener: () => void): unknown; off(signal: NodeJS.Signals, listener: () => void): unknown }
  /** `powerMonitor`: its `shutdown` event is the Mac's (and Linux's) announcement of a shutdown, a restart or a logout. */
  power: { on(event: 'shutdown', listener: () => void): unknown; off(event: 'shutdown', listener: () => void): unknown }
  /** Saves what is kept in memory (state, history, page index, downloads) and asks the application to quit. */
  quit: () => void
  /** Ends the process at once (`app.exit`), after saving again: the quit did not finish in time or could not start. */
  exit: () => void
  /** Says what happened (the log): a signal that arrived tells the user nothing, a quit that had to be forced is what is worth a line. */
  log?: (line: string) => void
}

/** What a quit writes before the process ends: the state, the history, the index of the pages, the records of the downloads in progress, the hosts held to strict transport security. */
export interface QuitSaves {
  store: { flush(): void }
  history: { flush(): void }
  /** A failed write is logged there and does not throw (page-index.ts): the saves that follow run and the process still ends. */
  pageIndex: { flush(): void }
  engine: { flushDownloadResume(): void; flushStrictTransport(): void }
}

/** Writes what is kept in memory: the state, the history, the index of the pages, the records of the downloads in progress, then the hosts held to strict transport security. */
export function saveBeforeQuit({ store, history, pageIndex, engine }: QuitSaves): void {
  store.flush()
  history.flush()
  // `before-quit` writes it too, but a page may be indexed after that, and the forced exit emits no event.
  pageIndex.flush()
  engine.flushDownloadResume()
  engine.flushStrictTransport()
}

/**
 * The `quit` and `exit` of the watcher in the application: both save the same, then ask the application to quit, or end the process.
 * `app.exit` emits no `will-quit`, where the copy of the session "À la fermeture" is made: `copyOnExit` makes it before the process ends,
 * after the saves (what matters most is written first). A copy that fails is said in the journal and never keeps the process alive.
 */
export function quitAndExit(saves: QuitSaves, app: { quit(): void; exit(code: number): void }, copyOnExit: () => void = () => {}): Pick<SystemQuitDeps, 'quit' | 'exit'> {
  return {
    quit: () => {
      saveBeforeQuit(saves)
      app.quit()
    },
    exit: () => {
      saveBeforeQuit(saves)
      try {
        copyOnExit()
      } catch (error) {
        console.error('[quit] the copy of the session could not be made before the forced exit:', error instanceof Error ? error.message : error)
      }
      app.exit(0)
    }
  }
}

export class SystemQuit {
  private asked = false
  private deadline: NodeJS.Timeout | null = null
  private readonly onSignal = new Map<NodeJS.Signals, () => void>()
  private readonly onShutdown = () => this.request('the system is shutting down')

  constructor(private readonly deps: SystemQuitDeps) {}

  /** Whether the system has asked to quit: the quit that follows must not wait for any answer. */
  isActive(): boolean {
    return this.asked
  }

  /** Starts listening. Called once; a second call does nothing. */
  start(): void {
    if (this.onSignal.size > 0) return
    for (const signal of QUIT_SIGNALS) {
      const listener = () => this.request(signal)
      this.onSignal.set(signal, listener)
      this.deps.proc.on(signal, listener)
    }
    this.deps.power.on('shutdown', this.onShutdown)
  }

  /** Lets go of the signals and of the power event (the engine test and the tests do not keep the process listening). */
  stop(): void {
    for (const [signal, listener] of this.onSignal) this.deps.proc.off(signal, listener)
    this.onSignal.clear()
    this.deps.power.off('shutdown', this.onShutdown)
    if (this.deadline) clearTimeout(this.deadline)
    this.deadline = null
  }

  /** The system asks to quit. The first request saves, quits and arms the deadline; the next ones (a second `kill`) only say so. */
  request(reason: string): void {
    if (this.asked) {
      this.deps.log?.(`[quit] asked again by the system (${reason}); the quit is already under way`)
      return
    }
    this.asked = true
    this.deps.log?.(`[quit] asked by the system (${reason}): no question, the state is saved`)
    this.deadline = setTimeout(() => this.force('the quit did not finish'), SYSTEM_QUIT_DEADLINE_MS)
    this.deadline.unref()
    try {
      this.deps.quit()
    } catch (error) {
      // The application ends all the same: a shutdown must not wait for a quit that cannot start.
      this.force(`the quit could not start: ${String((error as Error).message ?? error)}`)
    }
  }

  private force(why: string): void {
    if (this.deadline) clearTimeout(this.deadline)
    this.deadline = null
    this.deps.log?.(`[quit] ending the process now: ${why}`)
    this.deps.exit()
  }
}

/** A window as the end of a Windows session reaches it: `session-end` is an event of the windows, none of `app` nor of `powerMonitor`. */
export interface SessionEndWindow {
  on(event: 'session-end', listener: () => void): unknown
}

/**
 * The end of a Windows session (shutdown, restart, logout): Electron emits no `before-quit`, no `will-quit` and no `shutdown` of `powerMonitor`
 * there, only `session-end` on every window, and the system ends the process as soon as the listeners return. So `save` writes within the call,
 * once for all the windows, and neither holds the shutdown (`query-session-end` is left alone) nor asks the application to quit.
 * The windows made later are listened to as well: the main one may be gone while another still keeps the application running.
 */
export function watchSessionEnd(app: { on(event: 'browser-window-created', listener: (event: unknown, window: SessionEndWindow) => void): unknown }, mainWindow: SessionEndWindow, save: () => void): void {
  let saved = false
  const listen = (window: SessionEndWindow): void => {
    window.on('session-end', () => {
      if (saved) return
      saved = true
      save()
    })
  }
  listen(mainWindow)
  app.on('browser-window-created', (_event, window) => listen(window))
}
