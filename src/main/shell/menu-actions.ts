// The parts of the application menu that open a dialog or reach outside the window: updates, privacy policy, restoring data,
// recording a trace, the documentation. Each takes what it needs from the focused window, so the menu stays a description.

import { constants, existsSync } from 'node:fs'
import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { app, contentTracing, dialog, net, shell, type BrowserWindow } from 'electron'
import { importSource } from '@shared/import-sources'
import { updatesByHand, type PlatformId } from '@shared/platform'
import { browserDataDir, type PathEnv } from '../platform/paths'
import { rememberUpdateLook } from './update-look'
import { exportBookmarks } from './bookmarks-export'
import { exportHistory } from './history-export'
import { restoredState } from '@shared/sidebar'
import { downloadPageUrl, feedAnswer, feedFetchInit, updateOutcome, withdrawnVersions, type FeedAnswer } from '@shared/update-check'
import { UPDATE_NOTICE_MS, droppedUpdateText, expiredFeedText } from '@shared/auto-update'
import { aboutUrl } from '@shared/about'
import { expiredSince } from '@shared/update-feed-date'
import { unreachableFeedReason } from '@shared/update-install'
import { feedSignatureCheck } from './update-signature'
import { withFeedFreshness } from './update-fresh'
import { isStorePackage } from '../platform/windows-store'
import { currentUnpublishedWhenMissing, currentUpdateSources } from './update-source'
import { currentFeedTarget } from './update-target'
import { currentLinuxInstall } from '../platform/linux-install'
import { debAdviser, offerDebUpdate, offerInstall, offerWithdrawn, updateInstaller } from './app-update'
import type { Settings } from '@shared/model'
import type { Browser } from './browser'
import { backUpBeforeRestore } from '../persist'
import type { StateStore } from '../store'
import type { HelpSection } from '@shared/help-document'
import { documentationFolder, gettingStartedPath } from './help-page'
import { exportedCaptures, exportedNotes, finishRestore, openExportFile } from '../export-file'
import { notesFile } from '../notes-store'
import { getLockService } from '../lock-service'
import { syncIsOn } from '../sync/registry'
import { restoreRefusal } from '@shared/lock'
import { getLanguage, t, tp } from '@shared/i18n'

const FEED_TIMEOUT_MS = 10_000

export interface FocusedWindow {
  win: BrowserWindow
  browser: Browser
  store: StateStore
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)

export interface CheckOptions {
  /** Says « Recherche des mises à jour… » in the sidebar while the feed is read (the About window's button says it on itself). */
  searching?: boolean
}

/** Reads the feed: what it answered, or why it did not (no answer at all, or a body that is not a release file). */
async function fetchFeed(feed: string): Promise<FeedAnswer> {
  let response: Response
  try {
    response = await net.fetch(feed, feedFetchInit(AbortSignal.timeout(FEED_TIMEOUT_MS)))
  } catch (error) {
    return { ok: false, reason: unreachableFeedReason(String((error as Error).message ?? error)) }
  }
  try {
    return await feedAnswer(feed, response, feedSignatureCheck(feed))
  } catch (error) {
    // The server answered, with a body that is not JSON (an error page, a file cut short).
    console.warn('[update] the feed is not JSON:', error)
    return { ok: false, reason: t('update-install.le-flux-de-mises-a-jour-est-invalide') }
  }
}

/** The same, and only a feed that is not older than the last one accepted for this address (update-fresh.ts). */
const readFeed = withFeedFreshness(fetchFeed)

/**
 * A Linux copy that is neither an AppImage nor a .deb (`updatesByHand`: a run from the sources, an unpacked build): it reads no update address (update-source.ts) and has no installer, so there is nothing to read and nothing to configure. The box says so
 * in plain words, without the name of a setting nobody has, and offers the download page of the site, where the latest version is.
 */
