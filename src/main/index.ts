import { existsSync, realpathSync } from 'node:fs'
import { BROWSER_WINDOW_MIN } from '@shared/ui-scale'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// First: how the catalogues of the interface are read, before any module can ask for a text.
import './catalogues'
import * as electronModule from 'electron'
import { app, BrowserWindow, clipboard, dialog, nativeTheme, powerMonitor, protocol, safeStorage, screen, shell, systemPreferences, WebContentsView, type WebContents, type WebPreferences } from 'electron'
import { sweepStaleCopiesSoon } from './importers/sqlite'
import { ElectronEngine } from './engine/electron-engine'
import { watchSheets } from './engine/window-sheets'
import { setInternalPagesHome } from './engine/internal-pages'
import { appRoots } from './shell/surface-guard'
import { componentsOf, installWidevine } from './engine/widevine'
import { applyProtectedVideos, followProtectedVideos, protectedVideosOff } from './engine/protected-videos'
import { peekWindowManager } from './shell/window-manager-holder'
import { errorJournal, JOURNAL_NAME } from './error-journal'
import { errorLog, installErrorLog } from './error-log'
import { showSystemNotice } from './shell/system-notice'
import { systemDifferentiate, systemDifferentiateSource } from './shell/system-differentiate'
import { systemScrollBars, systemScrollBarsSource } from './shell/system-scroll-bars'
import { applyGpuChoice, applySoftwareDrawing, followGraphicsSettings, softwareDrawingChosen } from './engine/software-drawing'
import { readGraphicsCards } from './engine/graphics-cards'
import { applyDownloadStreams } from './engine/single-stream'
import { HistoryBook } from './history'
import { PageIndexBook, followIndexSettings, setPageIndex } from './page-index'
import { Browser } from './shell/browser'
import { containersNamedBeforeRestore, mayDeleteBackgroundMedia, readSessionCopies, sweepBackgroundMedia } from './shell/background-media-sweep'
import { removeRetiredFiles } from './retired-files'
import { followAppIcon, loadIcon, takeAppIconOffForUpdate } from './shell/app-icon'
import { recordKeyring } from './keyring-state'
import { followAppearance } from './shell/appearance'
import { currentPlatform } from './platform'
import { createAutoUpdater, gateAutoUpdate, withdrawnInFeed } from './shell/auto-update'
import { panelWindowBackground } from '@shared/panel-window'
import { cleanUpdateNotices, noticeWindowAllowed } from '@shared/auto-update'
import { followWaitingVersion } from './shell/update-look'
import { FeatureGates } from './shell/feature-gate'
import { LittleShortcut, gateLittleShortcut, reportLittleShortcutTaken } from './shell/little-shortcut'
import { PRIVILEGED_SCHEMES } from '@shared/privileged-schemes'
import { persistableState } from '@shared/sidebar'
import { profileRecordsHistory } from '@shared/profiles'
import { guardOwnSession } from './engine/session-hooks'
import { SessionWriter, gateWindowMemory, readSession } from './shell/session'
import { recoverMissingProfiles } from './shell/recover-profiles'
import { selectionOfSaved, sessionWindowCount } from '@shared/window-session'
import { privateWindowNumbers } from '@shared/window-share'
import { registerIpc } from './shell/ipc'
import { installAppMenus } from './shell/app-menu-wiring'
import { createOwnWindows } from './shell/own-windows-wiring'
import { installPasswordVault } from './shell/password-wiring'
import { installPasskeys } from './shell/passkeys'
import { installImportService } from './shell/import-wiring'
import { openDebugPanelSoon } from './shell/dev-aids'
import { installAnnotation } from './shell/annotate-wiring'
import { textWindow } from './shell/text-translate-window'
import { installExtensionWindowLock } from './shell/extension-window-lock'
import { installWebApps } from './shell/web-apps-wiring'
import { holdForLaunchFolders } from './shell/launch-extensions'
import { createWindowManager, followDockClicks, openExtensionWindows } from './shell/windows-wiring'
import { installExternalLinks } from './shell/external-links-wiring'
import { SpotlightClicks } from './shell/spotlight'
import { installSpotlight } from './shell/spotlight-wiring'
import { applyLanguage, getLanguage, setKeyPlatform, t } from '@shared/i18n'
import { downloadPageUrl } from '@shared/update-check'
import { platformOf, autoInstallOn, autoUpdateOn } from '@shared/platform'
import { firstControlsOverlay } from '@shared/window-controls'
import { WaitingLinks } from '@shared/waiting-links'
import { followSpellChecking, holdSpellDictionaries } from './shell/page-commands'
import { MAIN_WINDOW_ID } from './shell/windows'
import { OnDemandView } from './shell/on-demand-view'
import { loadSurface, type Surface } from './shell/surface-load'
import { watchClientCertificates, type CertificateDesk } from './shell/certificates'
import { isPrimaryInstance } from './shell/single-instance'
import { announcePersistenceNotices, newestCopyAt } from './shell/announce-persistence'
import { reportPersistenceNotice } from './persistence-notices'
import { OfflineCopies, followReadLater, setOfflineCopies } from './offline-copies'
import { copyBeforeRestore, lastSetAsideAt } from './persist'
import { initScrollMemory } from './scroll-memory-store'
import { initTabHistory } from './tab-history-store'
import { initDownloadHistory } from './download-history-store'
import { scheduleLaunchSheet, showLaunchSheet, watchFirstLoad } from './shell/launch-sheets'
import { noteCleanExit, noteLaunch } from './shell/clean-exit'
import { heldGapMs } from '@shared/clock-jump'
import { ClockWatch, LAST_SEEN_EVERY_MS, LAST_SEEN_FILE, diskClockIo, setClockWatch } from './shell/clock-watch'
import { shownState } from './shell/lock-state'
import { offerableTabCount } from '@shared/session-restore'
import { SessionBackups, gateBackups, setSessionBackups } from './shell/backups'
import { configureUserScripts } from './userscripts'
import { configureNotes } from './notes-store'
import { BackupFiles } from './backup-store'
import { noteSkippedCopy, tellSkippedCopy } from './profile-copy-skipped'
import { liveTokenStore } from './shell/live-tokens-electron'
import { followLiveTokens } from './shell/live-tokens'
import { describeReason, logUncaughtExceptions, logUnhandledRejections } from './rejection-log'
import { LockService, NO_TOUCH_ID, setLockService, type PowerEvent } from './lock-service'
import { LockStore } from './lock-store'
import { STATE_VERSION } from '@shared/model'
import { setMacFolderSync, setSyncService } from './sync/registry'
import { guardSyncMemory } from './sync/state-guard'
import { createMacFolderSync, createSyncService, SYNC_FILES } from './sync/sync-wiring'
import { SyncStore } from './sync/sync-store'
import type { SessionHost } from './sync/apply-snapshot'
import { restoreRefusal } from '@shared/lock'
import { createBlockHandlerFollower } from './block-handlers'
import { lastWindowClosedStep } from './window-lifecycle'
import { installQuitFlow, prepareQuitForUpdate } from './shell/quit-flow'
import { KEEP_WINDOWS_MARKER, keepWindowsAsked, takeKeepWindows } from './shell/keep-windows-once'
import { RenderingWatch, setRenderingWatch } from './shell/rendering-watch'
import { installSoftwareRendering, setSettingsRestart, SoftwareRestart } from './shell/software-rendering'
import { noExtensionsFromArgv, tabsAsleepFromArgv } from '@shared/launch-flags'
import { createUpdatePreparation, flushForCopy } from './shell/update-prepare'
import { copyProfile, copiesDirBeside } from './profile-copy'
import { KeptCopies, setKeptCopies } from './kept-copies'
import { PROFILE_COPIES_DIR } from '@shared/profile-copy'
import { createUpdateInstaller, installerAtQuit, setDebAdviser, setUpdateInstaller, updateInstaller } from './shell/app-update'
import { createWindowsUpdateInstaller, sweepInstallerLeftoverAtLaunch } from './shell/windows-update-real'
import { createAppImageUpdateInstaller } from './shell/appimage-update'
import { createDebAdviser } from './shell/deb-update-real'
import { currentLinuxInstall } from './platform/linux-install'
import { removePreviousAppImage } from './update-appimage-file'
import { installPrepareBeforeQuit, installUpdateQuitCheck } from './shell/update-quit-check'
import { currentUpdateSources } from './shell/update-source'
import { dropDevelopmentEnv, isBuiltApp, isSmokeRun, readDevelopmentEnv, refusalMessage, refusedSwitches, smokeWindowOptions } from './runtime'
import { refuseLaunch, refuseTamperedLaunch } from './launch-refusal'
import { offerMoveToApplications, runsFromImage } from './shell/applications-folder'
import { noteStart, noteStarted, offerRecovery, STARTED_AFTER_MS, STARTS_BEFORE_OFFER } from './shell/startup-guard'
import { checkUnpackedFiles, tamperedMessage } from './unpacked-integrity'
import { DEMO_HOST_RULES, demoLaunchOf, demoOverlayRequest, demoSettingsPatch, demoUpdateOffer } from '@shared/demo-state'
import { startDemo } from './shell/demo-answers'
import { isDemoBuild } from './shell/demo-build'
import { formatMarker } from '@shared/perf-core'
import { readState, StateStore, WindowView } from './store'
import { QUIT_CLEAR_MARKER, launchReplayDeps, replayQuitClear } from './shell/quit-clear'
import { settingsPath } from '@shared/settings-path'
import { selectionOf } from '@shared/window-selection'
import { TRAFFIC_LIGHTS } from '@shared/ipc'
import { localFileUrl } from '@shared/local-documents'
import { followAppCommands } from './shell/app-command'
import { openedCommunityFile } from './shell/community-open'

