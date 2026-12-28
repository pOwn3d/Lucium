// The quit of the application, as main() (index.ts) installs it once its windows exist: the watch of a quit the system asks for, the last
// writes of `will-quit`, the question of "Avertir avant de quitter" and the erasure "à la fermeture de Lucium" on `before-quit`. The order of the
// handlers is the order they run in, and it matters: the erasure does nothing while the question holds the quit (`event.defaultPrevented`), and
// the writes of `will-quit` come after every other `will-quit` handler of main(), so this is installed after them. The end of a Windows session
// emits none of these events: what they write is written on `session-end`.

import type { App, Dialog } from 'electron'
import { UNSENT_PAGES_MIN, quitClearStep, quitDialogHost, quitLosesData, quitQuestion, quitStep, unsentPagesQuestion } from '@shared/quit-decision'
import { askSheetOf, type AskSheetAnswer, type AskSheetContent } from '@shared/ask-sheet'
import { windowTabCount } from '@shared/window-close'
import { quitClearPending } from '@shared/site-clear'
import { t } from '@shared/i18n'
import { SystemQuit, quitAndExit, saveBeforeQuit, watchSessionEnd, type SessionEndWindow, type SystemQuitDeps } from './system-quit'
import { finishQuitClear, markQuitClear } from './quit-clear'
import type { StateStore } from '../store'
import type { WindowManager } from './windows'
import type { Browser } from './browser'
import { drawnMenus } from './drawn-menu'

/** How long quitting waits for the erasure of the sites "à la fermeture de Lucium". */
export const QUIT_CLEAR_TIMEOUT_MS = 8000

export interface QuitFlowDeps {
  app: Pick<App, 'on' | 'quit' | 'exit' | 'focus'>
  /** The system Lucium runs on (`process.platform` when not given). */
  platform?: NodeJS.Platform
  dialog: Pick<Dialog, 'showMessageBox'>
  proc: SystemQuitDeps['proc']
  power: SystemQuitDeps['power']
  store: Pick<StateStore, 'get' | 'flush' | 'dispatch'>
  history: { flush(): void }
  pageIndex: { flush(): void }
  engine: { flushDownloadResume(): void; flushStrictTransport(): void }
  windowManager: Pick<WindowManager, 'list' | 'privateWindows' | 'focused' | 'markQuitting'>
  browser: Pick<Browser, 'clearSitesOnQuit'>
  smoke: boolean
  /** The marker of an erasure under way (shell/quit-clear.ts): main() replays one the last quit cut short. */
  quitClearMarker: string
  /** The window main() made: where the end of a Windows session is heard, with the windows made later. */
  mainWindow: SessionEndWindow
  /** What `before-quit` (windows.json, while the windows are remembered) and `will-quit` (scroll positions) write elsewhere: the end of a Windows session has neither. */
  saveWindows(): void
  saveScrollPositions(): void
  /** Makes the copy of the session "À la fermeture" (shell/backups.ts): for the ends that skip the `will-quit` it is made on. */
  copyOnExit(): void
  /** Removes the sign of a clean exit (shell/clean-exit.ts): the run ends the way it is meant to, by `will-quit`, by the forced exit that saves first, or by the end of a Windows session. */
  markCleanExit(): void
  /** Whether the quit goes ahead without the question: main() keeps it, as the last window closed confirms it too. */
  confirmed(): boolean
  confirm(): void
  /** « Relancer Lucium » (shell/software-rendering.ts): the restart that follows a click, and what it is told of the question below. */
  restart?: { pending(): boolean; question(step: 'shown' | 'go' | 'cancelled'): void }
  /** The question drawn by Lucium in the window `hostId` (Browser.askSheet). Null when that window cannot show it: the box of the system asks then. */
  askSheet?(hostId: string, content: AskSheetContent): Promise<AskSheetAnswer> | null
  /** The hosts of the open pages with input not sent (Browser.unsentSites). Null when there is nothing to ask. */
  unsentPages?(): Promise<string[]> | null
}

