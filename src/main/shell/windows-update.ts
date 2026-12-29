// The update of Lucium on Windows: « Installer » in the box (menu-actions.ts) or in the notice (auto-update.ts), then « Installer et relancer ». It does what
// Squirrel.Mac does on macOS (app-update.ts), with the installer the signed feed names in place of Squirrel:
//
// 1. The feed was read, was signed by a key of the application, is for the Windows of this copy (win32-x64 or win32-arm64), is not older than the last one accepted and offers a version above the running
//    one (update-check.ts, update-target.ts, update-feed-date.ts): the offer given here has already been through all of that, and `download` asks again of the
//    offer what only the installer needs (an NSIS installer, an https address, a SHA-256 and a size: update-installer-file.ts).
// 2. `download` (only after the click) fetches the installer into a folder of its own and keeps the file only if its size and its SHA-256 are the signed ones.
//    Nothing is run by the download: the file waits.
//    With « download and install with no click » on (Settings, off by default), the download is started by the background look, and the installer that waits is
//    also run as Lucium ends (`atQuit`): same checks, no restart.
// 3. `restart` (« Installer et relancer », a second click) asks the feed once more whether the version was withdrawn meanwhile, checks the file again on the
//    disk (after the copy of the profile, update-prepare.ts: the installer stops a Lucium that stays), runs the installer silently and detached, and quits through the path of the update of the Mac (the state is written first). Without that switch no installer is run
//    without these two clicks, and none is run at a quit: « Plus tard » leaves the file where it is, and the next quit removes it. After a run installation the file stays (the system holds it while the installer runs):
//    the Lucium that the installer starts removes the folder at its launch (shared/installer-leftover.ts).
//
// The installer is the NSIS one of electron-builder (oneClick: false, perMachine: false, allowElevation: false: an installation for the user, and the installer never asks for administrator rights). Its silent arguments, read in
// the templates of app-builder-lib 26.18 (nsis/installSection.nsh, common.nsh, include/allowOnlyOneInstallerInstance.nsh): `/S` is NSIS's own silent mode;
// `--updated` makes it wait for the running Lucium to leave (a second, then it stops it) instead of asking, and keeps the shortcuts as they are;
// `--force-run` starts Lucium again once it is done (an assisted installer does so only when silent and forced).

import { spawn, type ChildProcess } from 'node:child_process'
import { droppedUpdateText, type DropOutcome } from '@shared/auto-update'
import { installFailureReason } from '@shared/update-install'
import { t } from '@shared/i18n'
import { compareVersions } from '@shared/versions'
import type { UpdateOffer } from '@shared/update-check'
import type { InstallerKind } from '@shared/update-target'
import { installerClaim, type InstallerDownload } from '../update-installer-file'
import type { DownloadOutcome, Installer } from './app-update'

/** What the NSIS installer is run with (see the head of this file). */
export const INSTALLER_ARGUMENTS: readonly string[] = ['/S', '--updated', '--force-run']

/** What the installer needs of the system: the stand-ins of the tests go through here, so that no installer is ever run by a test. */
export interface WindowsUpdateDeps {
  /** The feed the installer installs from, asked at each demand (update-source.ts); null, and nothing can be installed. */
  feed: () => string | null
  /** The verified download of an offer (update-installer-file.ts). */
  download: (offer: UpdateOffer) => Promise<InstallerDownload>
  /** What is done before the new version takes the place of this one (update-prepare.ts: the copy of the profile). A failure is logged and does not stop the installation. */
  beforeInstall: () => Promise<void>
  /** The last check of the file on the disk, just before it is run: true only when it is the installer `offer` names. */
  verify: (file: string, offer: UpdateOffer) => Promise<boolean>
  /** Runs the installer, detached; rejects when it could not be started. */
  launch: (file: string) => Promise<void>
  /** Takes the file (and its folder) away. */
  discard: () => Promise<void>
  /** The same at once, for the quit, which does not wait. */
  discardNow: () => void
  /** The versions the feed lists as withdrawn, read now; null when it could not be read (the reader says why in the log). */
  withdrawn: () => Promise<readonly string[] | null>
  /** `before-quit-for-update`: the quit goes through without any question, and the state is written (quit-flow.ts, `prepareQuitForUpdate`). */
  prepareQuit: () => void
  /** Quits the application. */
  quit: () => void
  /** A failure no download waits for (the file did not pass its last check, the installer did not start): told to the user. */
  report: (reason: string) => void
  /** Asked when the feed could not be read just before the installation: the version may have been withdrawn. Absent: it is installed. */
  confirmUnverified?: (version: string) => Promise<boolean>
  log?: (line: string) => void
  /**
   * The installation with no click, made as Lucium ends (Settings, `autoInstallOn`). Absent, only « Installer et relancer » installs. `verify` and `launch`
   * are synchronous: the process is leaving. `launch` does not start Lucium again.
   */
  atQuit?: {
    enabled: () => boolean
    verify: (file: string, offer: UpdateOffer) => boolean
    launch: (file: string) => void
  }
}