// The built application starts with none of the switches that hand the profile to the command line (the engine test, the DevTools protocol, the
// ones that weaken TLS or the keychain: runtime.ts): the launch says which one and ends here, before the instance lock and before anything is read.
// On macOS a launch nobody can read gets a box of the system as well, and still ends at once.
// It ends at once, except for an AppImage whose AppRun added `--no-sandbox` on a screen: a person who double-clicked it has no terminal to read the line
// in, and Electron opens no box before `ready`, so the end waits for a box of the system (launch-refusal.ts) and nothing else of the launch runs.
/** How many `will-quit` handlers the application may hold (about fifteen today; room for the next ones, but a leak made at each call still shows). */
const WILL_QUIT_LISTENERS_MAX = 24
const refused = refusedSwitches(process.argv)
if (refused.length > 0) {
  console.error(refusalMessage(refused))
  refuseLaunch(refused)
}
// The built application also refuses to start when a script app.asar leaves outside itself (the preloads) is not the file the archive was made with: the fuse
// of the archive does not read those (unpacked-integrity.ts). Nothing else of the launch runs: no instance lock, no profile read.
const tampered = isBuiltApp() && refused.length === 0 ? checkUnpackedFiles(process.resourcesPath) : []
if (tampered.length > 0) {
  console.error(tamperedMessage(tampered))
  refuseTamperedLaunch()
}
// The engine test: from the sources only (runtime.ts).
const smoke = isSmokeRun(process.argv)
// The demonstration of the captures (`--demo-state=<zone>:<state>`, docs/demo-state.md): made-up data in a temporary profile, outside the engine test. A flag that is badly
// written, or a data folder that is not a temporary one, ends the launch before anything is read or written; no flag leaves the run exactly as it was.
const realPathOf = (path: string): string => {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}
const demoLaunch = refused.length === 0 ? demoLaunchOf({ argv: process.argv, smoke, userData: realPathOf(app.getPath('userData')), tempRoot: realPathOf(tmpdir()), windows: process.platform === 'win32', published: isBuiltApp() && !isDemoBuild() }) : ({ kind: 'absent' } as const)
const demo = demoLaunch.kind === 'ready' ? demoLaunch.selection : null
if (demoLaunch.kind === 'refused') console.error(`[demo] refused: ${demoLaunch.reason}`)
if (demo) {
  startDemo(demo)
  // No question to the keychain of the Mac (a system dialog nobody could answer), and no name that resolves: nothing leaves the machine, whatever asks.
  app.commandLine.appendSwitch('use-mock-keychain')
  app.commandLine.appendSwitch('host-resolver-rules', DEMO_HOST_RULES)
}
// The built application ignores LUCIUM_ANNOTATE, LUCIUM_UPDATE_FEED and the variables of the tests: they are taken out of the environment before anything reads them.
dropDevelopmentEnv()
const platform = currentPlatform()
// Windows shows a notification under the application whose shortcut carries the identifier of the process: said before anything can raise one.
platform.declareAppUserModelId(app)
// Outside the engine test (which must fail on it), a promise nobody handled is written to the log instead of opening Electron's alert.
if (!smoke) logUnhandledRejections()
// The same for an exception nothing caught; the policy (go on, write it, tell once) is in rejection-log.ts. The notice needs a window: main() sets it.
let tellUncaughtException: () => void = () => {}
if (!smoke) logUncaughtExceptions(process, undefined, undefined, () => setTimeout(() => tellUncaughtException(), 0))

// « Dessiner sans la carte graphique » (engine/software-drawing.ts): the engine takes it before the application is ready only.
try {
  applySoftwareDrawing({ userDataDir: app.getPath('userData'), app })
} catch (error) {
  console.error('[gpu] the choice to draw without the graphics card could not be applied:', error)
}
// « Carte graphique » (Settings.gpuChoice): a switch of the engine, also taken before the application is ready only.
try {
  applyGpuChoice({ userDataDir: app.getPath('userData'), app })
} catch (error) {
  console.error('[gpu] the choice of the graphics card could not be applied:', error)
}

// « Vidéos protégées » (engine/protected-videos.ts): off, the component updater of the DRM build is stopped, which only a switch set now does.
try {
  applyProtectedVideos({ userDataDir: app.getPath('userData'), app, drm: componentsOf(electronModule) !== null })
} catch (error) {
  console.error('[widevine] the choice about protected videos could not be applied:', error)
}

// Big files are fetched in several requests, except when downloads may be resumed after a restart: that needs each file written from its first
// byte to its last (see engine/single-stream.ts). Chromium decides it before the settings are read: the only thing looked at here is whether the file of the resume records exists (it exists only if the
// setting was turned on). Nothing else is read or written for the resumption while it is off. The engine test asks for it in its own suites.
try {
  const only = process.env['LUCIUM_SMOKE_ONLY'] ?? ''
  applyDownloadStreams({
    userDataDir: app.getPath('userData'),
    exists: existsSync,
    commandLine: app.commandLine,
    force: smoke && (only === '' || only === 'downloadresume')
  })
} catch (error) {
  console.error('[downloads] cannot decide whether downloads run in a single stream; downloads will not be recorded for a resumption:', error)
}

// No switch turns IPv6 off: `disable-ipv6`, which the DRM build was given for the `.local` hosts of a home network, is a name Chromium no
// longer reads (the engine's binary does not hold it), so it changed nothing. What a switch must be to be set here: src/main/chromium-switches.test.ts.
// `pnpm perf` (scripts/perf.mjs) runs the application as the engine test does, offline and in a data folder of its own, but with the gates that
// the engine test leaves out started, since they are part of what it measures (see smoke-perf.ts).
const measuring = smoke && process.env['LUCIUM_SMOKE_ONLY'] === 'perf'

// A test run drives menus that reveal files in the Finder or open links in other applications. It must never do that on the machine
// of whoever runs it (one run used to leave dozens of Finder windows behind): these calls only leave a line in the log.
if (smoke) {
  const skipped = (what: string) => console.log(`[smoke] skipped ${what}`)
  const quiet = shell as unknown as { showItemInFolder: (path: string) => void; openPath: (path: string) => Promise<string>; openExternal: (url: string) => Promise<void> }
  quiet.showItemInFolder = (path) => skipped(`showItemInFolder ${path.split('/').pop() ?? ''}`)
  quiet.openPath = async (path) => (skipped(`openPath ${path.split('/').pop() ?? ''}`), '')
  quiet.openExternal = async (url) => skipped(`openExternal ${url.split(':')[0]}:`)
  // Nor may it ask the macOS keychain for the key that encrypts the safeStorage of its throw-away profile: that opens a system dialog nobody is there to answer
  // (the first use of safeStorage then blocks the whole run). Chromium's stand-in keychain holds a key of its own, in memory.
  app.commandLine.appendSwitch('use-mock-keychain')
}

// macOS delivers links from other apps before the window exists: keep them until the browser is ready. Elsewhere they are in the command line
// of the first launch, which is also where a person who starts the program with addresses puts them, on every system (a second launch hands its own
// to the first one, see 'second-instance').
const pendingExternalUrls = new WaitingLinks(platform.commandLineLinks(process.argv))
let openExternalUrl: ((url: string) => void) | null = null
let flushDeferredLinks: () => void = () => {}
// A click on a Spotlight result comes back as an activity of the application, possibly before it is ready (shell/spotlight.ts).
const spotlightClicks = new SpotlightClicks()
app.on('continue-activity', (event, type, userInfo) => {
  if (spotlightClicks.heard(type, userInfo)) event.preventDefault()
})
app.on('open-url', (event, url) => {
  event.preventDefault()
  if (openExternalUrl) openExternalUrl(url)
  else pendingExternalUrls.add(url)
})
// The Finder hands the files it opens with Lucium (a double-click on a page, « Ouvrir avec », the icon of the Dock) by their path, not as a link: they take
// the way of the links, as a `file:` address. Like 'open-url', this has to be heard before the application is ready.
app.on('open-file', (event, path) => {
  event.preventDefault()
  // A Tweak file opens the import sheet of the settings (never a tab, and nothing is switched on): shell/community-open.ts.
  if (openedCommunityFile.offer(path)) return
  const url = localFileUrl(path)
  if (url === null) return console.warn(`[links] ignored a file Lucium does not open: ${path.split('/').pop() ?? ''}`)
  if (openExternalUrl) openExternalUrl(url)
  else pendingExternalUrls.add(url)
})