async function offerManualUpdates(win: BrowserWindow, current: string): Promise<void> {
  const { response } = await dialog.showMessageBox(win, {
    type: 'info',
    message: t('menu-actions.les-mises-a-jour-se-font-a-la-main'),
    detail: t('menu-actions.vous-utilisez-lucium-current-telechargez-la-derniere', { current }),
    buttons: [t('menu-actions.ouvrir-la-page-telecharger'), t('app-update.fermer')],
    defaultId: 0,
    cancelId: 1
  })
  if (response === 0) await shell.openExternal(downloadPageUrl(getLanguage()))
}

/** The feed built into this Windows or Linux build answers 404 (`unpublishedWhenMissing`): said in plain words, with the download page, not as a failure. */
async function offerUnpublishedUpdates(win: BrowserWindow, current: string, feed: string): Promise<void> {
  console.warn('[update] no release file at the built-in address (404):', feed)
  const { response } = await dialog.showMessageBox(win, {
    type: 'info',
    message: t('menu-actions.aucune-mise-a-jour-publiee'),
    detail: t('menu-actions.aucun-fichier-de-mise-a-jour-pour-cette-installation', { current }),
    buttons: [t('menu-actions.ouvrir-la-page-telecharger'), t('app-update.fermer')],
    defaultId: 0,
    cancelId: 1
  })
  if (response === 0) await shell.openExternal(downloadPageUrl(getLanguage()))
}

/** The feed offers nothing newer but is out of date (`expires`): « up to date » cannot be said, and the released versions are one click away. */
async function offerReleasedVersions(win: BrowserWindow, current: string, since: number): Promise<void> {
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    message: t('menu-actions.impossible-de-confirmer-que-lucium-est-a-jour'),
    detail: `${expiredFeedText(since)}\n\n${t('app-update.vous-utilisez-lucium-current', { current })}`,
    buttons: [t('auto-update.voir-les-versions'), t('app-update.fermer')],
    defaultId: 0,
    cancelId: 1
  })
  if (response === 0) await shell.openExternal(aboutUrl('news') as string)
}

/**
 * Lucium → Check for Updates… (and the About window's button): reads the feed, if one is configured, and says what it found. A newer version
 * this run can install (update-source.ts: a built application with a built-in feed) is offered with "Télécharger et installer" (app-update.ts);
 * otherwise its download page opens in the browser. A running version the feed lists as withdrawn is told so, with the version to install. Only
 * ever on the user's demand: nothing here runs by itself.
 */