/**
 * "Installer et relancer" (autoUpdater.quitAndInstall, shell/app-update.ts): Electron emits `before-quit-for-update`, closes every window, and only
 * then quits, so `before-quit` comes after the windows are gone. Nothing may hold that quit: the question of "Avertir avant de quitter" (and the one
 * about downloads in progress) is answered, and the windows are marked as closing for the quit, so that the question before closing a window of
 * several tabs is not asked and the memory of the windows keeps them. The state is written now, before the windows close. Electron emits the event
 * again once the windows are closed: doing it twice changes nothing. The erasure of the sites "à la fermeture de Lucium" still runs on `before-quit`
 * (8 s at most), then quits.
 */
export function prepareQuitForUpdate(deps: Pick<QuitFlowDeps, 'store' | 'history' | 'engine' | 'windowManager' | 'confirm'>): void {
  deps.confirm()
  deps.windowManager.markQuitting()
  deps.store.flush()
  deps.history.flush()
  deps.engine.flushDownloadResume()
  deps.engine.flushStrictTransport()
}

/** Installs the quit; answers the watch of a quit the system asks for. */
export function installQuitFlow(deps: QuitFlowDeps): SystemQuit {
  const { app, dialog, store, history, pageIndex, engine, windowManager, browser, smoke, quitClearMarker } = deps
  // The copy of the session for an end that has no will-quit. One that fails is said and holds nothing back.
  const copyBeforeEnd = (): void => {
    try {
      deps.copyOnExit()
    } catch (error) {
      console.error('[quit] the copy of the session could not be made before the Windows session ended:', error instanceof Error ? error.message : error)
    }
  }
  // Windows (shutdown, restart, logout): the saves of the quit, within the call. The erasure "à la fermeture" is left to the next launch, as for the
  // quit the system asks for elsewhere.
  watchSessionEnd(app, deps.mainWindow, () => {
    console.log('[quit] the Windows session ends: the state is saved')
    saveBeforeQuit({ store, history, pageIndex, engine })
    deps.saveWindows()
    deps.saveScrollPositions()
    if (quitClearPending(store.get(), { private: false })) markQuitClear(quitClearMarker)
    copyBeforeEnd()
    deps.markCleanExit()
  })
  // A quit the system asks for (SIGTERM, SIGINT, SIGHUP, shutdown, restart, logout) is never held for a question nobody is there to answer: it saves and goes
  // (shell/system-quit.ts, shared/quit-decision.ts). ⌘Q and the Dock's Quit keep the question below.
  const systemQuit = new SystemQuit({
    proc: deps.proc,
    power: deps.power,
    // `quit` saves, then quits; `exit`, for the quit that did not finish in time, makes the same saves and the copy of the session, then the process ends without its will-quit.
    ...quitAndExit({ store, history, pageIndex, engine }, app, () => {
      deps.copyOnExit()
      deps.markCleanExit()
    }),
    log: (line) => console.log(line)
  })
  systemQuit.start()
  app.on('will-quit', () => systemQuit.stop())
  // The last word of the quit: the windows closed after the flush of before-quit, and what their closing changed (a dispatch arms a timer
  // the process no longer waits for) is written now. Registered after every other will-quit handler of main(), so that it runs after them.
  app.on('will-quit', () => {
    store.flush()
    history.flush()
    // A page may have given its text while the windows closed.
    pageIndex.flush()
    // An answer that came while the windows closed may have named one more host held to strict transport security.
    engine.flushStrictTransport()
    // Everything is written: this run ends cleanly (a crash before this point leaves the sign, and the next launch offers « Reprendre où vous en étiez ? »).
    deps.markCleanExit()
  })

  // "Warn before quitting": ask once, then really quit. The engine test exits through app.exit and never gets here.
  let asking = false
  // Set for the one `before-quit` that follows a look at the pages which found nothing to ask about.
  let pagesLooked = false
  // Set for the one `before-quit` that follows « Quitter Lucium » on that sheet: the pages are answered, what else is lost is not.
  let pagesAccepted = false
  // The question about the pages is pending: another Quit stays held, whatever « Avertir avant de quitter » says.
  let askingPages = false
  // The window a question of the quit hangs from: one that can be seen, or a question hung from a hidden one is never answered.
  const hungFrom = () => {
    const records = windowManager.list()
    const hostId = quitDialogHost(records.map((r) => ({ id: r.id, destroyed: r.win.isDestroyed(), visible: r.win.isVisible() && !r.win.isMinimized() })), windowManager.focused().id)
    return { hostId, host: records.find((r) => r.id === hostId)?.win }
  }
  // Several pages with input not sent are lost by a quit: one sheet names them, instead of the question of « Avertir avant de quitter ».
  const askAboutPages = (pages: Promise<string[]>): void => {
    askingPages = true
    deps.restart?.question('shown')
    void pages
      .then(async (sites) => {
        if (sites.length < UNSENT_PAGES_MIN) {
          pagesLooked = true
          askingPages = false
          deps.restart?.question('go')
          app.quit()
          return
        }
        const content = unsentPagesQuestion(sites)
        const { hostId, host } = hungFrom()
        const drawn = hostId === null ? null : deps.askSheet?.(hostId, content) ?? null
        const options = { type: 'question' as const, message: content.title, detail: content.lines.join('\n'), buttons: content.buttons, cancelId: content.cancelId, defaultId: content.defaultId }
        const { response } = await (drawn ?? (host ? dialog.showMessageBox(host, options) : dialog.showMessageBox(options)))
        askingPages = false
        deps.restart?.question(response === 0 ? 'go' : 'cancelled')
        if (response !== 0) return
        pagesLooked = true
        pagesAccepted = true
        app.quit()
      })
      .catch((error: unknown) => {
        askingPages = false
        deps.restart?.question('cancelled')
        console.error('[quit] the pages with input not sent could not be asked about:', error)
      })
  }
  app.on('before-quit', (event) => {
    const looked = pagesLooked
    const accepted = pagesAccepted
    pagesLooked = false
    pagesAccepted = false
    // Nobody to ask for a quit of the system or an update that restarts.
    if (!looked && !deps.confirmed() && !systemQuit.isActive()) {
      const pages = asking || askingPages ? null : deps.unsentPages?.() ?? null
      if (pages || askingPages) {
        event.preventDefault()
        // As for the question below: brought to the front, with no menu left above it.
        if ((deps.platform ?? process.platform) === 'darwin') app.focus({ steal: true })
        drawnMenus()?.close(false)
        if (pages) askAboutPages(pages)
        return
      }
    }
    const downloadsInProgress = (): number => windowManager.list().flatMap((w) => w.browser.snapshot().downloads).filter((d) => d.state === 'progressing').length
    // Downloads in progress are always worth a question; the generic one can be switched off. Once the quit goes ahead, the windows close without the question about closing a window.
    // The private tabs of the normal windows too: they are in the shared state, and are never saved.
    const privateTabsOpen = (): number =>
      windowManager.privateWindows().reduce((sum, w) => sum + windowTabCount(w.store.get(), 'private'), store.get().tabs.filter((tab) => tab.private === true).length)
    // A restart is one click on a notice: it never closes private tabs without asking, even with the question of ⌘Q switched off.
    const restartLoses = (): boolean => deps.restart?.pending() === true && privateTabsOpen() > 0
    const warnSetting = store.get().settings.warnBeforeQuitting
    // Past the sheet of the pages, the plain « Quitter Lucium ? » is answered; a question that says what else is lost (downloads, private tabs) is not.
    const warnBeforeQuitting = warnSetting && (!accepted || quitLosesData({ downloading: downloadsInProgress(), privateTabs: privateTabsOpen() }))
    if (quitStep({ confirmed: deps.confirmed(), system: systemQuit.isActive(), warnBeforeQuitting, downloading: downloadsInProgress, restartLoses }) === 'go') {
      // As the answer to a question: the closing windows, and a `before-quit` that follows the erasure, ask nothing more.
      if (accepted) deps.confirm()
      return windowManager.markQuitting()
    }
    event.preventDefault()
    // macOS quits an application from its Dock icon or its menu without bringing it to the front, and Browser.askSheet only focuses the window:
    // the question was drawn behind the other applications, where nobody saw it, and ⌘Q and Quitter seemed to do nothing. Taken here, before the
    // line below, so that a second Quitter brings a question already pending back to the person.
    if ((deps.platform ?? process.platform) === 'darwin') app.focus({ steal: true })
    // A menu drawn by Lucium is a view over the window's: it would stay above the question, and still be there after « Annuler ».
    drawnMenus()?.close(false)
    if (asking) return
    asking = true
    deps.restart?.question('shown')
    // What quitting loses (downloads, private tabs) makes "Annuler" the default button: see quitQuestion.
    const loss = { downloading: downloadsInProgress(), privateTabs: privateTabsOpen() }
    const asked = quitQuestion(loss)
    const { offersNeverAsk: offered, ...question } = asked
    // « Ne plus me demander » switches the question of ⌘Q off: with it off already, there is nothing to offer.
    const offersNeverAsk = offered && warnSetting
    const options = { ...question, ...(offersNeverAsk ? { checkboxLabel: t('app.quitter-et-ne-plus-demander'), checkboxChecked: false } : {}) }
    const { hostId, host } = hungFrom()
    // Drawn by Lucium when the window can show it; else the box of the system.
    const drawn = hostId === null ? null : deps.askSheet?.(hostId, askSheetOf(options, { name: 'quit', tone: quitLosesData(loss) ? 'destroy' : 'question', icon: 'window', bullets: false })) ?? null
    const boxed = async (): Promise<AskSheetAnswer> => {
      const { response, checkboxChecked } = await (host ? dialog.showMessageBox(host, options) : dialog.showMessageBox(options))
      return { response, checked: checkboxChecked }
    }
    void (drawn ?? boxed())
      .then(({ response, checked }) => {
        deps.restart?.question(response === 0 ? 'go' : 'cancelled')
        if (response !== 0) return
        if (checked) store.dispatch({ type: 'settings/update', patch: { warnBeforeQuitting: false } })
        deps.confirm()
        app.quit()
      })
      .catch((error: unknown) => {
        // No answer: the quit stays held, and a restart asked for it is given up.
        deps.restart?.question('cancelled')
        console.error('[quit] the confirmation could not be shown:', error)
      })
      .finally(() => {
        asking = false
      })
  })

  // Settings › Confidentialité › "Aussi à la fermeture de Lucium": the data of the listed sites goes before the application ends. The quit is held
  // for it, for a few seconds at most: a site that does not answer must not keep the application open. Never while the confirmation above is pending.
  let clearedOnQuit = false
  app.on('before-quit', (event) => {
    if (clearedOnQuit || smoke || event.defaultPrevented || !quitClearPending(store.get(), { private: false })) return
    // Written before the erasure, removed once it is whole: a quit that cut it short leaves the marker, and the next launch does the rest.
    markQuitClear(quitClearMarker)
    // A quit the system asked for waits for nobody: the marker stays and the next launch erases (replayQuitClear in index.ts).
    if (quitClearStep({ system: systemQuit.isActive() }) === 'defer') {
      clearedOnQuit = true
      return
    }
    event.preventDefault()
    const patience = new Promise<string[]>((resolve) => setTimeout(() => resolve(['(délai dépassé)']), QUIT_CLEAR_TIMEOUT_MS).unref())
    void Promise.race([browser.clearSitesOnQuit(), patience])
      .then((failed) => {
        if (failed.length > 0) console.error('[quit] the data of some sites was not erased before quitting:', failed.join(', '))
        else finishQuitClear(quitClearMarker)
      })
      .catch((error: unknown) => console.error('[quit] cannot erase the data of the listed sites:', error))
      .finally(() => {
        clearedOnQuit = true
        deps.confirm()
        app.quit()
      })
  })
  return systemQuit
}