// One running Lucium per profile directory: a second launch hands its links to the first, and starts nothing (see the end of this file).
// The engine test needs a data folder of its own (--user-data-dir=): without one it is refused, and ends with code 1.
// A refused launch asks for no lock: it must not take the place of the application, nor hand anything to the one that runs.
// The demonstration runs in a data folder of its own, beside the application of the person, as the engine test does: it asks for no lock.
const primaryInstance = refused.length === 0 && tampered.length === 0 && demoLaunch.kind !== 'refused' && (demo ? true : isPrimaryInstance(smoke, () => app.requestSingleInstanceLock(), process.argv))
if (!primaryInstance) {
  // A refused launch (a switch, or an unpacked script that is not the one built) is already on its way out (`refuseLaunch` or `refuseTamperedLaunch`, above; the first may be waiting for its box): it is neither ended twice nor quit as a second instance.
  if (smoke || demoLaunch.kind === 'refused') app.exit(1)
  else if (refused.length === 0 && tampered.length === 0) app.quit()
}

// A client certificate is presented to a server only when the user chose it, in a sheet of the tab that asks (see certificates.ts). The engine,
// which knows the page of a web contents, exists once the application is ready: before, nothing can ask.
let certificateDesk: CertificateDesk | null = null
watchClientCertificates(app, {
  ask: (contents, site, certificates, withdrawn) => certificateDesk?.ask(contents, site, certificates, withdrawn) ?? null,
  tell: (contents, site) => certificateDesk?.tell(contents, site) ?? false
})

// Away from macOS Chromium's own spell checker fetches the dictionary of a session's language from its CDN as soon as the session exists. Every session
// (the default one, the partitions of the profiles and containers, the private windows') is made without a language until the user switches the checker on
// in Edit › Spelling and Grammar, so nothing leaves the machine before that (shell/page-commands.ts). It has to be heard before the application is ready.
holdSpellDictionaries()

// The stand-in resources of the blocker's extended rules are served under a scheme of their own (a redirect to `data:` is aborted by Chromium).
// The name has to be declared before the application is ready, and `secure` so that a page on https may load it (no mixed content). This only
// names the scheme: nothing serves it, and no listener exists, until the extended rules are switched on (engine/electron-engine.ts, syncStandIns).
// The icons of sites are drawn by the interface from the copies the main process keeps (shared/site-icon.ts), under a scheme of their own that only the
// session of the interface serves (engine/electron-engine-base.ts). The schemes are declared once, in one call (shared/privileged-schemes.ts).
protocol.registerSchemesAsPrivileged([...PRIVILEGED_SCHEMES])

// Every surface of our interface is loaded by `loadSurface` (shell/surface-load.ts), which locks it to our own pages before its first load.
function load(target: WebContents, surface: Surface): void {
  loadSurface(target, surface, { rendererDir: join(__dirname, '../renderer'), built: isBuiltApp() })
}

/** The floating sidebar of a window, made and loaded only while the window may show it (shell/on-demand-view.ts). */
function floatingSidebar(webPreferences: WebPreferences, query?: Record<string, string>): OnDemandView<WebContentsView> {
  return new OnDemandView(() => {
    const view = new WebContentsView({ webPreferences })
    // The panel is inset from the window's edge and has a shadow: what is around it is the window, not a rectangle of colour.
    view.setBackgroundColor('#00000000')
    load(view.webContents, { page: 'index', hash: 'float', ...(query ? { query } : {}) })
    return view
  })
}

/** The view of the notice of a window (§ 4.9), made while a notice shows and let go a few minutes after (shell/on-demand-view.ts); transparent, as big as its stack. */
function messageView(webPreferences: WebPreferences, query?: Record<string, string>): OnDemandView<WebContentsView> {
  return new OnDemandView(() => {
    const view = new WebContentsView({ webPreferences })
    view.setBackgroundColor('#00000000')
    load(view.webContents, { page: 'messages', ...(query ? { query } : {}) })
    return view
  })
}

function tabCardView(webPreferences: WebPreferences, query?: Record<string, string>): OnDemandView<WebContentsView> {
  return new OnDemandView(() => {
    const view = new WebContentsView({ webPreferences })
    view.setBackgroundColor('#00000000')
    load(view.webContents, { page: 'tab-card', ...(query ? { query } : {}) })
    return view
  })
}

