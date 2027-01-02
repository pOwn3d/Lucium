import { app, net } from 'electron'
import { rememberUpdateLook } from './update-look'
import {
  AUTO_UPDATE_FIRST_DELAY_MS,
  AUTO_UPDATE_PERIOD_MS,
  afterNoticeAccepted,
  afterNoticeShown,
  cleanUpdateNotices,
  noticeGivenUp,
  noticeKind,
  noticePaused,
  withoutDrop,
  type DroppedNotice,
  type DroppedUpdate,
  type ExpiredNotice,
  type InstallerState,
  type UpdateNotice,
  type UpdateNoticeMemory, UPDATE_STALE_AFTER_MS } from '@shared/auto-update'
import type { Settings } from '@shared/model'
import { autoInstallOn, autoUpdateKey, autoUpdateOn } from '@shared/platform'
import type { FeatureGates } from './feature-gate'
import { feedAnswer, feedFetchInit, updateOutcome, urgentSecurityFix, bringsSecurityFixes, withdrawnVersions, type FeedAnswer, type UpdateOffer, type UpdateOutcome } from '@shared/update-check'
import { expiredSince } from '@shared/update-feed-date'
import type { FeedTarget } from '@shared/update-target'
import { currentFeedTarget } from './update-target'
import { currentBackgroundFeed } from './update-source'
import { feedSignatureCheck } from './update-signature'
import { withFeedFreshness } from './update-fresh'
import { showUpdateNotice, updateInstaller, type InstallContext, type ToastHost } from './app-update'

const FEED_TIMEOUT_MS = 10_000

export interface AutoUpdateDeps {
  settings: () => Settings
  /** The running version. */
  version: string
  /** The system this copy runs on (a test's stand-in); absent, the real one. A feed for another system is not read (shared/update-target.ts). */
  target?: FeedTarget
  /** The system this copy runs on (a test's stand-in); absent, the real one: it says which switch is the person's (`autoUpdateOn`). */
  platform?: string
  /** The feed to read for these settings, or null: the setting is off, or there is no address to read (update-source.ts, `backgroundFeed`). */
  feed: (settings: Settings) => string | null
  fetchFeed: (url: string) => Promise<FeedAnswer>
  /** Shows the notice where it may show now; false when no window may (only a normal window in front, no share, no lock: main/index.ts). */
  notify: (notice: UpdateNotice) => boolean
  /** The same, for a dropped update told alone (the feed offers nothing else to install); absent, it is not told. */
  notifyDropped?: (notice: DroppedNotice) => boolean
  /** The same, for a feed that is out of date (`expires`); absent, it is not told. */
  notifyExpired?: (notice: ExpiredNotice) => boolean
  /** Keeps the memory of the notices in the profile (`Settings.updateNotices`). */
  remember: (memory: UpdateNoticeMemory) => void
  /** The installer of this run (app-update.ts), or null: this run installs nothing, and the notice opens the download page. */
  installer?: () => InstallerState | null
  /** Calls `listener` each time a window of Lucium takes the focus (a notice that waits for a window shows then); answers what stops it. */
  watchFocus?: (listener: () => void) => () => void
  /**
   * Downloads `offer` with no click, to be installed when Lucium ends (Settings, `autoInstallOn`); resolves once it is over, whatever came of it. Absent,
   * nothing is ever downloaded by a look.
   */
  download?: (offer: UpdateOffer) => Promise<void>
  now?: () => number
  /** The wait before the first look and the time between two (the engine test shortens them). */
  delays?: { firstMs: number; periodMs: number }
}

/** How often the clock is compared with the last look. */
export const AUTO_UPDATE_CLOCK_MS = 15 * 60 * 1000

/**
 * Settings › General › "Rechercher les mises à jour automatiquement": looks for a newer version in the background (AUTO_UPDATE_FIRST_DELAY_MS after
 * launch, then every AUTO_UPDATE_PERIOD_MS) and offers it in a notice of the sidebar (shared/auto-update.ts says when); a running version the feed
 * lists as withdrawn is told so in the same notice. Quiet otherwise: up to date,
 * no feed, or a failed look (written to the log, tried again at the next look); the menu's check is the one that reports those. It downloads nothing
 * unless « download and install with no click » is on (off by default, `download`): else « Installer » in the notice does (app-update.ts). A feed past its `expires` is told too, once a run: in the notice of the offer when there is one, else
 * alone. A copy that was served an old feed would otherwise hear nothing.
 */