export async function checkForUpdates({ win, browser }: FocusedWindow, settings: Settings, options: CheckOptions = {}): Promise<void> {
  const current = app.getVersion()
  // A package of the Microsoft Store: the Store updates it, and the download page of the site would install a second copy beside it.
  if (isStorePackage()) {
    await dialog.showMessageBox(win, { type: 'info', message: t('menu-actions.les-mises-a-jour-viennent-du-microsoft-store'), detail: t('settings.cette-version-vient-du-microsoft-store') })
    return
  }
  const sources = currentUpdateSources(settings)
  const feed = sources.check
  let answer: FeedAnswer | null = null
  if (/^https:\/\//i.test(feed)) {
    if (options.searching !== false) browser?.showToast(t('menu-actions.recherche-des-mises-a-jour'))
    answer = await readFeed(feed)
  }
  // The update downloaded in this run, when the feed now lists it as withdrawn, is dropped: the sidebar says so before the box of what the feed offers.
  let droppedText = ''
  if (answer?.ok) {
    const dropped = await updateInstaller()?.dropWithdrawn(withdrawnVersions(answer.json))
    if (dropped && dropped.kind !== 'kept') droppedText = droppedUpdateText({ version: dropped.version, failed: dropped.kind === 'failed' })
  }
  if (answer && !answer.ok && answer.status === 404 && currentUnpublishedWhenMissing(settings, feed)) return offerUnpublishedUpdates(win, current, feed)
  const outcome = updateOutcome(current, feed, answer, currentFeedTarget())
  const expired = answer?.ok && outcome.kind !== 'failed' ? expiredSince(answer.json, Date.now()) : null
  rememberUpdateLook(outcome.kind, false, expired !== null, outcome.kind === 'available' || (outcome.kind === 'withdrawn' && outcome.newer) ? outcome.offer.version : undefined)
  // One notice for both sentences: a second one would take the place of the first. An offer, or a withdrawal, is still shown as it is beside it.
  const stale = expired !== null && outcome.kind !== 'up-to-date' ? expiredFeedText(expired) : ''
  if (stale) browser?.showToast([droppedText, stale].filter(Boolean).join(' '), undefined, UPDATE_NOTICE_MS, { whole: true })
  else if (droppedText) browser?.showToast(droppedText, undefined, UPDATE_NOTICE_MS)
  if (expired !== null && outcome.kind === 'up-to-date') return offerReleasedVersions(win, outcome.current, expired)
  switch (outcome.kind) {
    case 'not-configured':
      if (updatesByHand(process.platform, currentLinuxInstall().packaging)) return offerManualUpdates(win, current)
      await dialog.showMessageBox(win, {
        type: 'info',
        message: t('menu-actions.la-verification-des-mises-a-jour-n-est-pas'),
        detail:
          t('menu-actions.vous-utilisez-lucium-current-cette-version-n', { current }) +
          t('menu-actions.pour-verifier-une-page-de-versions-indiquez-l')
      })
      return
    case 'up-to-date':
      await dialog.showMessageBox(win, { type: 'info', message: t('menu-actions.lucium-est-a-jour'), detail: t('menu-actions.lucium-current-est-la-version-la-plus-recente', { current: outcome.current }) })
      return
    case 'failed':
      await dialog.showMessageBox(win, { type: 'warning', message: t('menu-actions.la-verification-des-mises-a-jour-a-echoue'), detail: outcome.reason })
      return
    case 'withdrawn':
      // Installed from the built-in feed only, like any update (sources.install); offerWithdrawn keeps an older version for the download page.
      return offerWithdrawn({ win, browser }, outcome, sources.install !== null ? updateInstaller() : null)
    case 'available': {
      // A .deb or a .rpm is told, with the command, and never installed (app-update.ts, offerDebUpdate); the feed it reads is the one of its format.
      const deb = debAdviser()
      if (deb && outcome.offer.kind === deb.format) return offerDebUpdate({ win, browser }, outcome.offer, outcome.current, deb)
      // Installed only from the built-in feed (sources.install), and only when the feed names the archive Squirrel downloads.
      const installer = sources.install !== null && outcome.offer.archive ? updateInstaller() : null
      if (installer?.canInstall()) return offerInstall({ win, browser }, outcome.offer, outcome.current, installer)
      const answerBox = await dialog.showMessageBox(win, {
        type: 'info',
        message: t('app-update.la-version-version-est-disponible', { version: outcome.offer.version }),
        detail: t('menu-actions.vous-utilisez-current-cette-version-n-installe-pas', { current: outcome.current }),
        buttons: [t('menu-actions.telecharger-manuellement'), t('menu-actions.plus-tard')],
        defaultId: 0,
        cancelId: 1
      })
      if (answerBox.response === 0) await shell.openExternal(outcome.offer.url)
    }
  }
}

/**
 * Lucium → Exporter les signets (HTML)… : asks whether the Today tabs go in too (no by default), then where the file goes. The sentence
 * that says what was written (or why nothing was) is a notice of the window; a failure to write is a dialog, because the file the user
 * wanted does not exist. `lockedSpaces` are the spaces a lock holds shut now: as from the Settings, nothing is exported while one is.
 */