async function main(): Promise<void> {
  // Each piece of main() that owns something to close at the quit has its own `will-quit` handler (the order of the quit flow depends on it): more than the 10 that Node
  // tolerates, which logged a MaxListenersExceededWarning at every launch. These are not a leak (they are installed once), so the limit says how many are expected.
  app.setMaxListeners(WILL_QUIT_LISTENERS_MAX)
  // The last error lines stay in memory for Settings › Général › État de Lucium (the console still writes as before), and where each one came from,
  // without its message, is kept on the disk for a report after a crash (error-journal.ts). Nothing of it while a private window is open.
  errorJournal.open({ dir: app.getPath('userData'), root: __dirname, version: app.getVersion(), electron: process.versions.electron ?? '?', quiet: () => (peekWindowManager()?.privateWindows().length ?? 0) > 0 })
  installErrorLog(errorLog, console, (args, caller) => errorJournal.add(args, caller))
  // The keys named inside the sentences (menus, dialogs) are those of the system this process runs on (shared/key-words.ts).
  setKeyPlatform(platformOf(process.platform))
  recordKeyring(process.platform, () => safeStorage.getSelectedStorageBackend())
  // The engine can give the graphics card up and say nothing, on every system (shell/rendering-watch.ts). Listening before `ready`, so that no news is missed.
  const renderingWatch = new RenderingWatch({ app, log: (line) => console.error(line) }).start()
  setRenderingWatch(renderingWatch)
  // Passkeys with Touch ID, in a build signed for them (shell/passkeys.ts). Listening before `ready`, so that the first session is followed too.
  const passkeys = installPasskeys({
    group: import.meta.env.MAIN_VITE_WEBAUTHN_GROUP ?? '',
    app,
    windowOf: (frame) => {
      const contents = electronModule.webContents.fromFrame(frame)
      return contents ? BrowserWindow.fromWebContents(contents) : null
    },
    showMessageBox: (window, options) => dialog.showMessageBox(window as BrowserWindow, options),
    log: (message, detail) => console.error(message, detail)
  })
  // Before `ready`: the network service starts with it, and takes the name its own requests (Widevine's update on the DRM build) go by.
  ElectronEngine.presentSystemRequestsAsChrome()
  // Before the first window is made: a page that asks for full screen waits for the boxes that hang on its window.
  watchSheets(app)
  await app.whenReady()
  // Before the first window is made: its page keeps the application's own name.
  ElectronEngine.keepApplicationAgentInDefaultSession()
  // On the castLabs build of Electron (docs/drm.md) the Widevine module is installed from here, without holding the start back; on the Electron of the project there is no
  // such module and nothing happens. A test run contacts nobody, and neither does a person who turned protected videos off.
  if (!smoke && !demo && !protectedVideosOff()) void installWidevine(componentsOf(electronModule), { log: (line) => console.log(line), notify: (notice) => void (showSystemNotice(notice) || console.error(`[widevine] could not tell the user: ${notice.body}`)) })
  // Quitting is confirmed once (setting "Warn before quitting"). Closing the main window outside macOS is a quit like any other (window-lifecycle.ts).
  let quitConfirmed = smoke

  // The engine test must never write into the real Downloads folder.
  if (smoke || demo) app.setPath('downloads', join(app.getPath('userData'), 'downloads'))
  
  const statePath = join(app.getPath('userData'), 'state.json')
  tellSkippedCopy(app.getPath('userData'))
  // The version is given to both: the file says which version wrote it, and the first launch of another version keeps a copy of it before anything
  // is written (store.ts, `keepStateOfOtherVersion`).
  const loadedState = readState(statePath, app.getVersion())
  const sharedStore = new StateStore(loadedState.state, statePath, undefined, { appVersion: app.getVersion() })
  // One store of sync.json for the iPhone and for the folder of the Macs: two would each write over what the other changed.
  const syncStore = new SyncStore(join(app.getPath('userData'), SYNC_FILES.config))
  // Before anything of this state is written or exchanged: a state that was not read must not be taken by another device for deletions.
  const syncGuard = guardSyncMemory({ userData: app.getPath('userData'), store: syncStore, statePath, loaded: loadedState })
  // The marks of « Dessiner sans la carte graphique » and « Carte graphique » follow their settings, for the next launch.
  followGraphicsSettings(app.getPath('userData'), sharedStore, (line) => console.error(line))
  followProtectedVideos(app.getPath('userData'), sharedStore, (line) => console.error(line))
  void readGraphicsCards(app, process.platform, process.arch, (line) => console.error(line))
  // The demonstration needs a few settings of its own (the vault on, protections off for the security check): written in the temporary profile, never in another.
  if (demo) sharedStore.dispatch({ type: 'settings/update', patch: { ...demoSettingsPatch(demo), welcomeDone: true } })
  // The sign of a clean exit (shell/clean-exit.ts): still there from the last run means that run ended abnormally. The engine test runs in a data folder of its own (and opens no launch sheet).
  const lastRun = noteLaunch(app.getPath('userData'))
  // When Lucium last ran, so that a clock set ahead does not archive or purge everything at once (shell/clock-watch.ts).
  if (!smoke && !demo) {
    const clockWatch = new ClockWatch(diskClockIo(join(app.getPath('userData'), LAST_SEEN_FILE)), () => heldGapMs(sharedStore.get().settings))
    setClockWatch(clockWatch)
    setInterval(() => clockWatch.note(), LAST_SEEN_EVERY_MS)
    app.on('will-quit', () => clockWatch.note())
  }
  // Two starts that never reached a window: the built application asks before it loads anything (shell/startup-guard.ts).
  const guarded = isBuiltApp() && !smoke && !demo
  const unfinishedStarts = guarded ? noteStart(app.getPath('userData'), lastRun.abnormal) : 0
  if (guarded && unfinishedStarts >= STARTS_BEFORE_OFFER) applyLanguage(sharedStore.get().settings, app.getLocale())
  const recovery = await offerRecovery(unfinishedStarts, { ask: (options) => dialog.showMessageBox(options), copy: (text) => clipboard.writeText(text), dataFolder: app.getPath('userData'), downloadPage: downloadPageUrl(getLanguage()) })
  // What the state no longer names is deleted at this launch only when the state was read, was not written by a later version (which may name what
  // this one does not know), and no set-aside copy of it is kept beside it: otherwise what it named would be taken for unused. The same answer holds
  // for the background media here and the folders of deleted containers below.
  const stateTrusted = mayDeleteBackgroundMedia(statePath, loadedState.readable && !loadedState.fromNewerVersion, app.getVersion())
  // The background media nothing refers to any more: not in the smoke runs, which keep their own folders.
  if (!smoke && stateTrusted) sweepBackgroundMedia(app.getPath('userData'), sharedStore.get().spaces, readSessionCopies(app.getPath('userData')))
  else if (!smoke) console.warn('[media] no background is deleted at this launch: the state file was not read, or was written by a later version, or a set-aside copy of it is kept beside it')
  // The offline copies of « Lire plus tard » follow the list; what was left behind goes at this launch (offline-copies.ts `settle`).
  const offlineCopies = new OfflineCopies(join(app.getPath('userData'), 'read-later-copies'))
  setOfflineCopies(offlineCopies)
  followReadLater(sharedStore, offlineCopies)
  offlineCopies.settle({ readable: loadedState.readable, trusted: stateTrusted, fresh: loadedState.fresh }, sharedStore.get())
  // The files of functions that no longer exist (the keys of the online providers of the summary).
  removeRetiredFiles(app.getPath('userData'))
  // The copies of another browser's history that an import cut short left in the temporary folder: up to a gigabyte each. Only those untouched
  // for an hour go, so that the copy of an import running in another instance is spared (importers/sqlite.ts). A little later, not before the window shows.
  sweepStaleCopiesSoon(tmpdir())
  // The installer of a Windows update that was run is left in the temporary folder by the run that quit for it: this launch takes it away.
  if (process.platform === 'win32') void sweepInstallerLeftoverAtLaunch()
  // The main window is the first view of the shared state (its tabs, spaces and settings); File › New Window adds others.
  const views = new Set<WindowView>()
  const store = new WindowView(sharedStore, selectionOf(sharedStore.get()), views, true)
  // One history per profile; history.json, the file of the single history of earlier versions, is the default profile's (see HistoryBook).
  // Where each tab's page was scrolled to (Réglages › Onglets › Retrouver la position de défilement): a small file, read only when the function is on.
  const scrollPositions = initScrollMemory(join(app.getPath('userData'), 'scroll.json'))
  app.on('will-quit', () => scrollPositions.flush())
  // The Back / Forward list of each tab, kept for after a relaunch (tab-history-store.ts).
  const tabPages = initTabHistory(join(app.getPath('userData'), 'tab-history.json'))
  app.on('will-quit', () => tabPages.flush())
  // The finished downloads, kept for after a relaunch (download-history-store.ts).
  const keptDownloads = initDownloadHistory(join(app.getPath('userData'), 'downloads.json'))
  app.on('will-quit', () => keptDownloads.flush())
  const history = new HistoryBook(app.getPath('userData'), (profileId) => profileRecordsHistory(sharedStore.get().settings, profileId), !smoke)
  // The full-text index of the pages visited (page-index.ts): written only while « Rechercher dans le contenu des pages » is on, and erased as soon as it goes off
  // (not at launch: a state that could not be read starts from the defaults, and must not take the index with it).
  const pageIndex = new PageIndexBook(app.getPath('userData'))
  setPageIndex(pageIndex)
  followIndexSettings(sharedStore, pageIndex)
  const preload = join(__dirname, '../preload/index.js')
  const webPreferences = { preload, sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: false, webviewTag: false, devTools: !isBuiltApp() }
  guardOwnSession(electronModule.session.defaultSession)

  // Settings › Onglets et fenêtres: the windows come back where they were. The first one is placed here, the others once the browser is running.
  const sessionPath = join(app.getPath('userData'), 'windows.json')
  const session = readSession(sessionPath, screen.getAllDisplays().map((display) => display.workArea), sharedStore.get())
  // « Quitter et garder les fenêtres » (⌥⌘Q) asks for it once, whatever the setting says (shell/keep-windows-once.ts); read first so that the marker goes at every launch.
  const keepWindowsMarker = join(app.getPath('userData'), KEEP_WINDOWS_MARKER)
  const keptByQuit = !smoke && takeKeepWindows(keepWindowsMarker)
  const restoreWindows = !smoke && (sharedStore.get().settings.restoreWindows || keptByQuit)
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    ...(restoreWindows && session.main ? session.main : {}),
    minWidth: BROWSER_WINDOW_MIN.width,
    minHeight: BROWSER_WINDOW_MIN.height,
    show: false,
    backgroundColor: panelWindowBackground(nativeTheme.shouldUseDarkColors),
    ...smokeWindowOptions(smoke),
    // Windows: the system's three buttons over the right end of the toolbar (the page draws the rest of the title bar); the layout follows what is behind them.
    ...platform.windowFrame(TRAFFIC_LIGHTS, firstControlsOverlay(sharedStore.get().settings, { dark: nativeTheme.shouldUseDarkColors })),
    ...platform.browserWindowMenu(),
    ...platform.windowIcon(() => loadIcon(sharedStore.get().settings.appIcon)),
    webPreferences
  })
  const overlay = new WebContentsView({ webPreferences })
  overlay.setBackgroundColor('#00000000')
  // The sidebar again, slid over the page when the sidebar is hidden and the pointer touches the left edge: made only while the sidebar is hidden.
  const floating = floatingSidebar(webPreferences)
  // The notice of the window, laid over the page at its bottom left while one shows.
  const messages = messageView(webPreferences)
  const tabCard = tabCardView(webPreferences)

  // Every window the engine can attach pages to: the main one and the mini windows.
  const windows = new Map<string, BrowserWindow>([['main', win]])
  // Where the Extensions page (a tab at lucium-ui://extensions/) is served from: the built pages, or the development server while the application is not packaged.
  // Told before the engine makes its first session: each session of a profile answers the scheme with it (engine/internal-pages.ts).
  const rendererDir = join(__dirname, '../renderer')
  setInternalPagesHome({ rendererDir, devUrl: appRoots(rendererDir, isBuiltApp()).devUrl ?? undefined, projectRoot: app.getAppPath() })
  const engine = new ElectronEngine((id) => {
    const target = windows.get(id ?? 'main')
    if (!target) throw new Error(`Unknown window: ${id}`)
    return target
  }, passkeys.served)
  // « Redémarrer sans extensions » (`--no-extensions`): the engine makes every profile of this run with no extension, and the Web Store stays idle. Told before the
  // first profile is made; nothing is written, so the next normal launch loads everything again.
  const withoutExtensions = noExtensionsFromArgv(process.argv, process.platform === 'win32') || recovery === 'without-extensions'
  if (withoutExtensions) engine.disableExtensionsForSession()
  // What a previous session left in the temporary folder of downloads (files opened without keeping, files that waited for a place) goes now, and again when the application quits.
  engine.sweepDownloadStaging()
  app.on('will-quit', () => engine.sweepDownloadStaging())
  certificateDesk = {
    ask: (contents, site, certificates, withdrawn) => engine.askClientCertificate(contents, site, certificates, withdrawn),
    tell: (contents, site) => engine.clientCertificateRefused(contents, site)
  }
  const browser = new Browser(win, overlay, floating, engine, store, history)
  const trusted = new Set([win.webContents.id, overlay.webContents.id])
  floating.trust(trusted)
  messages.trust(trusted)
  browser.setMessageView(messages)
  tabCard.trust(trusted)
  browser.setTabCardView(tabCard)
  registerIpc(browser, store, win, trusted)

  // One handler per tab, registered once when the tab appears and forgotten when it is closed (not re-registered on every state change).
  const followBlockHandlers = createBlockHandlerFollower(
    (id) => engine.setBlockExceptionHandler(id, (url) => browser.toggleBlockException(url)),
    (id) => engine.clearBlockExceptionHandler(id)
  )
  const registerBlockExceptionHandlers = () => followBlockHandlers(store.get().tabs)
  registerBlockExceptionHandlers()
  store.subscribe(() => registerBlockExceptionHandlers())

  // Brings the main window to the front, back from being put away when it was closed on macOS (WindowManager.revealMain; `windowManager` exists by the first call).
  const focusMain = (): void => void windowManager.revealMain()
  // The windows of their own: the mini windows, the floating video, the call mini window, Réglages, Extensions, the task manager, À propos (shell/own-windows-wiring.ts).
  const { little, settings, taskManager, aboutWindow } = createOwnWindows({ engine, store, sharedStore, browser, history, windows, trusted, focusMain, webPreferences, platform, load, callsChanged: () => refreshMenu() })

  // The annotated window share and the annotation directly on the page (docs/design/annotation-partage-fenetre.md), and what follows their settings
  // (shell/annotate-wiring.ts). The window manager and the menu, made below, are read when they are needed.
  const { annotateShare, pageAnnotate } = installAnnotation({ sharedStore, load, preloadDir: join(__dirname, '../preload'), windowManager: () => windowManager, refreshMenu: () => refreshMenu() })

  // Every window that shows a browser: the main one, and the private ones opened from it (File › New Private Window); made in shell/windows-wiring.ts.
  const windowManager = createWindowManager({ engine, sharedStore, views, history, windows, webPreferences, platform, load, floatingSidebar, messageView, tabCardView, settings, little })
  windowManager.registerMain(win, browser, store)
  // The picker of what to share never offers a private window of Lucium (read each time a share is asked, the windows come and go).
  engine.setShareExclusions(() => privateWindowNumbers(windowManager.privateWindows().map(({ win: privateWin }) => privateWin)))
  // The first exception nothing caught is told in the window the user works in, with the way to its lines (Settings › À propos et mises à jour › Plus de réglages › État de Lucium).
  tellUncaughtException = () => {
    const { browser: front } = windowManager.focused()
    front.showToast(t('app.erreur-interne-lucium-continue', { settingsPath: settingsPath('engineStatus') }), { label: t('app.voir-le-journal'), run: () => front.openOverlay({ panel: 'settings', pane: 'about', anchor: 'status' }) })
  }
  // Settings › Vie privée et sécurité › Verrouillage. Created before any page: an application set to start locked starts with none. Off, it holds nothing (see LockService.start).
  const lock = new LockService({
    settings: () => sharedStore.get().settings,
    spaceIds: () => sharedStore.get().spaces.map((space) => space.id),
    files: new LockStore(join(app.getPath('userData'), 'lock.json')),
    // The engine test never shows a prompt of the system: it puts a simulated Touch ID in place when it needs one.
    touchId: smoke ? NO_TOUCH_ID : platform.touchId(systemPreferences),
    power: { on: (event: PowerEvent, listener) => powerMonitor.on(event as 'suspend', listener), off: (event: PowerEvent, listener) => powerMonitor.off(event as 'suspend', listener) },
    // Past the interface's filter, which keeps these settings for the lock's own handler.
    update: (patch) => browser.dispatch({ type: 'settings/update', patch }),
    // A box the user closes (announce-persistence.ts), shown once a window is there: a lock that went off must not be said by a toast that passes.
    notify: (message) => reportPersistenceNotice({ kind: 'lock-off', reason: message })
  })
  setLockService(lock)
  lock.start()
  app.on('will-quit', () => lock.stop())
  // Settings › Téléchargements et fichiers › Synchronisation: the service holds a switch that is OFF and opens nothing until the person turns it on. Switched on and with an
  // iPhone paired, the Mac listens for as long as Lucium is unlocked (docs/synchronisation.md §6.1): a lock closes the door and an unlock opens it; the quit closes it.
  // The state of the normal windows, written through the browser (the action `sync/apply` of the reducer) so that what it closes or opens follows.
  followLiveTokens(sharedStore, liveTokenStore)
  const syncHost: SessionHost = { state: () => sharedStore.get(), apply: (patch) => browser.dispatch({ type: 'sync/apply', patch }), isSpaceLocked: (spaceId) => lock.isSpaceLocked(spaceId), isAppLocked: () => lock.isAppLocked(), keepCopy: () => backups.backUp('before-restore').ok }
  const sync = createSyncService({
    userData: app.getPath('userData'),
    isLocked: () => lock.isAppLocked(),
    store: syncStore,
    // The exchange of the data (docs/synchronisation.md §8). Without it, a device that connects is told `internal` and no mark follows the state.
    ...(syncGuard.run ? { session: { host: syncHost, subscribe: (listener: () => void) => sharedStore.subscribe(() => listener()), appVersion: app.getVersion(), stateVersion: STATE_VERSION } } : {})
  })
  setSyncService(sync)
  sync.start()
  lock.subscribe(() => void sync.lockChanged().catch((error: unknown) => console.error('[sync] the door could not be set as it should be when the application locked or unlocked:', error)))
  app.on('will-quit', () => void sync.dispose().catch((error: unknown) => console.error('[sync] the door could not be closed at the quit:', error)))
  // The folder shared by the Macs of the person (docs/etude-synchro-mac.md §5): OFF by default, and while it is off, without a folder or without a passphrase, it reads and writes
  // nothing. The passphrase is in memory only: forgotten at the lock and at the quit.
  const macFolder = createMacFolderSync({ userData: app.getPath('userData'), store: syncStore, host: syncHost, subscribe: (listener) => sharedStore.subscribe(() => listener()), stateHeld: !syncGuard.run })
  setMacFolderSync(macFolder)
  macFolder.start()
  lock.subscribe(() => macFolder.lockChanged(lock.isAppLocked()))
  app.on('will-quit', () => macFolder.dispose())
  // What costs something while it runs (timers, listeners, requests) is tied to its setting by these gates and stops with it (docs/fonctions.md).
  const gates = new FeatureGates(store)
  // Settings › Vie privée et sécurité › Mots de passe: the vault, its Touch ID, the gate of the page bridge, and what closes it (shell/password-wiring.ts). Its will-quit handler is installed here.
  installPasswordVault({ sharedStore, gates, engine, lock, win, platform, smoke })
  // Settings › Fonctions en option › Spotlight: off by default, and nothing of it is followed or loaded while it is off (shell/spotlight-wiring.ts).
  const openSpotlightClicks = installSpotlight({ gates, store: sharedStore, history, lock, browser, windows: windowManager, focusMain, clicks: spotlightClicks, allowed: !smoke && !demo })
  const sessionWriter = new SessionWriter(sessionPath, windowManager, restoreWindows ? sessionWindowCount(session) : null)
  if (!smoke || measuring) gateWindowMemory(gates, { win, app, windows: windowManager, writer: sessionWriter })
  // Settings › Téléchargements et fichiers › Copies automatiques: a few dated copies of the spaces and tabs in the data folder, and the panel that puts one back.
  // They follow the shared state of the normal windows; a private window has a store of its own that is never copied. The engine test makes its
  // copies by hand (no timer, nothing at quit) in its own throw-away data folder.
  const backups = new SessionBackups({
    // The copies made before a state file was set aside as unreadable are those of the session that was lost: they do not rotate with the new ones.
    files: new BackupFiles(join(app.getPath('userData'), 'session-backups'), () => lastSetAsideAt(statePath)),
    state: () => persistableState(sharedStore.get()),
    settings: () => sharedStore.get().settings,
    subscribe: (listener) => sharedStore.subscribe(() => listener()),
    refusal: () => restoreRefusal(lock.lockedSpaces()),
    apply: (copy) => browser.dispatch({ type: 'backup/restore', copy }),
    toast: (message, action) => browser.showToast(message, action)
  })
  setSessionBackups(backups)
  // What an erasure must reach besides the data itself (kept-copies.ts). Not in the engine test nor the demonstration: their folders are thrown away.
  if (!smoke && !demo) {
    const dataDir = app.getPath('userData')
    setKeptCopies(new KeptCopies({ dataDir, copiesDir: copiesDirBeside(dataDir, PROFILE_COPIES_DIR), statePath, ownsUnnamed: !app.commandLine.hasSwitch('user-data-dir') }))
  }
  // The user scripts file is read when the first one is asked for (the manager is off by default): only its place is known now.
  configureUserScripts(join(app.getPath('userData'), 'userscripts.json'))
  // The same for the quick notes (notes.json): read on a request of their panel only, never while the function is off.
  configureNotes(join(app.getPath('userData'), 'notes.json'))
  if (!smoke || measuring) {
    gateBackups(gates, backups)
    // Quitting is certain at this point (the confirmation and a cancelled quit come before it). The last copy is made before the gates stop.
    app.on('will-quit', () => {
      backups.backUp('quit')
      gates.disposeAll()
      little.stop()
    })
  }
  // Settings › Fonctions › "Ouvrir un site comme application": the gate of the manager of the application windows (shell/web-apps-wiring.ts).
  const webApps = installWebApps({ gates, engine, store, browser, windows, trusted, focusMain, webPreferences, load })
  // The window a notice nobody asked for may show in: the focused normal one; none while locked or sharing.
  const frontNoticeWindow = () => {
    // The window that has the focus now, read from the system: `browser-window-focus` comes before WindowManager has noted the new window.
    // None (Lucium in the background), or one that is no browser window (Réglages, À propos, a mini window): the notice waits.
    const focused = BrowserWindow.getFocusedWindow()
    const front = focused ? windowManager.recordOf(focused) : undefined
    const allowed = noticeWindowAllowed({
      locked: lock.isAppLocked(),
      sharing: annotateShare?.isSharing() === true || pageAnnotate?.isPresenting() === true,
      front: front ? { kind: front.kind, alive: !front.win.isDestroyed(), focused: true } : null
    })
    const restartLoses = (): boolean => windowManager.privateWindows().length > 0 || windowManager.list().some((w) => w.browser.snapshot().downloads.some((d) => d.state === 'progressing'))
    return allowed && front ? { win: front.win, browser: front.browser, restartLoses } : null
  }
  // Settings › General › "Rechercher les mises à jour automatiquement": a background look for a newer version at the address built into the build,
  // said in a notice of the sidebar. The notice shows only in the normal window the user works in, while it has the focus: never in a private
  // window, during a share of a window, or behind the lock (it waits for the next focus).
  // The version that waits outlives the run: the mark on the sidebar's button and the About window say it until that version runs.
  followWaitingVersion(store.get().settings.updateNotices.waiting, app.getVersion(), (waiting) => {
    const { waiting: _before, ...memory } = cleanUpdateNotices(store.get().settings.updateNotices)
    store.dispatch({ type: 'settings/update', patch: { updateNotices: waiting === null ? memory : { ...memory, waiting } } })
  })
  if ((!smoke || measuring) && !demo)
    gateAutoUpdate(
      gates,
      createAutoUpdater({
        settings: () => store.get().settings,
        // Straight to the state: the main window may be closed while another one stays open.
        update: (patch) => store.dispatch({ type: 'settings/update', patch }),
        noticeWindow: frontNoticeWindow
      })
    )
  // Settings › Links › "Mini window shortcut in all apps" (⌥⌘N): the command's shortcut is a system-wide one while the setting is on.
  if (!smoke) {
    const littleShortcut = new LittleShortcut(() => {
      // A shortcut that works from any application must not open the command bar over a locked Lucium.
      if (lock.isAppLocked()) return
      // The bar opens in a window of its own: a main window put away (macOS) stays so, one that is there comes forward as before; none once it is gone.
      if (!windowManager.isMainAway() && !windowManager.revealMain()) return
      app.focus({ steal: true })
      browser.openOverlay({ panel: 'commandbar', mode: 'little', initial: '' })
    }, undefined, reportLittleShortcutTaken)
    // Held, and the state followed for a change of its keys, only while the setting is on.
    gateLittleShortcut(gates, littleShortcut, store, () => platform.accelerator('newLittleArc', store.get().settings.keyBindings))
    app.on('will-quit', () => littleShortcut.stop())
  }
  // chrome.windows.create: a popup is a small window of one page (the mini window's), anything else is a window of the browser (shell/windows-wiring.ts).
  openExtensionWindows({ browser, windows, little, windowManager })
  // The popup of an extension's button and its sign-in window close with the lock, and none opens under it.
  installExtensionWindowLock({ engine, lock, store: sharedStore, windowManager })

  // The development variables (runtime.ts), read once: ignored in the built application.
  const development = readDevelopmentEnv(platform.splitPathList)

  // "Import from Another Browser…" (shell/import-wiring.ts).
  installImportService({ platform, development, browser, store, history, windowManager })
  // Edit › Spelling: the choice of the last launch is applied from the start, and a click on the entry is kept in the settings of the main window.
  followSpellChecking(store.get().settings.spellCheck, (choice) => browser.dispatch({ type: 'settings/update', patch: { spellCheck: choice } }))
  const sessionStart = Date.now()
  // Set once the restart of the quit flow exists, further down; the menu only reads it on a click.
  let restartWithoutExtensions: () => void = () => {}

  // The menu bar and the menu of the Dock, built from the window that has the focus and rebuilt when what they show changed (shell/app-menu-wiring.ts).
  const { refreshMenu } = installAppMenus({ engine, lock, little, windowManager, store, browser, annotateShare, pageAnnotate, aboutWindow, taskManager, sessionStart, restartWithoutExtensions: () => restartWithoutExtensions() })
  // Once the menu has applied the language: the sentence of the Touch ID prompt is in it, and follows a change of the setting.
  passkeys.configure()
  sharedStore.subscribe(() => passkeys.configure())
  // The lock changed: the menu follows, and a locked application closes the windows that are not part of the locked ones (a window of settings and the task
  // manager show page names) and keeps the links other applications sent for when it is unlocked.
  lock.subscribe(() => {
    // A call in the mini window shows a live page: it goes back behind the lock that hides it.
    browser.releaseLockedCall()
    if (lock.isAppLocked()) {
      settings.close()
      taskManager.close()
      aboutWindow.close()
      annotateShare?.close()
      pageAnnotate?.stop()
    } else flushDeferredLinks()
    // « Traduire du texte… » shows what was selected in a page: it closes with the lock of the application, or of the space the text came from.
    textWindow()?.closeLocked()
    // The popup of an extension's button and its sign-in window are live pages too.
    engine.closeLockedExtensionWindows()
    // The annotation of a window whose space alone is locked ends too (the application's lock ended it above).
    pageAnnotate?.closeLocked()
    // The mini windows show a live page too: those of what is locked (one space, or all) close.
    little.closeLocked()
    // The windows of "Ouvrir comme application" show live pages of the space they came from: they close with its lock, and their pages with them.
    webApps()?.closeLocked((spaceId) => lock.isAppLocked() || lock.isSpaceLocked(spaceId))
    refreshMenu()
  })

  // View › Appearance: Lucium's own (the Mac's, or forced light or dark: the only one that moves nativeTheme) and the one asked of the websites (given to the pages only).
  followAppearance(store, nativeTheme, engine)

  // Settings › Icon: the chosen icon is shown at each launch and at each choice, in the Dock and on the application bundle, so that the Dock, the
  // Finder and the Launchpad keep it once Lucium is closed (shell/app-icon.ts). It comes off the bundle before an update replaces it (below).
  followAppIcon(store)

  // « Toujours afficher les barres de défilement »: read at launch, followed when macOS says it changed and read again each time the application becomes active.
  if (process.platform === 'darwin') {
    systemScrollBars().start(systemScrollBarsSource(systemPreferences))
    app.on('did-become-active', () => systemScrollBars().refresh())
    app.on('will-quit', () => systemScrollBars().stop())
    systemDifferentiate().start(systemDifferentiateSource({ theme: nativeTheme, preferences: systemPreferences }))
    app.on('did-become-active', () => systemDifferentiate().refresh())
    app.on('will-quit', () => systemDifferentiate().stop())
  }

  // An installer that was downloaded and not run goes with the application (Windows runs it on a click only; the installer is made further down, and read when the quit comes).
  app.on('will-quit', () => updateInstaller()?.leave())
  // The quit: the watch of a quit the system asks for, the last writes of will-quit, the question before quitting and the erasure of the sites
  // "à la fermeture de Lucium" (shell/quit-flow.ts). Installed here, after every other will-quit handler of main(): its last write runs after them.
  const quitClearMarker = join(app.getPath('userData'), QUIT_CLEAR_MARKER)
  // A run found drawing in software says it once, with « Relancer Lucium » (shell/software-rendering.ts). Not in the engine test nor the end-to-end tests,
  // whose machines may have no graphics card. The restart is armed at `will-quit`, only for a quit that followed the click.
  const softwareRestart =
    !smoke && process.env['LUCIUM_E2E'] !== '1'
      ? installSoftwareRendering({
          app,
          argv: process.argv,
          watch: renderingWatch,
          // A run the person asked to draw in software has nothing to warn them about.
          muted: () => softwareDrawingChosen() || store.get().settings.softwareNoticeMuted,
          settings: () => store.get().settings,
          mute: () => store.dispatch({ type: 'settings/update', patch: { softwareNoticeMuted: true } }),
          noticeWindow: () => frontNoticeWindow()?.browser ?? null,
          system: () => systemQuit.isActive(),
          updateWaiting: () => installerAtQuit()?.isReady() === true || installerAtQuit()?.isInstalling() === true,
          log: (line) => console.error(line)
        })
      : undefined
  // Aide › Dépannage › « Redémarrer sans extensions »: the same restart as above (it goes the way of ⌘Q), asked with `--no-extensions`. It exists outside the
  // engine and end-to-end tests too, and in a run that draws well, where the notice above does not.
  const quitRestart =
    softwareRestart ??
    new SoftwareRestart({ app, args: process.argv.slice(1), system: () => systemQuit.isActive(), updateWaiting: () => installerAtQuit()?.isReady() === true || installerAtQuit()?.isInstalling() === true, log: (line) => console.error(line) })
  // « Relancer Lucium » of the Settings (the graphics settings take effect at a launch): the same restart, the way of ⌘Q.
  setSettingsRestart(() => {
    if (!quitRestart.request()) windowManager.focused().browser.showToast(t('rendering.une-mise-a-jour-est-prete'))
  })
  restartWithoutExtensions = () => {
    if (!quitRestart.request({ withoutExtensions: true })) windowManager.focused().browser.showToast(t('rendering.une-mise-a-jour-est-prete'))
  }
  const systemQuit = installQuitFlow({
    app,
    dialog,
    askSheet: (hostId, content) => windowManager.list().find((record) => record.id === hostId)?.browser.askSheet(content) ?? null,
    proc: process,
    power: powerMonitor,
    store,
    history,
    pageIndex,
    engine,
    windowManager,
    browser,
    smoke,
    quitClearMarker,
    restart: quitRestart,
    unsentPages: () => browser.unsentSites(),
    mainWindow: win,
    // As the gate above: windows.json is written only while the windows are remembered.
    saveWindows: () => {
      if (sharedStore.get().settings.restoreWindows || keepWindowsAsked(keepWindowsMarker)) sessionWriter.flush()
    },
    saveScrollPositions: () => {
      scrollPositions.flush()
      tabPages.flush()
      keptDownloads.flush()
    },
    copyOnExit: () => void backups.backUp('quit'),
    markCleanExit: () => noteCleanExit(app.getPath('userData')),
    confirmed: () => quitConfirmed,
    confirm: () => {
      quitConfirmed = true
    }
  })
  // Lucium › Rechercher les mises à jour… › Installer et relancer: the installer of the built-in feed of the channel the setting follows (null outside a built
  // application that has one, and asked again at each download). macOS: Squirrel.Mac through Electron's autoUpdater (shell/app-update.ts), which touches nothing before the user
  // asks and whose `before-quit-for-update` lets the quit through. Windows: the NSIS installer the signed feed names, downloaded and checked on the click, run silently on the
  // next one (shell/windows-update.ts). Linux: an AppImage downloads its successor beside itself and swaps it in on the second click (shell/appimage-update.ts); a .deb is only told
  // the command, as installing a package asks for root (shell/deb-update-real.ts); any other copy installs nothing.
  const prepareQuit = (): void =>
    prepareQuitForUpdate({
      store,
      history,
      engine,
      windowManager,
      confirm: () => {
        quitConfirmed = true
      }
    })
  const installFeed = (): string | null => currentUpdateSources(store.get().settings).install
  const linuxInstall = currentLinuxInstall()
  const sendsGpc = (): boolean => store.get().settings.sendGpc === true
  // Before Lucium installs an update (every system but a .deb, which the package manager installs): a dated copy of the profile (when the setting is on), then,
  // on macOS, the custom icon comes off the bundle.
  // Downloads and installs with no click (Settings, off by default): read at each use, so that switching it off holds at once.
  const installsWithoutClick = (): boolean => autoInstallOn(store.get().settings, process.platform)
  const prepareForUpdate = createUpdatePreparation({
    copyOn: () => store.get().settings.profileCopyBeforeUpdate === true,
    flush: () =>
      flushForCopy({
        state: () => store.flush(),
        history: () => history.flush(),
        pageIndex: () => pageIndex.flush(),
        cookies: () => electronModule.session.defaultSession.cookies.flushStore(),
        storage: () => electronModule.session.defaultSession.flushStorageData(),
        log: (line) => console.warn(line)
      }),
    copy: copyProfile,
    skipped: (reason) => noteSkippedCopy(app.getPath('userData'), reason),
    files: () => ({ dataDir: app.getPath('userData'), copiesDir: copiesDirBeside(app.getPath('userData'), PROFILE_COPIES_DIR), version: app.getVersion() }),
    takeIconOff: process.platform === 'darwin' ? takeAppIconOffForUpdate : async () => {},
    log: (line) => console.warn(line)
  })
  setUpdateInstaller(
    process.platform === 'win32'
      ? createWindowsUpdateInstaller(installFeed, prepareQuit, sendsGpc, () => withdrawnInFeed(installFeed()), prepareForUpdate, installsWithoutClick)
      : process.platform === 'linux'
        ? linuxInstall.packaging === 'appimage'
          ? createAppImageUpdateInstaller(linuxInstall.file, installFeed, prepareQuit, sendsGpc, () => withdrawnInFeed(installFeed()), prepareForUpdate, installsWithoutClick)
          : null
        : createUpdateInstaller(installFeed, prepareQuit, sendsGpc, prepareForUpdate, installsWithoutClick)
  )
  // Switched off: what Squirrel staged by itself is taken back at once (the installers of Windows and of the AppImage only run while the switch is on).
  let installedWithoutClick = installsWithoutClick()
  store.subscribe(() => {
    const now = installsWithoutClick()
    if (installedWithoutClick && !now) void updateInstaller()?.dropUnasked?.()
    installedWithoutClick = now
  })
  setDebAdviser(process.platform === 'linux' && (linuxInstall.packaging === 'deb' || linuxInstall.packaging === 'rpm') ? createDebAdviser(linuxInstall.packaging, sendsGpc) : null)
  // The AppImage this run replaced is kept as `.previous` until the new one runs: this is the new one, and it is running.
  if (linuxInstall.packaging === 'appimage') void removePreviousAppImage(linuxInstall.file, (line) => console.warn(line))
  // An update downloaded in this run is installed by Squirrel as Lucium ends: the feed is read once more before (shell/update-quit-check.ts),
  // and a version it now lists as withdrawn is dropped, then told at the next launch. After the handlers of the quit flow, which it waits for.
  installUpdateQuitCheck({
    app,
    installer: installerAtQuit,
    allowed: () => autoUpdateOn(store.get().settings, process.platform),
    withdrawn: () => withdrawnInFeed(currentUpdateSources(store.get().settings).install),
    // A version dropped here was withdrawn: it no longer waits.
    remember: (dropped) => {
      const { waiting, ...memory } = cleanUpdateNotices(store.get().settings.updateNotices)
      store.dispatch({ type: 'settings/update', patch: { updateNotices: { ...memory, ...(waiting !== undefined && waiting !== dropped ? { waiting } : {}), dropped } } })
    },
    system: () => systemQuit.isActive(),
    confirm: () => {
      quitConfirmed = true
    },
    log: (line) => console.warn(line)
  })
  // The update that waits is installed as Lucium ends: the custom icon comes off the bundle first (shell/update-quit-check.ts), after the look above.
  installPrepareBeforeQuit({
    app,
    installer: installerAtQuit,
    system: () => systemQuit.isActive(),
    confirm: () => {
      quitConfirmed = true
    },
    log: (line) => console.warn(line)
  })


  // The Client Hints the pages' navigations carry are read from this page, the same Chromium as the pages, as soon as it commits. Handed in
  // before any tab is restored (browser.start below): the first navigations of the launch wait for them, two seconds at most.
  engine.learnClientHints(win.webContents)
  load(win.webContents, { page: 'index' })
  // Watched from before its load: the sheet of the launch waits for this page, which can be drawn before the window is ready to show.
  const whenOverlayLoaded = watchFirstLoad(overlay.webContents)
  load(overlay.webContents, { page: 'overlay' })
  win.once('ready-to-show', () => {
    // The site-icon checks drive no mouse or key and read the sidebar from the page: their window is transparent and never takes the focus.
    if (smoke && ['favicons', 'favicons-measure'].includes(process.env['LUCIUM_SMOKE_ONLY'] ?? '') && process.env['LUCIUM_COMPARE_QUIET'] !== '0') {
      app.dock?.hide()
      win.setOpacity(0)
      win.setIgnoreMouseEvents(true)
      win.showInactive()
    } else win.show()
    if (guarded) setTimeout(() => noteStarted(app.getPath('userData')), STARTED_AFTER_MS)
    if (guarded && process.platform === 'darwin' && runsFromImage(app.getPath('exe'))) {
      void offerMoveToApplications({
        ask: (options) => dialog.showMessageBox(win, options),
        askNow: (options) => dialog.showMessageBoxSync(win, options),
        move: (conflictHandler) => app.moveToApplicationsFolder({ conflictHandler }),
        showError: (title, detail) => dialog.showErrorBox(title, detail),
        log: (line, error) => console.error(line, error)
      }).catch((error: unknown) => console.error('[applications] cannot offer the move to the Applications folder:', error))
    }
    if (measuring) console.log(formatMarker({ kind: 'shown', uptimeMs: process.uptime() * 1000 }))
    // A file that could not be read or written at start-up (or since) is told in a dialog on this window; the engine test has no one to answer it.
    // The state of a more recent version is told in a sheet of the layer of the panels (§ 14), shown once that layer has drawn its first page.
    if (!smoke) announcePersistenceNotices(win, () => newestCopyAt(backups.list()), { whenReady: (show) => scheduleLaunchSheet({ windowGone: () => win.isDestroyed() || overlay.webContents.isDestroyed(), whenLayerLoaded: whenOverlayLoaded }, show), open: (request) => (browser.openOverlay(request), browser.currentPanel() === request.panel) })
    // The demonstration opens its own screen in place of the welcome, once the layer of the panels has drawn: the update is the sheet of the main process, the others a panel.
    if (demo)
      scheduleLaunchSheet({ windowGone: () => win.isDestroyed() || overlay.webContents.isDestroyed(), whenLayerLoaded: whenOverlayLoaded }, () => {
        const request = demoOverlayRequest(demo)
        if (request) browser.openOverlay(request)
        else browser.offerUpdateSheet({ ...demoUpdateOffer(app.getVersion()) }, () => {})
      })
    // The welcome of the first launch, or the news of an update, once the overlay has drawn its first page: it listens for requests by then (renderer/overlay-requests.ts).
    if (!smoke && !demo) {
      scheduleLaunchSheet(
        {
          windowGone: () => win.isDestroyed() || overlay.webContents.isDestroyed(),
          whenLayerLoaded: whenOverlayLoaded
        },
        () => void showLaunchSheet({ newProfile: loadedState.fresh, settings: () => store.get().settings, update: (patch) => browser.dispatch({ type: 'settings/update', patch }), open: (request) => browser.openOverlay(request), shown: (request) => browser.currentPanel() === request.panel, recovery: { abnormal: lastRun.abnormal, offerable: () => offerableTabCount(shownState(store.get(), lock.view())), appLocked: () => lock.isAppLocked() } }, app.getVersion())
      )
    }
  })
  win.on('closed', () => {
    browser.stop()
    // The other windows belong to this session: they go with the main window.
    windowManager.closeOtherWindows()
  })
  app.on('before-quit', () => {
    store.flush()
    history.flush()
    pageIndex.flush()
    // The downloads in progress leave their records up to date (nothing happens while the resumption of downloads is off).
    engine.flushDownloadResume()
    // The hosts held to strict transport security whose write still waited (a site first visited in the last second).
    engine.flushStrictTransport()
  })
  app.on('window-all-closed', () => {
    // macOS keeps the application running with no window (as its other applications do): ⌘Q quits it, and a click on the Dock reopens a window.
    if (lastWindowClosedStep(process.platform) === 'keep-running') return
    // No window is left to hang the question from, or to come back to on "Cancel": closing the main window asked it before (window-lifecycle.ts).
    quitConfirmed = true
    app.quit()
  })

  browser.setSystemDark(nativeTheme.shouldUseDarkColors)
  nativeTheme.on('updated', () => {
    for (const { browser: each } of windowManager.list()) each.setSystemDark(nativeTheme.shouldUseDarkColors)
    // « Réduire la transparence » / « Augmenter le contraste » of the system: the window turns opaque (or clear again) at once.
    for (const { browser: each } of windowManager.list()) each.refreshSystemLook()
  })
  // Before any page exists (a page would create a missing profile's storage again): spaces whose profile lost its data go back to the default one.
  // The state file is still the one that was read: it is copied first, so that a folder of profiles that comes back does not leave every space to be put back by hand.
  void recoverMissingProfiles(store, engine, win, () => copyBeforeRestore(statePath)).catch((error: unknown) => console.error('[profiles] cannot check the profiles:', error))
  // With tab containers on, the folders of containers deleted earlier whose data a crash left on disk go now, before any page opens their session
  // (not when the state was not read at this launch: see `stateTrusted`; nor the folder of a container that a copy of the state made before
  // Help › Restore Data still names: putting that copy back must find its cookies and storage).
  browser.sweepStoredContainers(stateTrusted, () => containersNamedBeforeRestore(app.getPath('userData')))
  // The folders of the profiles deleted earlier (their partition, their Chrome Web Store extensions) go now, before any page opens their session; their
  // ids are free again (shared/profile-retire.ts). Not when the state was not read at this launch.
  browser.sweepRetiredProfiles(stateTrusted)
  // An erasure "à la fermeture de Lucium" that the last quit cut short is done now, in the background, as the first pages open.
  if (!smoke) void replayQuitClear(quitClearMarker, launchReplayDeps(() => store.get(), () => browser.clearSitesOnQuit())).catch((error: unknown) => console.error('[quit] cannot look for an erasure cut short at the last quit:', error))
  // Unpackaged extensions from the environment, and the debug aids below, only outside the built application: the dialog stays the way to add one there.
  const fromEnv = development.extensions
  // « Redémarrer sans extensions » (`--no-extensions`): this run loads none, to find the one that breaks it. Nothing is written: the paths stay in the settings,
  // and the next normal launch loads them again.
  const extensionPaths = withoutExtensions ? [] : [...new Set([...store.get().settings.extensionPaths, ...fromEnv])]
  // Before the first page: it waits for these folders (shell/launch-extensions.ts).
  const loadLaunchFolders = holdForLaunchFolders(engine, extensionPaths, (paths) => browser.loadExtensions(paths, (path, error) => console.error(`[extensions] ${path} failed to load:`, error)))
  // The pages on screen wait for the user after an abnormal exit (one of them may be what brought Lucium down), and when `--tabs-asleep` asks for it.
  const tabsAsleep = tabsAsleepFromArgv(process.argv, process.platform === 'win32')
  const holdsPages = tabsAsleep || (lastRun.abnormal && !smoke && !demo)
  if (holdsPages) browser.holdShownTabs()
  browser.start()

  if (restoreWindows) {
    // The names come back with the windows; they only show while windows can be named (a setting), and are kept either way. So does the sidebar each
    // window chose for itself (its side, docked to a column of icons): the first window's too.
    windowManager.setName(MAIN_WINDOW_ID, session.mainName)
    browser.setWindowSidebar(session.mainSidebar)
    for (const saved of session.windows) {
      windowManager.openWindow({ commandBar: false, restore: { bounds: saved.bounds, selection: selectionOfSaved(saved, store.get()), name: saved.name, ...(saved.own ? { own: saved.own } : {}), ...(saved.sidebar ? { sidebar: saved.sidebar } : {}), ...(holdsPages ? { held: true as const } : {}) } })
    }
  }
  // Every window shows its tab now (each one's sync gave it its page): the tabs the user keeps alive wake behind, one per site never put to
  // sleep that no window shows (shared/sleep.ts, `tabsToWakeAtLaunch`), the tabs that reload themselves with their countdowns.
  if (!tabsAsleep) browser.wakeAtLaunch()

  // The links other applications send, the commands by address, the links that wait for the unlocking and a second launch of the program
  // (shell/external-links-wiring.ts): the two functions are held here before the first link is opened.
  const links = installExternalLinks({ browser, store, sharedStore, lock, little, windowManager, focusMain, pendingExternalUrls })
  flushDeferredLinks = links.flushDeferredLinks
  openExternalUrl = links.openExternalUrl
  // The side buttons of a mouse (Windows and Linux): the window clicked is the one in front.
  const sideButtons = (window: BrowserWindow) => followAppCommands(window, (to) => windowManager.focused().browser.nav(to))
  for (const open of BrowserWindow.getAllWindows()) sideButtons(open)
  app.on('browser-window-created', (_event, created) => sideButtons(created))
  links.listen()
  openSpotlightClicks()
  // A click on the icon of the Dock brings the last window back, or the main window put away (shell/windows-wiring.ts).
  followDockClicks(windowManager, () => store.get().settings.raiseAllWindows)
  if (!withoutExtensions) await loadLaunchFolders()
  refreshMenu()
  if (withoutExtensions) browser.showToast(t('app.lucium-est-ouvert-sans-extensions'))

  // Dev aid for visual checks of the dark and light appearances without touching the system setting (LUCIUM_DEBUG_APPEARANCE=dark|light).
  const forced = development.appearance
  if (forced === 'dark' || forced === 'light') nativeTheme.themeSource = forced

  // Dev aid for visual checks: open a panel shortly after start (LUCIUM_DEBUG_PANEL=downloads|space|theme|settings[:pane]|find|findreplace|import|commandbar|boost|peek|about|private|window|autoreload).
  const debugPanel = development.panel
  if (debugPanel) openDebugPanelSoon(debugPanel, { browser, store, win, windowManager, little })

  if (smoke) {
    // A main-process exception normally opens a native alert that nobody answers in a test: fail instead of hanging.
    process.on('uncaughtException', (error) => {
      console.error('[smoke] uncaught exception in the main process:', error)
      app.exit(1)
    })
    // The suites, their order and the exit code: smoke-run.ts, loaded only here.
    await (await import('./smoke-run')).runSmokeSuites({ browser, store, engine, history, win, overlayView: overlay, little }, fromEnv)
  }
}

// A launch that was refused the single-instance lock is on its way out: it must not load the state, install quit handlers that write it back
// or open a window of its own over the first instance's data.
if (primaryInstance) {
  main().catch((error: unknown) => {
    console.error('[main] fatal:', error)
    const text = describeReason(error)
    // Launched from the Dock, the application would otherwise not open and say nothing. Not in a test, where nobody closes the box.
    if (!smoke) dialog.showErrorBox(t('persistence-notices.demarrage-impossible'), t('persistence-notices.demarrage-impossible-detail', { file: join(app.getPath('userData'), JOURNAL_NAME), reason: text.slice(0, 300) }))
    app.exit(1)
  })
}