export class AutoUpdater {
  /**
   * The offer the last look found, waiting for a window that may show it, or for the end of its pause. `withdrawn`: the running version was
   * withdrawn, and `installable` says whether the offer is above it. `dropped`: the update downloaded in this run (or the last) was withdrawn
   * and dropped, to be told first; with no offer (the feed has nothing newer than the running version), it is all the notice says.
   */
  private waiting: { offer: UpdateOffer | null; withdrawn: boolean; installable: boolean; urgent?: true; fixes?: true; dropped?: DroppedUpdate } | null = null
  /** The last notice shown in this run: the same version waits UPDATE_NOTICE_PAUSE_MS before it is shown again. */
  private lastShown: { version: string; at: number } | null = null
  /** The `expires` of the last feed read, when it is past; and whether this run already said so. */
  private expiredAt: number | null = null
  private expiredTold = false
  private timers: Array<ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>> = []
  private unwatch: (() => void) | null = null
  /** Counts the stops: a look that was downloading when the function was switched off shows nothing. */
  private stops = 0

  constructor(private readonly deps: AutoUpdateDeps) {}

  /** One look, now. Returns what it found, or null when the setting or the feed says there is nothing to read (nothing is asked then). */
  async check(): Promise<UpdateOutcome | null> {
    const feed = this.deps.feed(this.deps.settings())
    if (!feed) return null
    const answer = await this.deps.fetchFeed(feed)
    const dropped = await this.dropWithdrawn(answer)
    const told = dropped ? { dropped } : {}
    const outcome = updateOutcome(this.deps.version, feed, answer, this.deps.target ?? currentFeedTarget())
    // A feed that could not be read says nothing about the age of the one before.
    if (answer.ok && outcome.kind !== 'failed') this.expiredAt = expiredSince(answer.json, this.deps.now?.() ?? Date.now())
    this.noteRead(answer.ok && outcome.kind !== 'failed')
    rememberUpdateLook(outcome.kind, true, this.expiredAt !== null, outcome.kind === 'available' || (outcome.kind === 'withdrawn' && outcome.newer) ? outcome.offer.version : undefined)
    // Before anything is shown: the notice then offers the restart. A download that fails leaves the notice to offer « Installer ».
    const newer = outcome.kind === 'available' || (outcome.kind === 'withdrawn' && outcome.newer)
    if (newer && (outcome.kind === 'available' || outcome.kind === 'withdrawn') && outcome.offer.archive && this.deps.download && autoInstallOn(this.deps.settings(), this.deps.platform ?? process.platform)) {
      const stops = this.stops
      await this.deps.download(outcome.offer)
      if (stops !== this.stops) return outcome
    }
    if (outcome.kind === 'available') {
      // The feed says the flaw is exploited and this version fixes it (shared/update-check.ts): the notice is not held back by the cap.
      const urgent = urgentSecurityFix(answer.ok ? answer.json : null, this.deps.version, outcome.offer.version)
      // A version that brings security fixes is offered again as long as it is not installed (once a day at most, like any other).
      const fixes = bringsSecurityFixes(answer.ok ? answer.json : null, this.deps.version, outcome.offer.version)
      this.waiting = { offer: outcome.offer, withdrawn: false, installable: true, ...(urgent ? { urgent: true as const } : {}), ...(fixes ? { fixes: true as const } : {}), ...told }
      this.offer()
    } else if (outcome.kind === 'withdrawn') {
      this.waiting = { offer: outcome.offer, withdrawn: true, installable: outcome.newer, ...told }
      this.offer()
    } else if (dropped) {
      this.waiting = { offer: null, withdrawn: false, installable: false, dropped }
      this.offer()
    } else if (outcome.kind === 'up-to-date') {
      this.waiting = null
      this.tellExpired()
    }
    // A failed look shows nothing: an offer found before still waits, and the next look tries again.
    return outcome
  }

  /** Keeps the day of the last good read, and calls a feed unreadable for long old information (the same notice as a feed past its date). */
  private noteRead(read: boolean): void {
    const memory = cleanUpdateNotices(this.deps.settings().updateNotices)
    const now = this.deps.now?.() ?? Date.now()
    // A clock at zero is no date: nothing is remembered from it.
    if (now <= 0) return
    if (read) {
      // Once a day is enough, and spares a write of the profile at each look.
      if (memory.read === undefined || now - memory.read >= AUTO_UPDATE_PERIOD_MS) this.deps.remember({ ...memory, read: now })
      return
    }
    // A copy that never read a feed starts counting now: a first launch without a network says nothing.
    if (memory.read === undefined) return this.deps.remember({ ...memory, read: now })
    if (now - memory.read > UPDATE_STALE_AFTER_MS) {
      this.expiredAt = memory.read
      this.tellExpired()
    }
  }