export async function exportBookmarksFromMenu({ win, browser, store }: FocusedWindow, lockedSpaces: readonly string[]): Promise<void> {
  if (browser.isPrivate()) return
  const asked = await dialog.showMessageBox(win, {
    type: 'question',
    message: t('settings.exporter-les-signets-html'),
    detail: t('menu-actions.les-favoris-les-onglets-epingles-et-les'),
    buttons: [t('menu-actions.exporter'), t('menu-actions.annuler')],
    defaultId: 0,
    cancelId: 1,
    checkboxLabel: t('settings.inclure-aussi-les-onglets-du-jour'),
    checkboxChecked: false
  })
  if (asked.response !== 0) return
  try {
    // The state of every window: with windows of their own, this window's view lists its own Today tabs only.
    const outcome = await exportBookmarks({ win, state: store.root().get(), isPrivate: browser.isPrivate(), lockedSpaces }, { includeToday: asked.checkboxChecked === true })
    if (outcome.path !== null) browser.showToast(outcome.message)
    else if (outcome.message) dialog.showErrorBox(t('menu-actions.export-des-signets-impossible'), outcome.message)
  } catch (error) {
    // The save dialog itself failed: the menu has no caller to hand the error to, so the user is told here, and the log keeps it.
    console.error('[bookmarks] the export failed:', error)
    dialog.showErrorBox(t('menu-actions.export-des-signets-impossible'), String((error as Error).message ?? error))
  }
}

/**
 * Fichier → Exporter l'historique… : the pages of this window's profile in a CSV file the person names. The save dialog is the only question; the
 * sentence that says what was written is a notice of the window, and a failure to write is a dialog, as for the bookmarks. Nothing is read or
 * written before the person has chosen a file.
 */
export async function exportHistoryFromMenu({ win, browser }: Pick<FocusedWindow, 'win' | 'browser'>): Promise<void> {
  try {
    const outcome = await exportHistory({ win, isPrivate: browser.isPrivate(), entries: () => browser.historyEntries() })
    if (outcome.path !== null) browser.showToast(outcome.message)
    else if (outcome.message) dialog.showErrorBox(t('menu-actions.export-de-l-historique-impossible'), outcome.message)
  } catch (error) {
    // The save dialog itself failed: the menu has no caller to hand the error to, so the user is told here, and the log keeps it.
    console.error('[history] the export failed:', error)
    dialog.showErrorBox(t('menu-actions.export-de-l-historique-impossible'), String((error as Error).message ?? error))
  }
}

/**
 * Lucium → Privacy Policy: what leaves the computer, written from what the code does. A summary of every connection; the full list, with the
 * switch and the default of each, is the table "Connections Lucium makes by itself" of the README, which the second button opens (the copy
 * shipped in the resources, or the repository's in development). Keep the two in step.
 */
export function showPrivacyPolicy({ win }: FocusedWindow): void {
  void dialog
    .showMessageBox(win, {
      type: 'info',
      message: t('menu.politique-de-confidentialite'),
      detail: [
        t('menu-actions.lucium-n-a-ni-compte-ni-synchronisation-ni'),
        t('menu-actions.sans-action-de-votre-part-partent-du-reseau'),
        t('menu-actions.a-votre-demande-seulement-le-chrome-web-store'),
        t('menu-actions.la-liste-complete-avec-l-interrupteur-de-chaque')
      ].join('\n\n'),
      buttons: [t('page-dialog.ok'), t('menu-actions.ouvrir-le-readme')],
      defaultId: 0,
      cancelId: 0
    })
    .then(({ response }) => (response === 1 ? openDocumentation('start', 'privacy') : undefined))
    .catch((error: unknown) => console.error('[privacy] the policy or the README could not be shown:', error))
}

/**
 * Help → Restore Data…: replaces the whole state with a saved one (an export, plain or sealed with a passphrase, or a backup of the state file), and the
 * quick notes with the ones an export carries, after a copy of the current state and notes.
 */