/**
 * The sentences that say where the download is kept and what the start of the installation was: the installer of Windows and the AppImage of Linux (appimage-update.ts,
 * which extends this class) are the same two clicks with the same checks, and differ by these and by what « start » does.
 */
export interface InstallerTexts {
  /** The file could not be written (Windows: the temporary folder; Linux: the folder of the AppImage). */
  diskFailed: () => string
  /** The installation could not start: Lucium stays open and nothing was replaced. */
  notStarted: () => string
  /** What « Installer et relancer » says will happen. */
  restartDetail: (version: string) => string
}

const WINDOWS_TEXTS: InstallerTexts = {
  diskFailed: () => t('windows-update.le-fichier-n-a-pas-pu-etre-enregistre'),
  notStarted: () => t('windows-update.l-installeur-n-a-pas-pu-etre-lance'),
  restartDetail: (version) => t('windows-update.lucium-se-ferme-l-installeur-le-remplace', { version })
}

/** The sentence of a failed download, by the way it failed. */
export function failureReason(download: Extract<InstallerDownload, { ok: false }>, texts: Pick<InstallerTexts, 'diskFailed'>): string {
  const detail = `\n\n${t('update-install.detail-words', { words: download.detail })}`
  switch (download.kind) {
    case 'network':
      return t('update-install.le-serveur-des-mises-a-jour-est-injoignable') + detail
    case 'mismatch':
      return t('windows-update.le-fichier-telecharge-ne-correspond-pas') + detail
    case 'disk':
      return texts.diskFailed() + detail
    case 'offer':
      return t('windows-update.le-flux-ne-decrit-pas-un-installeur') + detail
  }
}

/**
 * One installer per run: one download at a time, one file that waits. Windows' own, and the base of the AppImage's: `kind` is the sort of installer the offer must name,
 * `texts` the sentences that differ, and `launch` of the deps what « start » means (run the installer; swap the AppImage and relaunch it).
 */
export class WindowsUpdateInstaller implements Installer {
  /** The quit under way was prepared for the installation (`prepareInstall`): a quit the system asks for never is. */
  private prepared = false
  private pending: Promise<DownloadOutcome> | null = null
  /** The installer that was downloaded and checked, and waits for « Installer et relancer ». */
  private ready: { offer: UpdateOffer; file: string } | null = null
  private installing = false
  /** The download that runs or waits was started by the background look, and no click asked for it since. */
  private unasked = false
  /** The installer is being started: its file must stay even though the application is about to quit. */
  private launching = false

  constructor(
    private readonly deps: WindowsUpdateDeps,
    private readonly kind: InstallerKind = 'nsis',
    private readonly texts: InstallerTexts = WINDOWS_TEXTS
  ) {}

  /** Whether an installer that waits is run as Lucium ends: only while the person asks for it; else only « Installer et relancer » runs it. */
  get installsAtQuit(): boolean {
    return this.deps.atQuit?.enabled() === true
  }

  /** What « Installer et relancer » says will happen: the box of app-update.ts shows it. */
  restartDetail(version: string): string {
    return this.texts.restartDetail(version)
  }

  canInstall(): boolean {
    return this.deps.feed() !== null
  }

  isDownloading(): boolean {
    return this.pending !== null
  }

  isReady(): boolean {
    return this.ready !== null
  }

  readyVersion(): string {
    return this.ready?.offer.version ?? ''
  }

  isInstalling(): boolean {
    return this.installing
  }