  /**
   * The update downloaded in this run, dropped when the feed just read lists it as withdrawn (app-update.ts, `dropWithdrawn`); or the one the last
   * run dropped at its quit, still to be told (`Settings.updateNotices.dropped`).
   */
  private async dropWithdrawn(answer: FeedAnswer): Promise<DroppedUpdate | undefined> {
    const installer = this.deps.installer?.() ?? null
    if (answer.ok && installer?.dropWithdrawn) {
      const outcome = await installer.dropWithdrawn(withdrawnVersions(answer.json))
      if (outcome.kind !== 'kept') return { version: outcome.version, failed: outcome.kind === 'failed' }
    }
    const remembered = cleanUpdateNotices(this.deps.settings().updateNotices).dropped
    return remembered ? { version: remembered, failed: false } : undefined
  }

  /** Shows the notice of the offer that waits, when its rules and a window allow it; true when it was shown. Asks nothing of the network. */
  offer(): boolean {
    // The offer goes first, a flaw or a withdrawal above all; the old feed is told alone only when no notice of an offer comes.
    return this.showWaiting() || this.tellExpired()
  }

  private showWaiting(): boolean {
    const waiting = this.waiting
    if (!waiting) return false
    const settings = this.deps.settings()
    const memory = cleanUpdateNotices(settings.updateNotices)
    if (!autoUpdateOn(settings, this.deps.platform ?? process.platform)) {
      this.waiting = null
      return false
    }
    const { offer, dropped } = waiting
    if (offer === null) {
      // Nothing else to install: the drop alone is told, once.
      if (!dropped || this.deps.notifyDropped?.({ kind: 'dropped', dropped, ...this.expiredToSay() }) !== true) return false
      this.expiredSaid()
      this.waiting = null
      this.deps.remember(withoutDrop(memory))
      return true
    }
    // A drop is news, told whatever the count and the pause of the version offered with it.
    if (!dropped && !waiting.urgent && !waiting.fixes && noticeGivenUp(offer.version, memory)) {
      this.waiting = null
      return false
    }
    const now = this.deps.now?.() ?? Date.now()
    if (!dropped && noticePaused(offer.version, this.lastShown, now)) return false
    const installer = this.deps.installer?.() ?? null
    const kind = noticeKind(offer, installer, waiting.installable)
    if (kind === null) {
      // A download the user started is under way: its own boxes say how it ends.
      this.waiting = null
      return false
    }
    const version = kind === 'restart' ? installer?.readyVersion() || offer.version : offer.version
    const shown = this.deps.notify({ kind, version, offer, current: this.deps.version, ...(waiting.withdrawn ? { withdrawn: true } : {}), ...(waiting.urgent ? { urgent: true as const } : {}), ...(dropped ? { dropped } : {}), ...this.expiredToSay(), accepted: () => this.accepted(offer.version) })
    if (!shown) return false
    this.expiredSaid()
    this.waiting = null
    this.lastShown = { version: offer.version, at: now }
    // The showings of an urgent notice are not counted: the cap is the ordinary notice's, and takes up where it was.
    if (!waiting.urgent) this.deps.remember(afterNoticeShown(memory, offer.version))
    return true
  }

  /** What the notice of an offer says of the age of the feed: nothing once this run has said it. */
  private expiredToSay(): { expired?: number } {
    return this.expiredAt === null || this.expiredTold ? {} : { expired: this.expiredAt }
  }

  private expiredSaid(): void {
    if (this.expiredAt !== null) this.expiredTold = true
  }

  private tellExpired(): boolean {
    // Not over a download the person started: its notice is the one on screen.
    if (this.deps.installer?.()?.isDownloading()) return false
    if (this.expiredAt === null || this.expiredTold || !autoUpdateOn(this.deps.settings(), this.deps.platform ?? process.platform)) return false
    if (this.deps.notifyExpired?.({ kind: 'expired', since: this.expiredAt }) !== true) return false
    this.expiredTold = true
    return true
  }

  private accepted(version: string): void {
    this.deps.remember(afterNoticeAccepted(cleanUpdateNotices(this.deps.settings().updateNotices), version))
  }

  start(): void {
    const look = () =>
      void this.check()
        .then((outcome) => outcome?.kind === 'failed' && console.warn('[update] background check failed:', outcome.reason))
        .catch((error: unknown) => console.warn('[update] background check crashed:', error))
    const { firstMs, periodMs } = this.deps.delays ?? { firstMs: AUTO_UPDATE_FIRST_DELAY_MS, periodMs: AUTO_UPDATE_PERIOD_MS }
    // Node's timers do not count the time the computer sleeps: the day is read on the wall clock, looked at often enough.
    let lookedAt = Date.now()
    const step = Math.min(periodMs, AUTO_UPDATE_CLOCK_MS)
    const due = () => {
      // The clock is looked at on its own beat, which the first look is not on: that much early still counts as a period.
      if (Date.now() - lookedAt < periodMs - Math.min(firstMs, step / 2)) return
      lookedAt = Date.now()
      look()
    }
    this.timers.push(
      setTimeout(() => {
        lookedAt = Date.now()
        look()
      }, firstMs),
      setInterval(due, step)
    )
    this.unwatch = this.deps.watchFocus?.(() => void this.offer()) ?? null
  }

