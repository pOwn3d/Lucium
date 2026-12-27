// Lucium draws without the graphics card (rendering-watch.ts): it says so once in a run, in the window the person works in, with « Relancer Lucium ».
// Never a restart without that click. The restart goes the way of ⌘Q (the question before quitting, the last writes, the erasure on close), and the
// application is asked to come back only once the quit is certain (`will-quit`): asked on the click, a quit then cancelled would leave the restart
// armed, and the next ⌘Q would bring Lucium back.

import type { App } from 'electron'
import { t } from '@shared/i18n'
import type { Settings } from '@shared/model'
import { restartArgs, restartWithoutExtensionsArgs, SOFTWARE_RESTART_SWITCH } from '@shared/rendering'
import { currentLinuxInstall } from '../platform/linux-install'
import { relaunchAppImageDetached } from './appimage-relaunch'
import type { RenderingWatch } from './rendering-watch'

/** How long the notice stays: longer than an ordinary one, it asks for a decision. Settings › État de Lucium keeps saying it afterwards. */
export const SOFTWARE_NOTICE_MS = 30_000
/**
 * A quit that follows the click ends within a few seconds (the erasure on close and the look at the update feed each have their limit). One that comes
 * later is not that one, whatever held it: it restarts nothing. The time the question « Quitter Lucium ? » stays on screen does not count.
 */
export const RESTART_EXPIRY_MS = 60_000

/** What shell/quit-flow.ts says of its question « Quitter Lucium ? ». */
export type QuitQuestionStep = 'shown' | 'go' | 'cancelled'

export interface SoftwareRestartDeps {
  app: Pick<App, 'on' | 'quit' | 'relaunch'>
  /** The arguments of this run (`process.argv.slice(1)`). */
  args: readonly string[]
  /** A quit the system asks for is under way (shell/system-quit.ts): a Mac shutting down is not to be given an application again. */
  system: () => boolean
  /** A downloaded update is installed as Lucium ends (shell/app-update.ts): starting again at once would run into its installation. */
  updateWaiting: () => boolean
  log: (line: string) => void
  now?: () => number
}

export class SoftwareRestart {
  private askedAt: number | null = null
  /** The restart asked is Aide › Dépannage › « Redémarrer sans extensions »: it comes back with `--no-extensions`, for that session only. */
  private withoutExtensions = false

  constructor(private readonly deps: SoftwareRestartDeps) {
    deps.app.on('will-quit', () => this.willQuit())
  }

  /** The click on « Relancer Lucium »: asks to quit and remembers why. False when it must not (an update waits): nothing is done then. */
  request(options: { withoutExtensions?: boolean } = {}): boolean {
    if (this.deps.updateWaiting()) return false
    this.withoutExtensions = options.withoutExtensions === true
    // Set before `quit`: its `before-quit` runs within the call, and reads `pending`.
    this.askedAt = this.now()
    this.deps.app.quit()
    return true
  }

  /** A quit asked by the click is under way: shell/quit-flow.ts asks about what it would lose, whatever « Avertir avant de quitter » says. */
  pending(): boolean {
    return this.askedAt !== null && !this.stale(this.askedAt)
  }

  question(step: QuitQuestionStep): void {
    if (this.askedAt === null) return
    if (step === 'cancelled' || (step === 'shown' && this.stale(this.askedAt))) this.askedAt = null
    else if (step === 'go') this.askedAt = this.now()
  }

  private willQuit(): void {
    const askedAt = this.askedAt
    const withoutExtensions = this.withoutExtensions
    this.askedAt = null
    this.withoutExtensions = false
    if (askedAt === null) return
    const why = this.deps.system() ? 'the system asked to quit' : this.deps.updateWaiting() ? 'an update is being installed' : this.stale(askedAt) ? 'this quit did not follow the click' : null
    if (why !== null) return this.deps.log(`[gpu] no restart: ${why}`)
    this.comeBack(withoutExtensions ? restartWithoutExtensionsArgs(this.deps.args) : restartArgs(this.deps.args))
  }

  /**
   * Not `app.relaunch` in an AppImage: its relauncher dies with the FUSE mount of this copy and Lucium would not come back (shared/appimage-relaunch.ts).
   * The helper is started within this call, so it exists before the process ends.
   */
  private comeBack(args: string[]): void {
    const install = currentLinuxInstall()
    if (install.packaging !== 'appimage') return this.deps.app.relaunch({ args })
    void relaunchAppImageDetached(install.file, undefined, undefined, undefined, args).catch((error: unknown) =>
      this.deps.log(`[gpu] no restart: the AppImage could not be started again: ${error instanceof Error ? error.message : String(error)}`)
    )
  }