export async function restoreData({ win, browser, store }: FocusedWindow): Promise<void> {
  // A private window keeps nothing and refuses the restoration: say so rather than let a passphrase be asked for nothing.
  if (browser.isPrivate()) {
    dialog.showErrorBox(t('menu-actions.restauration-impossible'), t('menu-actions.les-donnees-ne-se-restaurent-pas-depuis-une'))
    return
  }
  // A restore replaces every space, the locked ones too: it waits for them to be unlocked, as an export does. Said before a file is asked for.
  const refusal = (): string | null => restoreRefusal(getLockService()?.lockedSpaces() ?? [])
  const locked = refusal()
  if (locked !== null) {
    dialog.showErrorBox(t('menu-actions.restauration-impossible'), locked)
    return
  }
  const picked = await dialog.showOpenDialog(win, {
    title: t('menu-actions.restaurer-les-donnees'),
    message: t('menu-actions.choisissez-une-exportation-d-lucium-chiffree'),
    defaultPath: app.getPath('userData'),
    properties: ['openFile', 'showHiddenFiles']
  })
  const [path] = picked.filePaths
  if (picked.canceled || !path) return
  // A sealed export asks for its passphrase in a panel of the window; the phrase is checked against the file and kept nowhere.
  const opened = await openExportFile(path, (previous) => browser.askPassphrase(t('menu-actions.exportation-chiffree'), t('menu-actions.saisissez-la-phrase-secrete-choisie-pour-ce'), previous))
  if (!opened.ok) {
    if (!opened.cancelled) dialog.showErrorBox(t('menu-actions.restauration-impossible'), opened.message)
    return
  }
  const saved: unknown = opened.value
  const state = restoredState(saved)
  if (!state) {
    dialog.showErrorBox(t('menu-actions.restauration-impossible'), t('menu-actions.ce-fichier-n-est-pas-une-exportation-ou-une'))
    return
  }
  // The reducer holds every script back (`state/restore`): count the ones that will wait, so that the question says so.
  const scripts = state.boosts.filter((b) => b.js.trim() !== '').length
  // The quick notes the file carries (an export made while they were on) are put back too, in the same confirmation; a file without any leaves them alone.
  const notes = exportedNotes(saved)
  const answer = await dialog.showMessageBox(win, {
    type: 'warning',
    message: t('menu-actions.restaurer-spaces-et-tabs', { spaces: tp('arc-summary.spaces', state.spaces.length), tabs: tp('arc-summary.tabs', state.tabs.length) }),
    detail:
      t('menu-actions.vos-espaces-onglets-dossiers-favoris-retouches') +
      `\n\n${t('menu-actions.surveiller-des-pages-les-commandes-par-adresse-et-la-recherche-des-mises-a-jour-restent')}` +
      (syncIsOn() ? `\n\n${t('menu-actions.restaurer-synchro')}` : '') +
      (notes ? `\n\n${tp('menu-actions.restaurer-notes', notes.length)}` : '') +
      (scripts > 0 ? `\n\n${tp('menu-actions.javascript-de-retouches-restaure', scripts)}` : ''),
    // Not `menu.annuler`: its English wording is the Edit menu's “Undo”.
    buttons: [t('menu-actions.restaurer'), t('menu-actions.annuler')],
    defaultId: 1,
    cancelId: 1
  })
  if (answer.response !== 0) return
  // The copies come first (state.json, then notes.json): if one cannot be made, the data about to be replaced would exist nowhere else, so nothing is restored.
  const done = finishRestore(
    {
      refusal,
      backUpState: () => backUpBeforeRestore(() => store.flush(), join(app.getPath('userData'), 'state.json')),
      notes: notesFile(),
      applyState: () => browser.dispatch({ type: 'state/restore', state })
    },
    notes,
    exportedCaptures(saved, notes ?? [])
  )
  if (!done.ok) dialog.showErrorBox(t('menu-actions.restauration-impossible'), done.message)
  else if (done.warning !== undefined) dialog.showErrorBox(t('notes.restauration-incomplete'), done.warning)
}

let recording = false
export const isRecordingTrace = (): boolean => recording

