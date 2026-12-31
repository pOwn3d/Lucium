// The sheets a launch may open on its own, once the window is up: the first-launch guide of a new profile (N1), and the news of an update (N9). Never both
// (a first launch has no "before"), never over a state that existed (`newProfile`: no state file at the launch), and nothing here reaches the network: the news are the
// changelog that the build put in the application.

import { getLanguage, type Language } from '@shared/i18n'
import type { OverlayRequest } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { shouldOfferRestore } from '@shared/session-restore'
import { whatsNewDecision, whatsNewSheetOf } from '@shared/whats-new'
import changelog from '../../../CHANGELOG.md?raw'
import changelogFr from '../../../CHANGELOG.fr.md?raw'

/**
 * The sheet of the news for a version, as the overlay is asked for it (Aide › Nouveautés passes `fromUpdate` false), in the language of the
 * interface: the French changelog for French, else the English one, which is also the fallback when the French one lacks the version.
 */
export function whatsNewRequest(version: string, fromUpdate: boolean, language: Language = getLanguage()): OverlayRequest {
  const french = language === 'fr' ? whatsNewSheetOf(changelogFr, version, fromUpdate) : null
  return { panel: 'whatsnew', sheet: french && french.sections.length > 0 ? french : whatsNewSheetOf(changelog, version, fromUpdate) }
}

export interface LaunchHost {
  /**
   * No state file existed when this launch started (store.ts `readState`, `fresh`): a new profile. What the file says cannot tell it, since an older
   * file has none of the newer flags: a profile with tabs is never taken for a new one.
   */
  newProfile: boolean
  settings(): Pick<Settings, 'welcomeDone' | 'whatsNewSheet' | 'lastSeenVersion' | 'firstLaunchDone' | 'firstRunStep'>
  update(patch: Partial<Pick<Settings, 'welcomeDone' | 'lastSeenVersion' | 'firstLaunchDone' | 'firstRunStep'>>): void
  open(request: OverlayRequest): void
  /**
   * Whether the layer took the request just made (its panel is the one on screen): the shell refuses a panel while the application is locked or a page's
   * dialog waits for its answer, and a request it refused is a sheet nobody saw. Absent in the tests of the sheets above: the request is then taken.
   */
  shown?(request: OverlayRequest): boolean
  /**
   * What the sign of a clean exit said at this launch (clean-exit.ts), for « Reprendre où vous en étiez ? »: the sheet opens when the last run ended abnormally and
   * no other sheet opens first. Absent in the engine test and in the tests of the sheets above, which have none.
   */
  recovery?: {
    abnormal: boolean
    /** How many tabs of the day the person could choose over, the tabs of a locked space left out. */
    offerable(): number
    appLocked(): boolean
  }
}

/** This run of the application opened the questions or the guide of a first launch: it is the person's first session (SPEC § 19.5). */
let firstSession = false

/** True during the first session of a new profile: no suggestion is offered then, and the next launch is free of that. */
export const isFirstSession = (): boolean => firstSession

/** Forgets the first session; for the tests, which share the module. */
export function resetFirstSessionForTest(): void {
  firstSession = false
}

/**
 * Opens the sheet this launch calls for, if any, and notes in the state that it was seen.
 *
 * The first-launch guide (FirstLaunchSheet) opens by itself on a new profile, once (decision of 3 November 2026): `firstLaunchDone` is written
 * as soon as the layer has taken the request, with the version as seen, so that the news does not follow it at the
 * next launch. A sheet the layer did not take is noted as seen by nothing: a flag written for a sheet nobody saw would lose it for good (the next
 * launch of that profile is no first launch). There is no setting for it: a
 * new profile has only the defaults, so a switch could never be turned off before the one launch it would decide. It is the one welcome of the
 * application. An existing profile does not see it by itself (Aide › Prise en main › Premier lancement opens the guide), whatever its file says: a file written
 * before the flags existed has `welcomeDone` false (the default) and no `lastSeenVersion`, and it is still a profile that was used (decision of 3 November 2026).
 */