  private stale(askedAt: number): boolean {
    return this.now() - askedAt > RESTART_EXPIRY_MS
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now()
  }
}

let restartFromSettings: () => void = () => {}
/** main/index.ts gives the restart of this run (the notice of a refused restart included): the IPC layer is wired before it exists. */
export const setSettingsRestart = (restart: () => void): void => void (restartFromSettings = restart)
export const restartLuciumFromSettings = (): void => restartFromSettings()

/** The part of a window the notice uses (`Browser.showToast`). */
export interface NoticeHost {
  showToast(message: string, action?: { label: string; run: () => void; second?: { label: string; run: () => void; cross?: boolean } }, durationMs?: number, more?: { detail?: string }): void
}

export interface SoftwareNoticeDeps {
  /** « Ne plus me le dire » was chosen (`Settings.softwareNoticeMuted`). */
  muted: () => boolean
  mute: () => void
  /** The window the notice may show in now, or null (main/index.ts: the normal window in front, no share, no lock; never a private one). */
  noticeWindow: () => NoticeHost | null
  /** « Rouvrir les fenêtres de la session précédente »: off, a restart brings back the main window only, and the notice says it. */
  restoreWindows: () => boolean
  /** This run was started by « Relancer Lucium ». */
  restarted: boolean
  restart: () => boolean
  /** Calls `listener` each time a window of Lucium takes the focus; answers what stops it. */
  watchFocus: (listener: () => void) => () => void
}

/** The notice of a run found drawing in software: once, now or as soon as a window may show it. */
export class SoftwareNotice {
  private done = false
  private unwatch: (() => void) | null = null

  constructor(private readonly deps: SoftwareNoticeDeps) {}

  offer(): void {
    if (this.done) return
    if (this.deps.muted()) return this.finish()
    const host = this.deps.noticeWindow()
    if (!host) {
      this.unwatch ??= this.deps.watchFocus(() => this.offer())
      return
    }
    this.finish()
    host.showToast(
      this.deps.restarted ? t('rendering.toujours-sans-la-carte-graphique') : t('rendering.lucium-dessine-sans-la-carte-graphique'),
      {
        label: t('rendering.relancer-lucium'),
        run: () => {
          if (!this.deps.restart()) host.showToast(t('rendering.une-mise-a-jour-est-prete'))
        },
        // The cross of the notice is « Ne plus me le dire » (design handoff § 14): no second text button beside « Relancer ».
        second: { label: t('rendering.ne-plus-me-le-dire'), run: () => this.deps.mute(), cross: true }
      },
      SOFTWARE_NOTICE_MS,
      this.deps.restoreWindows() ? undefined : { detail: t('rendering.seule-la-fenetre-principale-se-rouvrira') }
    )
  }

  private finish(): void {
    this.done = true
    this.unwatch?.()
    this.unwatch = null
  }
}

export interface SoftwareRenderingDeps extends Pick<SoftwareRestartDeps, 'system' | 'updateWaiting' | 'log'>, Pick<SoftwareNoticeDeps, 'mute' | 'noticeWindow'> {
  app: Pick<App, 'on' | 'off' | 'quit' | 'relaunch'>
  /** `process.argv`. */
  argv: readonly string[]
  watch: Pick<RenderingWatch, 'onSoftware'>
  settings: () => Pick<Settings, 'softwareNoticeMuted' | 'restoreWindows'>
  /** Whether the notice stays silent; absent: « Ne plus me le dire » alone decides. */
  muted?: () => boolean
}

/** Ties the notice to the watch; answers the restart, which shell/quit-flow.ts tells of its question. */
export function installSoftwareRendering(deps: SoftwareRenderingDeps): SoftwareRestart {
  const { app, argv, log } = deps
  const restart = new SoftwareRestart({ app, args: argv.slice(1), system: deps.system, updateWaiting: deps.updateWaiting, log })
  const notice = new SoftwareNotice({
    muted: deps.muted ?? (() => deps.settings().softwareNoticeMuted),
    mute: deps.mute,
    noticeWindow: deps.noticeWindow,
    restoreWindows: () => deps.settings().restoreWindows,
    restarted: argv.includes(SOFTWARE_RESTART_SWITCH),
    restart: () => restart.request(),
    watchFocus: (listener) => {
      app.on('browser-window-focus', listener)
      return () => void app.off('browser-window-focus', listener)
    }
  })
  deps.watch.onSoftware(() => notice.offer())
  return restart
}