/** Help → Troubleshooting → Record Trace: Chromium's tracing, saved as a Perfetto trace (ui.perfetto.dev opens it). */
export async function recordTrace({ win }: FocusedWindow, changed: () => void): Promise<void> {
  try {
    if (!recording) {
      // The trace covers every category and may hold what the pages and the machine showed it: the user is told before it starts, and Cancel is the default.
      const answer = await dialog.showMessageBox(win, {
        type: 'warning',
        message: t('menu-actions.enregistrer-une-trace-du-navigateur'),
        detail: t('menu-actions.la-trace-couvre-toutes-les-categories-d'),
        // Its own Cancel: the English wording of `menu.annuler` is the Edit menu's “Undo”.
        buttons: [t('menu-actions.demarrer-l-enregistrement'), t('menu-actions.annuler')],
        defaultId: 1,
        cancelId: 1
      })
      if (answer.response !== 0) return
      await contentTracing.startRecording({ included_categories: ['*'] })
      recording = true
      changed()
      await dialog.showMessageBox(win, {
        type: 'info',
        message: t('menu-actions.enregistrement-de-la-trace-en-cours'),
        detail: t('menu-actions.faites-ce-que-vous-voulez-examiner-puis')
      })
      return
    }
    // The panel itself says what the file holds and where it is suggested (macOS shows `message` above the name), so that the warning of the start is not the only one.
    const saved = await dialog.showSaveDialog(win, {
      title: t('menu-actions.enregistrer-la-trace'),
      message: t('menu-actions.la-trace-contient-les-adresses-des-pages-visitees'),
      defaultPath: join(app.getPath('desktop'), `lucium-trace-${stamp()}.json`)
    })
    // Cancelling leaves the recording running: stopping it without a place to put it would lose it.
    if (saved.canceled || !saved.filePath) return
    const path = await contentTracing.stopRecording(saved.filePath)
    recording = false
    changed()
    shell.showItemInFolder(path)
  } catch (error) {
    recording = false
    changed()
    dialog.showErrorBox(t('menu-actions.trace-impossible'), String((error as Error).message ?? error))
  }
}

let helpOpener: ((section: HelpSection) => void) | null = null

/** Told once at start-up how to show the help page in a window of the application: a menu has no window of its own to give. */
export function setHelpOpener(open: ((section: HelpSection) => void) | null): void {
  helpOpener = open
}

/**
 * Help → Getting Started (the help page: the README in the language of the interface, at `section`) and Help → Documentation (the folder, opened by
 * the system). Both ship in the application's resources.
 */
export async function openDocumentation(what: 'start' | 'folder', section: HelpSection = 'start'): Promise<void> {
  const target = what === 'folder' ? documentationFolder() : gettingStartedPath()
  let failure = ''
  if (what === 'folder') failure = await shell.openPath(target)
  else {
    try {
      // Read now, so that a missing file is said here rather than by an empty page.
      await access(target, constants.R_OK)
      if (helpOpener === null) throw new Error('the help page cannot be shown yet')
      helpOpener(section)
    } catch (error) {
      console.error('[help] the help page could not be opened:', error)
      failure = error instanceof Error ? error.message : String(error)
    }
  }
  if (failure) dialog.showErrorBox(t('menu-actions.documentation-introuvable'), `${target}\n\n${failure}`)
}

/** The folder where Lucium looks for another browser's data, for the file chooser of the import sheet. */
export function importFolderOf(sourceId: string, home: string, platform: PlatformId = 'darwin', paths: Omit<PathEnv, 'home'> = {}): string {
  const def = importSource(sourceId)
  if (def?.kind === 'html') return join(home, 'Downloads')
  if (def?.kind === 'safari') return join(home, 'Library/Safari')
  // A browser whose folder this system does not know: the file chooser opens in the home folder.
  return (def && browserDataDir(def, platform, { ...paths, home }, existsSync)) || home
}