  stop(): void {
    this.stops += 1
    for (const timer of this.timers) clearTimeout(timer)
    this.timers = []
    this.unwatch?.()
    this.unwatch = null
    this.waiting = null
    this.expiredAt = null
  }
}

/** The feature that commands the look on this system: Windows and Linux have a switch of their own (shared/platform.ts, `autoUpdateKey`). */
export const autoUpdateGate = (platform: string = process.platform): 'auto-update' | 'auto-update-windows' =>
  autoUpdateKey(platform) === 'windowsAutoUpdate' ? 'auto-update-windows' : 'auto-update'

/** The looks (a timer at launch and one a day) run only while "Rechercher les mises à jour automatiquement" is on (the switch of the system: `autoUpdateOn`): the setting off owns no timer. */
export function gateAutoUpdate(gates: FeatureGates, updater: AutoUpdater, platform: string = process.platform): void {
  // Windows and Linux follow their own switch, off by default; macOS follows the one it always had. The other feature is never gated: the unused switch commands nothing.
  gates.gate(autoUpdateGate(platform), {
    start: () => {
      updater.start()
      return () => updater.stop()
    }
  })
}

export interface AutoUpdateHost {
  settings: () => Settings
  /** Writes a patch of the settings of the profile (the memory of the notices). */
  update: (patch: Partial<Settings>) => void
  /** The window the notice may show in now, or null (main/index.ts: the normal window in front, no share, no lock). */
  noticeWindow: () => (InstallContext & { browser: ToastHost }) | null
}

/** The feed over the network: no cookie, no credential, and only what a key of the application signed. */
async function fetchUpdateFeed(url: string): Promise<FeedAnswer> {
  try {
    const response = await net.fetch(url, feedFetchInit(AbortSignal.timeout(FEED_TIMEOUT_MS)))
    return await feedAnswer(url, response, feedSignatureCheck(url))
  } catch (error) {
    return { ok: false, reason: String((error as Error).message ?? error) }
  }
}

/** The same, and only a feed that is not older than the last one accepted for this address (update-fresh.ts). */
export const readUpdateFeed = withFeedFreshness(fetchUpdateFeed)

/**
 * The versions a feed lists as withdrawn, read now (update-quit-check.ts, before the quit installs a downloaded update); null when there is no feed
 * or it gave no valid answer, which is logged with its reason.
 */
export async function withdrawnInFeed(feed: string | null, read: (url: string) => Promise<FeedAnswer> = readUpdateFeed): Promise<string[] | null> {
  if (!feed) return null
  const answer = await read(feed)
  if (answer.ok) return withdrawnVersions(answer.json)
  console.warn(`[update] the feed ${feed} could not be read: ${answer.reason}`)
  return null
}

/** The real thing: the feed over the network (no cookie, no credential), the notice in the sidebar of the window in front. */
export function createAutoUpdater(host: AutoUpdateHost): AutoUpdater {
  return new AutoUpdater({
    settings: host.settings,
    version: app.getVersion(),
    feed: (settings) => currentBackgroundFeed(settings),
    fetchFeed: readUpdateFeed,
    installer: () => updateInstaller(),
    download: async (offer) => {
      const installer = updateInstaller()
      if (!installer?.canInstall()) return
      const outcome = await installer.download(offer.version, offer, true)
      if (outcome.kind === 'failed') console.warn(`[update] ${offer.version} could not be downloaded by itself: ${outcome.reason}`)
    },
    notify: (notice) => {
      const target = host.noticeWindow()
      if (!target) return false
      showUpdateNotice(target, notice, updateInstaller())
      return true
    },
    notifyDropped: (notice) => {
      const target = host.noticeWindow()
      if (!target) return false
      showUpdateNotice(target, notice, updateInstaller())
      return true
    },
    notifyExpired: (notice) => {
      const target = host.noticeWindow()
      if (!target) return false
      showUpdateNotice(target, notice, updateInstaller())
      return true
    },
    remember: (updateNotices) => host.update({ updateNotices }),
    watchFocus: (listener) => {
      app.on('browser-window-focus', listener)
      return () => void app.off('browser-window-focus', listener)
    }
  })
}