export function showLaunchSheet(host: LaunchHost, version: string): 'launchchoices' | 'firstlaunch' | 'whatsnew' | 'restore' | null {
  const shown = chooseLaunchSheet(host, version)
  if (shown === 'launchchoices' || shown === 'firstlaunch') firstSession = true
  if (shown !== null || !host.recovery) return shown
  // After an abnormal exit, and only when no other sheet took the launch (the news of an update, a first launch): one sheet at a time.
  const facts = { abnormal: host.recovery.abnormal, newProfile: host.newProfile, appLocked: host.recovery.appLocked(), offerable: host.recovery.abnormal ? host.recovery.offerable() : 0 }
  if (!shouldOfferRestore(facts)) return null
  host.open({ panel: 'restore' })
  return 'restore'
}

/** Asks the layer for a sheet; false, with a line that names it, when the layer did not take it. */
function openSheet(host: LaunchHost, request: OverlayRequest): boolean {
  host.open(request)
  if (host.shown === undefined || host.shown(request)) return true
  console.warn(`[launch] the sheet "${request.panel}" was not taken by the layer of the panels: it is not noted as seen`)
  return false
}

function chooseLaunchSheet(host: LaunchHost, version: string): 'launchchoices' | 'firstlaunch' | 'whatsnew' | null {
  const settings = host.settings()
  // The two questions of a new profile (LaunchChoicesSheet), at every launch until answered: the step stays, so a sheet closed without an answer
  // comes back. Its answer opens the guide, or restarts and leaves the step at 'guide'.
  if (settings.firstRunStep === 'choices') {
    if (!openSheet(host, { panel: 'launchchoices' })) return null
    host.update({ welcomeDone: true, lastSeenVersion: version })
    return 'launchchoices'
  }
  if (settings.firstRunStep === 'guide' || (host.newProfile && !settings.firstLaunchDone)) {
    if (!openSheet(host, { panel: 'firstlaunch' })) return null
    host.update({ firstLaunchDone: true, firstRunStep: 'done', welcomeDone: true, lastSeenVersion: version })
    return 'firstlaunch'
  }

  const decision = whatsNewDecision({ enabled: settings.whatsNewSheet, last: settings.lastSeenVersion, current: version })
  if (decision === 'none') return null
  if (decision === 'record') {
    host.update({ lastSeenVersion: version })
    return null
  }
  const request = whatsNewRequest(version, true)
  // A version with no notes has nothing to show: it is noted as seen, and no empty sheet opens.
  if (request.panel === 'whatsnew' && request.sheet.sections.length === 0) {
    host.update({ lastSeenVersion: version })
    return null
  }
  if (!openSheet(host, request)) return null
  host.update({ lastSeenVersion: version })
  return 'whatsnew'
}

/** The sheet comes this long after the layer of the panels has drawn its first page, so that the window is seen first. */
export const LAUNCH_SHEET_DELAY_MS = 600

/**
 * Watches the first page of a layer from this call on, which must come before its load starts, and answers how to be told that it is drawn: at once
 * when it already is. Neither `isLoading()` nor a `did-finish-load` listened to later says it: the event does not come twice, and a layer can be past
 * it while its contents still answer that they load, which left the sheet waiting for good.
 */
export function watchFirstLoad(contents: { once(event: 'did-finish-load', listener: () => void): unknown }): (listener: () => void) => void {
  let loaded = false
  const waiting: Array<() => void> = []
  contents.once('did-finish-load', () => {
    loaded = true
    for (const listener of waiting.splice(0)) listener()
  })
  return (listener) => {
    if (loaded) listener()
    else waiting.push(listener)
  }
}

/** What the timer of the launch sheet reads of the window and of the layer of its panels. */
export interface LaunchSheetTarget {
  /** The window is gone (closed by the user, or by a quit, before the timer ran). */
  windowGone(): boolean
  /** Calls back once the layer has drawn its first page, at once if it already has (`watchFirstLoad`). */
  whenLayerLoaded(listener: () => void): void
}

/**
 * Shows the launch sheet a moment after the layer of the panels is ready. A window closed meanwhile (a quit within the first seconds, a private or a
 * guest window closed at once) gets nothing: opening a panel on it reads the bounds of a destroyed window, which throws "Object has been destroyed"
 * out of the timer, where nothing catches it.
 */
export function scheduleLaunchSheet(target: LaunchSheetTarget, show: () => void, delayMs = LAUNCH_SHEET_DELAY_MS): void {
  target.whenLayerLoaded(() => {
    setTimeout(() => {
      if (target.windowGone()) return
      show()
    }, delayMs)
  })
}