  /** Before the installation made at the quit (update-quit-check.ts): the copy of the profile, as before « Installer et relancer ». The installer itself runs in `leave`. */
  async prepareInstall(): Promise<void> {
    if (!this.installsAtQuit || !this.ready || this.installing) return
    await this.copyProfile()
    this.prepared = true
  }

  private async copyProfile(): Promise<void> {
    try {
      await this.deps.beforeInstall()
    } catch (error) {
      this.deps.log?.(`[update] the application could not be prepared for the installation, which goes on: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * Downloads the installer `offer` names, and keeps it only when it is the signed one. A second call while one runs gets the same answer, never a second
   * download; an installer that is ready already is not downloaded again.
   */
  download(_version: string, offer?: UpdateOffer, unasked = false): Promise<DownloadOutcome> {
    // A click takes over a download that started by itself.
    if (!unasked) this.unasked = false
    else if (this.pending === null && !this.ready) this.unasked = true
    if (this.deps.feed() === null) return Promise.resolve({ kind: 'failed', reason: installFailureReason(null) })
    if (this.ready) return Promise.resolve({ kind: 'downloaded' })
    if (this.pending) return this.pending
    if (!offer || installerClaim(offer, this.kind) === null) return Promise.resolve({ kind: 'failed', reason: t('windows-update.le-flux-ne-decrit-pas-un-installeur') })
    const pending = this.run(offer).finally(() => {
      this.pending = null
    })
    this.pending = pending
    return pending
  }

  private async run(offer: UpdateOffer): Promise<DownloadOutcome> {
    try {
      const done = await this.deps.download(offer)
      if (!done.ok) {
        this.deps.log?.(`[update] the installer of ${offer.version} was not kept (${done.kind}): ${done.detail}`)
        return { kind: 'failed', reason: failureReason(done, this.texts) }
      }
      this.ready = { offer, file: done.file }
      return { kind: 'downloaded' }
    } catch (error) {
      this.deps.log?.(`[update] the download of the installer failed: ${error instanceof Error ? error.message : String(error)}`)
      return { kind: 'failed', reason: installFailureReason({ message: error instanceof Error ? error.message : String(error) }) }
    }
  }

  /**
   * « Installer et relancer »: only once an installer was downloaded and checked. The feed is read once more (a version withdrawn since is dropped and
   * not run), the file is checked once more, the installer is started, and only then does the application quit: a failure before the start leaves Lucium
   * open and untouched, with the reason in a box. True when the installation was begun (it goes on after this returns).
   */
  restart(): boolean {
    if (!this.ready || this.installing) return false
    this.installing = true
    void this.install(this.ready).catch((error: unknown) => {
      this.installing = false
      this.launching = false
      this.deps.log?.(`[update] the installation could not start: ${error instanceof Error ? error.message : String(error)}`)
      this.deps.report(this.texts.notStarted() + `\n\n${t('update-install.detail-words', { words: error instanceof Error ? error.message : String(error) })}`)
    })
    return true
  }

  private async install(ready: { offer: UpdateOffer; file: string }): Promise<void> {
    const withdrawn = await this.deps.withdrawn()
    if (withdrawn?.some((listed) => compareVersions(listed, ready.offer.version) === 0)) {
      this.installing = false
      const removed = await this.drop(ready.offer.version)
      this.deps.report(droppedUpdateText({ version: ready.offer.version, failed: !removed }))
      return
    }
    if (withdrawn === null) {
      this.deps.log?.('[update] the feed was not read before the installation (no valid answer): the person is asked')
      if (this.deps.confirmUnverified && !(await this.deps.confirmUnverified(ready.offer.version))) {
        this.installing = false
        return
      }
    }
    // Before the last check of the file, so that the copy, which can last, does not stretch the time between that check and the start.
    await this.copyProfile()
    // Quit, or withdrawn by a look, while that ran: the file is gone and nothing is started.
    if (this.ready !== ready) {
      this.installing = false
      return
    }
    const sound = await this.deps.verify(ready.file, ready.offer)
    // Asked again: that check reads the whole file, and a quit or a withdrawal can come meanwhile. The file is gone, so there is nothing to start nor to tell.
    if (this.ready !== ready) {
      this.installing = false
      return
    }
    if (!sound) {
      this.installing = false
      this.ready = null
      await this.deps.discard().catch((error: unknown) => this.deps.log?.(`[update] the installer that failed its last check could not be removed: ${error instanceof Error ? error.message : String(error)}`))
      this.deps.report(t('windows-update.le-fichier-telecharge-ne-correspond-pas'))
      return
    }
    // Started first: when it cannot start, Lucium is still as it was. It waits for Lucium to leave (`--updated`), and the state is written below, in the same turn.
    this.launching = true
    await this.deps.launch(ready.file)
    this.deps.prepareQuit()
    this.deps.quit()
  }

  /** Forgets the installer that waits (it is never run again by this run) and takes its file away; false when the file could not be removed, which the log says. */
  private async drop(version: string): Promise<boolean> {
    this.ready = null
    try {
      await this.deps.discard()
      this.deps.log?.(`[update] ${version} was withdrawn from the feed: the downloaded installer was dropped and will not be run`)
      return true
    } catch (error) {
      this.deps.log?.(`[update] ${version} was withdrawn from the feed, but its installer could not be removed: ${error instanceof Error ? error.message : String(error)}`)
      return false
    }
  }

  /** The installer that waits, when the feed lists its version among `withdrawn`: dropped (the file is removed), and this run offers it no more. */
  async dropWithdrawn(withdrawn: readonly string[]): Promise<DropOutcome> {
    const version = this.readyVersion()
    if (!version || !withdrawn.some((listed) => compareVersions(listed, version) === 0)) return { kind: 'kept' }
    return (await this.drop(version)) ? { kind: 'dropped', version } : { kind: 'failed', version }
  }

  /** Takes back an installer downloaded by itself: it will not be run. One the person asked for stays. */
  async dropUnasked(): Promise<void> {
    if (!this.ready || !this.unasked || this.installing) return
    const { version } = this.ready.offer
    this.ready = null
    try {
      await this.deps.discard()
      this.deps.log?.(`[update] ${version} was downloaded with no click: it will not be installed`)
    } catch (error) {
      this.deps.log?.(`[update] ${version} was downloaded with no click and will not be run, but its file could not be removed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * The application ends. With the installation at the quit, prepared by `prepareInstall`, the installer is checked once more and run; in every other case, and
   * when that fails (the log says why, nothing is installed), its file goes with the application, at once (the quit does not wait for what is asked after it).
   */
  leave(): void {
    if (this.launching || !this.ready) return
    const { file, offer } = this.ready
    this.ready = null
    const atQuit = this.deps.atQuit
    if (this.prepared && atQuit?.enabled() === true) {
      try {
        if (atQuit.verify(file, offer)) {
          atQuit.launch(file)
          return
        }
        this.deps.log?.(`[update] the installer of ${offer.version} failed its last check: nothing is installed`)
      } catch (error) {
        this.deps.log?.(`[update] the installer of ${offer.version} could not be run at the quit: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    try {
      this.deps.discardNow()
    } catch (error) {
      this.deps.log?.(`[update] the installer that waited could not be removed at the quit: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}

/**
 * The installer at a quit: the same silent run without `--force-run`, so that a Lucium the person just closed stays closed. Throws when the system refuses at
 * once; a refusal it gives later goes to `log`, as far as the process still runs.
 */
export function launchInstallerAtQuit(file: string, start: typeof spawn = spawn, log: (line: string) => void = (line) => console.error(line)): void {
  const child = start(file, INSTALLER_ARGUMENTS.filter((argument) => argument !== '--force-run'), { detached: true, stdio: 'ignore', windowsHide: true, shell: false })
  child.once('error', (error: Error) => log(`[update] the installer could not be run at the quit: ${error.message}`))
  child.unref()
}

/**
 * Runs the NSIS installer: silent, detached from Lucium (it outlives it), without a console window, never through a shell (the path is one argument, not a
 * line). Resolves once the system has started it, rejects when it could not be.
 */
export function launchInstaller(file: string, start: typeof spawn = spawn): Promise<void> {
  return new Promise((resolve, reject) => {
    let child: ChildProcess
    try {
      child = start(file, [...INSTALLER_ARGUMENTS], { detached: true, stdio: 'ignore', windowsHide: true, shell: false })
    } catch (error) {
      return reject(error instanceof Error ? error : new Error(String(error)))
    }
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}
