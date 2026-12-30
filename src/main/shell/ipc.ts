import { NO_BLOCKED_REPORT } from '@shared/blocked-hosts'
import { parsePhonePreview } from '@shared/phone-preview'
import { TaskSnapshot } from './task-snapshot'
import { totalmem } from 'node:os'
import { isSearchAddress } from '@shared/site-search'
import { cleanSearchFilters } from '@shared/page-index'
import { isOllamaAddress, listOllamaModels, testOllamaConnection } from '@shared/ollama'
import { app, BrowserWindow, clipboard, dialog, ipcMain as electronIpc, net, shell, type WebContents } from 'electron'
import { parseCaptureThen } from '@shared/annotate'
import {
  Channel,
  type CommandBarMode,
  type DownloadCommand,
  type MenuTarget,
  type NavCommand,
  COMMAND_BAR_MODES,
  isSettingsAnchor,
  SETTINGS_PANES,
  SIDEBAR_PARTS,
  SPACE_EDITOR_FOCUS,
  PEEK_ACTIONS,
  type PeekAction,
  type OverlayRequest,
  type ExportReply
} from '@shared/ipc'
import { credentialsOf } from '@shared/http-auth'
import { parseBookmarksExportRequest } from '@shared/bookmarks-html'
import { PROMPT_CANCELLED, parsePromptAnswer } from '@shared/page-dialog'
import { OPEN_WHILE_LOCKED, hiddenIds, profileClearRefusal } from '@shared/lock'
import { DownloadFolders, interfaceMayDispatch } from '@shared/ipc-policy'
import { isPlusAnchor } from '@shared/plus-menu'
import { hasRatioPicker } from '@shared/split-bar'
import { isSplitDropZone } from '@shared/split-drop'
import { parseCycleKey } from '@shared/tab-cycle'
import { parseKeyLayout } from '@shared/keybindings'
import { runLocalSiteAction } from './local-site-actions'
import { runQrImage } from './qr-image'
import { pdfOcrText, runPdfOcrAction } from './pdf-ocr-actions'
import { setKeyboardLayout } from './keyboard-layout'
import { activeSearch, isProfileId, knownProfiles } from '@shared/profiles'
import { typedStaysPrivate } from '@shared/command-bar'
import { parsePurgeRequest } from '@shared/profile-purge'
import { isExtensionId } from '@shared/extension-review'
import { cleanExtensionsTarget } from '@shared/extension-page'
import { endProcess, processRows, withoutHiddenTitles } from '@shared/processes'
import { tabName } from '@shared/model'
import { parseSiteDataBatchRequest, parseSiteHost } from '@shared/site-data'
import { persistableState, type Action } from '@shared/sidebar'
import { FIND_TEXT_MAX, parseFindOptions } from '@shared/regex-find'
import { fetchSuggestions } from '../suggestions'
import { holdsOwnLookups } from '@shared/extension-proxy'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import { ollamaFetch } from './ollama-fetch'
import { appIconIssue } from './app-icon'
import { exportBookmarks } from './bookmarks-export'
import { captureFromLayer, captureSelectionOrTell } from './capture'
import { releaseIpcScope, scopedIpc } from './ipc-scope'
import { registerInternalPageIpc } from './internal-page-ipc'
import { registerFeatureIpc } from './feature-ipc'
import { registerAnnotateIpc } from './annotate-ipc'
import { registerFileOfferIpc } from './file-offer-ipc'
import { processMeter } from './process-meter'
import { graphicsRestartPending } from '../engine/software-drawing'
import { protectedVideosRestartPending } from '../engine/protected-videos'
import { restartLuciumFromSettings } from './software-rendering'
import { registerResourceIpc } from './resource-ipc'
import { registerLockIpc } from './lock-ipc'
import { registerSyncIpc } from './sync-ipc'
import { registerLiveTokenIpc } from './live-token-ipc'
import { registerFileLibraryIpc } from './file-library-ipc'
import { registerPasswordIpc } from './password-ipc'
import { getLockService } from '../lock-service'
import { startClearEverything } from './clear-everything'
import { ExportCryptoError, PASSPHRASE_MAX, exportErrorMessage } from '../export-crypto'
import { exportText, parseExportRequest, writeExportFile } from '../export-file'
import { registerPrivacyIpc } from './privacy-ipc'
import { registerCertificateIpc } from './certificate-ipc'
import { openCertificateManager } from './certificate-manager'
import { getWindowManager } from './window-manager-holder'
import { taskHoldsUnsentInput, taskPages } from './task-pages'
import { registerHardwareIpc } from './hardware-ipc'
import { registerClipboardIpc } from './clipboard-ipc'
import { registerUsageIpc } from './usage-ipc'
import { registerKeyExtIpc } from './key-ext-ipc'
import { registerAboutIpc } from './about'
import { registerScreensIpc } from './screens-ipc'
import { registerNewerDataIpc } from './newer-data-ipc'
import { problemReportEnv, registerProblemReportIpc } from './problem-report'
import { registerSharePickerIpc } from './share-picker'
import { registerExtensionsIpc } from './extensions-ipc'
import { ExtensionsService } from './extensions-service'
import { extensionsEnv } from './extensions-env'
import { moveTabsToSpace, showMenu } from './context-menus'
import { notifyAnnotateRequest } from './page-annotate'
import { sharePage } from './page-commands'
import { FeatureGates } from './feature-gate'
import { noteFailure } from './failure-notice'
import { Thumbnails, gateThumbnails } from './thumbnails'
import { profileReader, rendererHosts } from './renderer-hosts'
import { memoryPressure } from './sleep-pressure'
import { t, tp } from '@shared/i18n'
import { LOCAL_FILES_MAX, localFileUrls } from '@shared/local-documents'
import { DROPPED_LINKS_MAX, droppedLinkUrls } from '@shared/dropped-links'
import { isHistoryRange } from '@shared/history-range'
import { HISTORY_URL_MAX, TAB_URL_MAX, isId } from '@shared/state-clean'
import type { DefaultBrowserOutcome } from '@shared/default-browser'
import { isDefaultBrowser, makeDefaultBrowser } from './default-browser'
import { systemDefaultBrowserPorts } from './default-browser-ports'
import { tabCloseAction } from '@shared/tab-close'
import { settingsPath } from '@shared/settings-path'
import { noteExport } from './file-library'
import { closeOverlayOffering } from './discover-return'

const HISTORY_LIMIT_MAX = 500
/** The longest text a search of the history takes, over the addresses and titles as over the words of the pages. */
const HISTORY_QUERY_MAX = 500
/** The QR panel says by itself when a text is too long for a code; this only bounds what crosses the channel. */
const QR_TEXT_MAX = 4096
/** A multiple selection or drag can hold many tabs, not an unbounded list. */
const TAB_IDS_MAX = 1000
const NAV_COMMANDS = new Set<NavCommand>(['back', 'forward', 'reload', 'stop', 'purge', 'reader', 'float'])
const DOWNLOAD_COMMANDS = new Set<DownloadCommand>(['open', 'reveal', 'cancel', 'clear', 'pause', 'resume', 'retry', 'open-with'])
const MENU_KINDS = new Set<MenuTarget['kind']>(['tab', 'space', 'folder', 'download', 'split', 'nav', 'favorite', 'workview', 'toolbar', 'part'])

/** Panels the renderer may open. `permission` is main-only: a page must never be able to forge a prompt. */
export function validOverlay(request: unknown, store: Pick<StateStore, 'get'>): request is OverlayRequest {
  const r = request as Partial<OverlayRequest> | null
  switch (r?.panel) {
    case 'commandbar':
      // The "Onglets" mode is the function `tabSearch`: with it off the request is refused, as the menu entry and its shortcut are dead.
      return (COMMAND_BAR_MODES as readonly unknown[]).includes(r.mode) && typeof r.initial === 'string' && (r.mode !== 'tabs' || store.get().settings.tabSearch)
    // The tab overview is the function `tabGrid`; its pictures are the main process's to give.
    case 'tabgrid':
      return store.get().settings.tabGrid && r.pictures === undefined
    // The sheet of the shortcuts is the function `shortcutHelp`.
    case 'shortcuts':
      return r.essentials === true || (r.essentials === undefined && store.get().settings.shortcutHelp)
    // The notes panel is the function `notes`: with it off the request is refused, as the menu entry and its shortcut are. `compose` is true or absent;
    // `scope` is 'all' or absent (the one choice of the list a request may force: the others depend on the page on screen).
    case 'notes':
      return store.get().settings.notes && (r.compose === undefined || r.compose === true) && (r.scope === undefined || r.scope === 'all')
    case 'settings':
      return (r.pane === undefined || (SETTINGS_PANES as readonly unknown[]).includes(r.pane)) && (r.anchor === undefined || isSettingsAnchor(r.anchor))
    // The Extensions page: the target is the list, one extension's page or the shortcuts (an id that is not one gives the list).
    case 'extensions':
      return r.target === undefined || cleanExtensionsTarget(r.target) !== null
    // The history panel may open with the menu of « Effacer une période… » open: `clearRange` is true or absent.
    case 'history':
      return (r.clearRange === undefined || r.clearRange === true) && (r.find === undefined || (typeof r.find === 'string' && r.find.length <= HISTORY_QUERY_MAX))
    // « Gérer les espaces… », or the same panel with a space just taken away (« Supprimer l'espace… »).
    case 'spaces':
      return r.remove === undefined || store.get().spaces.some((space) => space.id === r.remove)
    case 'find':
    case 'findreplace':
    case 'import':
    // The first-launch guide, opened by the answer to the two questions that come before it (LaunchChoicesSheet); nothing in the request.
    case 'firstlaunch':
    case 'landmarks':
    case 'downloads':
    case 'archive':
    case 'capture':
    case 'sitedata':
    case 'readlater':
    // The file library takes nothing in its request; a private window is refused (canOpenInPrivate).
    case 'filelibrary':
    case 'spacecreate':
    // « Découvrir Lucium »: a list the interface opens from Pour commencer, the welcome and the command bar; nothing in the request.
    case 'discover':
    // « Personnaliser la barre d'outils… »: the sheet reads the settings of the window; nothing in the request.
    case 'toolbarlayout':
    // Recent notices: the list is the window's own, filled in by the main process whatever the request carries.
    case 'notices':
      return true
    // "Créer un raccourci pour ce site": the address must be one the shortcut can be kept at (https, or http on this machine), the title is shown as the name.
    case 'shortcut':
      return isSearchAddress(r.url) && typeof r.title === 'string' && r.title.length <= 200
    // The view can be switched off in the settings; a private window has no profile to list the cookies of (see canOpenInPrivate).
    case 'cookies':
      return store.get().settings.cookieManager
    case 'sessions':
      return (r.focus === undefined || r.focus === 'save') && (r.tabIds === undefined || (Array.isArray(r.tabIds) && r.tabIds.length <= TAB_IDS_MAX && r.tabIds.every((id) => typeof id === 'string')))
    // The strip of the split pane it hangs from, when it was opened from one.
    case 'site':
      return r.anchor === undefined || isPlusAnchor(r.anchor)
    case 'plus':
    // The list of the spaces: nothing but the button it hangs from (the list itself is drawn from the state the panel is shown).
    case 'spacelist':
    // The media player's popover: the bars it holds are the ones the snapshot says are open, whatever the request carries.
    case 'mediaplayer':
    // The extensions popover: the rows come from the snapshot of the window, whatever the request carries; only the button it hangs from is read.
    case 'extmenu':
      return isPlusAnchor(r.anchor)
    // The popover of a proxy: a profile an extension drives, and the mark it hangs from.
    case 'proxy':
      return isPlusAnchor(r.anchor) && typeof r.profileId === 'string' && Object.hasOwn(store.get().settings.profiles, r.profileId) && store.get().settings.profiles[r.profileId]?.proxyPilot !== undefined
    // The popover of proportions: a split view that exists and has two panes (the only one it can set), and the divider it hangs from.
    case 'splitratios':
      return typeof r.splitId === 'string' && store.get().splits.some((split) => split.id === r.splitId && hasRatioPicker(split)) && isPlusAnchor(r.anchor)
    case 'spacemenu':
      return typeof r.spaceId === 'string' && store.get().spaces.some((s) => s.id === r.spaceId) && isPlusAnchor(r.anchor)
    // The proposal is worked out in the panel from the state it is shown; the request only names the space it is for.
    case 'tidy':
      return typeof r.spaceId === 'string' && store.get().spaces.some((s) => s.id === r.spaceId)
    case 'space':
      return typeof r.spaceId === 'string' && store.get().spaces.some((s) => s.id === r.spaceId) && (r.focus === undefined || (SPACE_EDITOR_FOCUS as readonly unknown[]).includes(r.focus)) && (r.anchor === undefined || isPlusAnchor(r.anchor))
    case 'favorite':
      return typeof r.favoriteId === 'string' && store.get().favorites.some((f) => f.id === r.favoriteId) && (r.anchor === undefined || isPlusAnchor(r.anchor))
    // The function off, no sheet; one that names a split view or a view names one that exists, and never both (a private window is refused: canOpenInPrivate).
    case 'workviews':
      return store.get().settings.workViewsEnabled
    case 'workview':
      return (
        store.get().settings.workViewsEnabled &&
        !(r.splitId !== undefined && r.viewId !== undefined) &&
        (r.splitId === undefined || (typeof r.splitId === 'string' && store.get().splits.some((split) => split.id === r.splitId))) &&
        (r.viewId === undefined || (typeof r.viewId === 'string' && store.get().workViews.some((view) => view.id === r.viewId))) &&
        (r.full === undefined || r.full === true) &&
        (r.anchor === undefined || isPlusAnchor(r.anchor))
      )
    case 'tab':
      return typeof r.tabId === 'string' && store.get().tabs.some((t) => t.id === r.tabId) && (r.focus === undefined || r.focus === 'name' || r.focus === 'icon') && (r.anchor === undefined || isPlusAnchor(r.anchor))
    case 'windowname':
      return store.get().settings.nameWindows && (r.anchor === undefined || isPlusAnchor(r.anchor))
    // The library functions can be switched off in the settings; a private window keeps no bookmark and no folder (see canOpenInPrivate).
    case 'bookmarks':
      return store.get().settings.bookmarkManager
    case 'livefolder':
      return store.get().settings.liveFolders && (r.folderId === undefined || (typeof r.folderId === 'string' && store.get().folders.some((f) => f.id === r.folderId && f.live !== undefined)))
    // One folder that exists (a private window keeps no folder, see canOpenInPrivate).
    case 'foldericon':
      return typeof r.folderId === 'string' && store.get().folders.some((f) => f.id === r.folderId)
    case 'autoreload':
      return typeof r.tabId === 'string' && store.get().tabs.some((t) => t.id === r.tabId) && (r.anchor === undefined || isPlusAnchor(r.anchor))
    case 'theme':
      return typeof r.spaceId === 'string' && store.get().spaces.some((s) => s.id === r.spaceId) && (r.from === undefined || r.from === 'space')
    case 'boost':
      return typeof r.host === 'string' && r.host.length > 0 && r.host.length < 254 && (r.id === undefined || typeof r.id === 'string')
    // Local page translation: the panel exists only while the function is on (a private window may open it: it translates with the packs it has and writes nothing).
    case 'translate':
      return store.get().settings.translateLocal
    // Its popover, hung from the toolbar button: the same rule, and the place of the button.
    case 'translatepop':
      return store.get().settings.translateLocal && isPlusAnchor(r.anchor)
    // The key of the address field, hung from it: like the vault's panel, never in a private window.
    case 'passwordoffer':
      return store.get().settings.passwordManager && isPlusAnchor(r.anchor)
    case 'qr':
      return typeof r.text === 'string' && r.text.length > 0 && r.text.length <= QR_TEXT_MAX && store.get().settings.qrCode
    // Nothing to choose: the sheet asks for the certificate of the page on screen (`pageCertificate`), so a request that carries something is no more than ignored.
    case 'certificate':
      return true
    // Off by default; a private window may open it (it keeps nothing, and the text never crosses a channel).
    case 'json':
      return store.get().settings.jsonFormatter
    // Off by default; never in a private window (see canOpenInPrivate).
    case 'passwords':
      return store.get().settings.passwordManager
    default:
      return false
  }
}

/** Registers IPC handlers. Only the UI surfaces we own may call them. Returns what lets go of what the window holds on the shared state once it is closed. */
export function registerIpc(browser: Browser, store: StateStore, win: BrowserWindow, trustedIds: Set<number>): () => void {
  // Called once per window group (the main window, each private window): a message goes to the registration of the window that sent it.
  const ipcMain = scopedIpc(electronIpc, trustedIds)
  const guard = (sender: WebContents, channel: string): boolean => {
    if (trustedIds.has(sender.id)) {
      // The application is locked: the interface may read the (skeleton) snapshot and unlock, and nothing else.
      // A private window left alone is covered by its own lock (shared/private-lock.ts), and is answered the same way.
      return (!getLockService()?.isAppLocked() && !browser.isWindowLocked()) || OPEN_WHILE_LOCKED.has(channel)
    }
    console.warn(`[ipc] ignored ${channel} from untrusted sender ${sender.getURL().split('?')[0]}`)
    return false
  }
  const on = <A extends unknown[]>(channel: string, handler: (...args: A) => void) =>
    ipcMain.on(channel, (e, ...args) => {
      if (guard(e.sender, channel)) handler(...(args as A))
    })
  // A tab the interface names by its id, for a request that acts outside the reducer: the interface was never shown a tab a lock hides, so an id of one
  // (forged, or kept from before the lock) reaches nothing, as for the menus and the readable mode.
  const shownTab = (tabId: unknown): tabId is string => isId(tabId) && !browser.namesLockedTarget({ id: tabId })

  ipcMain.handle(Channel.getSnapshot, (e) => (guard(e.sender, Channel.getSnapshot) ? browser.snapshot() : null))

  // The download folders the user picked in the folder box (`chooseFolder`, below), and the ones the profiles already have.
  const downloadFolders = new DownloadFolders()
  // What the interface sends is `unknown` until it is checked: the type of an action is a promise only the main process' own code keeps.
  ipcMain.handle(Channel.dispatch, (e, action: unknown) => {
    if (!guard(e.sender, Channel.dispatch)) return
    downloadFolders.noteProfiles(store.get().settings.profiles)
    if (!interfaceMayDispatch(action, store.get().settings.extensionPaths, store.get().settings.openWithApps, downloadFolders)) {
      console.warn('[ipc] an action the interface may not dispatch was refused:', typeof action === 'object' && action !== null ? String((action as { type?: unknown }).type).slice(0, 64) : typeof action)
      return
    }
    browser.dispatchFromInterface(action as Action)
  })

  // Bounds a text the interface sends. The line names the channel and the length, never the text: it is browsing data.
  const tooLong = (channel: string, text: string, max: number): boolean => {
    if (text.length <= max) return false
    console.warn(`[ipc] ${channel} refused: ${text.length} characters, more than ${max}`)
    return true
  }

  // `profileId` (optional): the profile the history panel listed, so that what it asks never lands on the profile of another space (see Browser.forgetHistory).
  ipcMain.handle(Channel.searchHistory, (e, query: unknown, limit?: unknown, profileId?: unknown, spaceId?: unknown) =>
    guard(e.sender, Channel.searchHistory) && typeof query === 'string' && !tooLong(Channel.searchHistory, query, HISTORY_QUERY_MAX)
      ? browser.searchHistory(query, typeof limit === 'number' && Number.isInteger(limit) ? Math.min(Math.max(limit, 1), HISTORY_LIMIT_MAX) : undefined, typeof profileId === 'string' ? profileId : undefined, typeof spaceId === 'string' && spaceId.length <= 100 ? spaceId : undefined)
      : []
  )
  // The words of the full-text search (the text is bounded and folded by the index); nothing from a window that is not the interface.
  ipcMain.handle(Channel.searchPageContent, (e, query: unknown, profileId?: unknown, filters?: unknown) =>
    guard(e.sender, Channel.searchPageContent) && typeof query === 'string' && query.length <= HISTORY_QUERY_MAX ? browser.searchPageContent(query, typeof profileId === 'string' ? profileId : undefined, cleanSearchFilters(filters)) : []
  )
  ipcMain.handle(Channel.pageIndexStats, (e) => (guard(e.sender, Channel.pageIndexStats) ? browser.pageIndexStats() : { pages: 0, bytes: 0 }))
  ipcMain.handle(Channel.clearPageIndex, (e) => (guard(e.sender, Channel.clearPageIndex) ? browser.clearPageIndex() : false))
  ipcMain.handle(Channel.forgetHistory, (e, url: unknown, profileId?: unknown, undoable?: unknown) => {
    if (guard(e.sender, Channel.forgetHistory) && typeof url === 'string' && !tooLong(Channel.forgetHistory, url, HISTORY_URL_MAX)) browser.forgetHistory(url, typeof profileId === 'string' ? profileId : undefined, undoable === true)
  })
  // « Annuler » after a page was forgotten: the address of a web page and the id of a profile, nothing else. The page itself (its title, its visits)
  // is the one the history kept aside: a message cannot write an entry of its own making.
  ipcMain.handle(Channel.putBackHistory, (e, url: unknown, profileId: unknown) => {
    if (!guard(e.sender, Channel.putBackHistory)) return false
    if (typeof url !== 'string' || url.length > HISTORY_URL_MAX || !/^https?:\/\//i.test(url) || !isProfileId(profileId)) {
      console.warn('[ipc] a request to put a page back in the history was refused: it names no web address, or no profile')
      return false
    }
    return browser.putBackHistory(url, profileId)
  })

  // « Effacer l'historique » over a span: one of five words and a named profile, never two moments (a message cannot name a span of its own).
  ipcMain.handle(Channel.forgetHistoryRange, (e, range: unknown, profileId: unknown) => {
    if (!guard(e.sender, Channel.forgetHistoryRange)) return 0
    if (!isHistoryRange(range) || typeof profileId !== 'string') {
      console.warn('[ipc] a request to forget a span of the history was refused: it names no known span, or no profile')
      return 0
    }
    return browser.forgetHistoryRange(range, profileId)
  })

  ipcMain.handle(Channel.loadExtension, async (e) => {
    if (!guard(e.sender, Channel.loadExtension)) return
    await loadExtensionFromDialog(browser, store, win)
  })

  ipcMain.handle(Channel.defaultBrowser, async (e) => guard(e.sender, Channel.defaultBrowser) && (await isDefaultBrowser(systemDefaultBrowserPorts())))
  ipcMain.handle(Channel.setDefaultBrowser, async (e): Promise<DefaultBrowserOutcome> => (guard(e.sender, Channel.setDefaultBrowser) ? makeDefaultBrowser(systemDefaultBrowserPorts()) : 'failed'))
  ipcMain.handle(Channel.appIconIssue, (e) => (guard(e.sender, Channel.appIconIssue) ? appIconIssue() : null))
  ipcMain.handle(Channel.clearProfile, async (e, profileId: unknown) => {
    if (!guard(e.sender, Channel.clearProfile) || typeof profileId !== 'string') return
    // The erasure of a profile a locked space uses is the lock's to refuse, as every other request on that space (« Tout effacer » asks in the main process).
    const refusal = profileClearRefusal(store.get(), getLockService()?.lockedSpaces() ?? [], profileId)
    if (refusal !== null) throw new Error(refusal)
    await browser.clearProfile(profileId)
  })
  ipcMain.handle(Channel.deleteProfile, async (e, profileId: unknown) => {
    if (guard(e.sender, Channel.deleteProfile) && typeof profileId === 'string') await browser.deleteProfile(profileId)
  })
  ipcMain.handle(Channel.chooseFolder, async (e) => {
    if (!guard(e.sender, Channel.chooseFolder)) return null
    const owner = BrowserWindow.fromWebContents(e.sender) ?? win
    const picked = await dialog.showOpenDialog(owner, { properties: ['openDirectory', 'createDirectory'], title: t('ipc.choisir-un-dossier') })
    const folder = picked.canceled ? null : (picked.filePaths[0] ?? null)
    downloadFolders.note(folder)
    return folder
  })
  ipcMain.handle(Channel.exportData, async (e, raw: unknown): Promise<ExportReply> => {
    if (!guard(e.sender, Channel.exportData)) return null
    const request = parseExportRequest(raw)
    if (!request.ok) return { ok: false, message: request.message, ...(request.reason ? { reason: request.reason } : {}) }
    // The file holds every space: while one is locked, its tabs would leave in it in the clear.
    if ((getLockService()?.lockedSpaces().length ?? 0) > 0) return { ok: false, message: t('ipc.deverrouillez-vos-espaces-avant-d-exporter') }
    // An empty passphrase is the plain export of before.
    const passphrase = request.passphrase === null || request.passphrase === '' ? null : request.passphrase
    const owner = BrowserWindow.fromWebContents(e.sender) ?? win
    const saved = await dialog.showSaveDialog(owner, {
      title: t('ipc.exporter-les-donnees'),
      defaultPath: passphrase === null ? 'lucium-donnees.json' : 'lucium-donnees-chiffrees.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (saved.canceled || !saved.filePath) return null
    try {
      // The state of every window: with windows of their own, this window's view lists its tabs only, and the file is what a restore reads back.
      const { text, encrypted } = await exportText(persistableState(store.root().get()), passphrase)
      // Only the user reads a file that holds a whole browsing session.
      writeExportFile(saved.filePath, text)
      noteExport(saved.filePath)
      return { ok: true, path: saved.filePath, encrypted }
    } catch (error) {
      // The message is the cause, never the request: the passphrase is not in any line this logs.
      console.error('[export] the data could not be exported:', error instanceof ExportCryptoError ? error.kind : error instanceof Error ? error.name : typeof error)
      return { ok: false, message: error instanceof ExportCryptoError ? exportErrorMessage(error) : t('ipc.exportation-echouee', { detail: String((error as Error).message ?? error) }) }
    }
  })
  on<[string, unknown]>(Channel.answerPassphrase, (id, passphrase) => {
    // The passphrase goes to the question that asked for it (the restore of an encrypted export) and nowhere else.
    if (isId(id) && (passphrase === null || (typeof passphrase === 'string' && passphrase.length <= PASSPHRASE_MAX))) browser.answerPassphrase(id, passphrase)
  })
  ipcMain.handle(Channel.exportBookmarks, async (e, raw: unknown) => {
    if (!guard(e.sender, Channel.exportBookmarks)) return { path: null, message: t('feature.demande-refusee') }
    const options = parseBookmarksExportRequest(raw)
    if (!options) return { path: null, message: t('ipc.demande-d-export-invalide') }
    // The state of every window, as « Exporter les données… »: with windows of their own, this window's view lists its own Today tabs only.
    return exportBookmarks({ win: BrowserWindow.fromWebContents(e.sender) ?? win, state: store.root().get(), isPrivate: browser.isPrivate(), lockedSpaces: getLockService()?.lockedSpaces() ?? [] }, options)
  })
  // Erasing a profile cannot be undone: the interface lists the unused ones, asks, and only then sends the ids the user agreed to.
  ipcMain.handle(Channel.unusedProfiles, (e) => (guard(e.sender, Channel.unusedProfiles) ? browser.unusedProfileIds() : []))
  ipcMain.handle(Channel.purgeProfiles, (e, profileIds: unknown) => {
    if (!guard(e.sender, Channel.purgeProfiles)) return 0
    // A request that is not a plain list of profile names erases nothing.
    const requested = parsePurgeRequest(profileIds)
    return requested === null ? 0 : browser.purgeUnusedProfiles(requested)
  })

  on<[NavCommand]>(Channel.nav, (command) => {
    if (NAV_COMMANDS.has(command)) browser.nav(command)
  })

  on<[unknown]>(Channel.openOverlay, (request) => {
    if (validOverlay(request, store)) browser.openOverlay(request)
  })

  on<[unknown]>(Channel.closeOverlay, (comeBack) => closeOverlayOffering(browser, comeBack))

  on<[string, CommandBarMode, boolean | undefined, unknown]>(Channel.submitUrl, (url, mode, instant, privately) => {
    // Anything but « absent » or `false` asks for privacy: a malformed flag must not turn into an ordinary tab, which is saved.
    if (typeof url === 'string' && !tooLong(Channel.submitUrl, url, TAB_URL_MAX)) browser.submitUrl(url, (COMMAND_BAR_MODES as readonly unknown[]).includes(mode) ? mode : 'new', instant === true, privately !== undefined && privately !== false)
  })

  on<[string, unknown]>(Channel.find, (text, options) => {
    if (typeof text === 'string') browser.findInPage(text.slice(0, FIND_TEXT_MAX), parseFindOptions(options))
  })

  on<[MenuTarget]>(Channel.showMenu, (target) => {
    // The menu of a tab, folder or split view a lock hides would copy its address and act on it: it is not offered.
    if (MENU_KINDS.has(target?.kind) && typeof target.id === 'string' && !browser.namesLockedTarget({ id: target.id }) && (target.kind !== 'part' || (SIDEBAR_PARTS as readonly string[]).includes(target.id))) showMenu(target, browser, store, win)
  })

  // The button ☰ of the toolbar (Windows: the window has no menu bar): the menu of the application, at the point the button names.
  // Answered when the menu closes, so that the bar drawn in the window keeps its title marked until then.
  ipcMain.handle(Channel.showAppMenu, (e, anchor: unknown) => {
    if (!guard(e.sender, Channel.showAppMenu)) return
    return new Promise<void>((closed) => {
      if (!browser.popupAppMenu(anchor, closed)) closed()
    })
  })

  on<[unknown, unknown]>(Channel.setPhonePreview, (id, raw) => {
    const choice = parsePhonePreview(raw)
    if (choice && shownTab(id)) browser.setPhonePreview(id, choice)
  })

  // A number inside the window, or nothing: it only moves a popover of ours.
  on<[unknown]>(Channel.setShieldAt, (x) => {
    if (x === null || (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 100_000)) browser.setShieldAt(x)
  })

  on<[unknown]>(Channel.togglePhonePreview, (id) => {
    if (shownTab(id)) browser.togglePhonePreview(id)
  })

  // « Relancer Lucium » of the Settings: no argument, and nothing to restart for means no restart, whoever asks.
  on<[]>(Channel.restartForGraphics, () => {
    const { settings } = store.get()
    if (graphicsRestartPending(settings) || protectedVideosRestartPending(settings)) restartLuciumFromSettings()
  })

  // The button of the Settings: the page is the one the main process has on screen, never one the message names. `watchPage` refuses the rest.
  on<[]>(Channel.watchCurrentPage, () => {
    void browser.watchPage(false).catch((error: unknown) => console.error('[page watch] cannot watch the page on screen:', error))
  })

  on<[string, DownloadCommand]>(Channel.downloadAction, (id, command) => {
    if (typeof id !== 'string' || !DOWNLOAD_COMMANDS.has(command)) return
    const path = browser.downloadPath(id)
    if (command === 'cancel') browser.cancelDownload(id)
    else if (command === 'clear') browser.clearDownload(id)
    else if (command === 'pause') browser.pauseDownload(id)
    else if (command === 'resume') browser.resumeDownload(id)
    else if (command === 'retry') void browser.retryDownload(id).catch((error: unknown) => console.error('[downloads] cannot ask again for a download:', error))
    else if (path && command === 'reveal') browser.revealDownload(id)
    else if (path && command === 'open') void browser.openDownload(id).catch((error: unknown) => console.error(`[downloads] cannot open ${path}:`, error))
    else if (path && command === 'open-with') void browser.openDownloadWith(id).catch((error: unknown) => console.error(`[downloads] cannot open ${path} with an application:`, error))
  })

  on<[unknown]>(Channel.dragDownload, (id) => {
    void browser.dragDownload(id).catch((error: unknown) => console.error('[downloads] cannot drag a download:', error))
  })

  on<[unknown]>(Channel.chooseOpenWith, (type) => {
    void browser.chooseOpenWithApplication(type).catch((error: unknown) => console.error('[downloads] cannot choose an application:', error))
  })

  on<[string, boolean, boolean]>(Channel.answerPermission, (id, allow, remember) => {
    if (isId(id)) browser.answerPermissionFromPanel(id, allow === true, remember === true)
  })

  // The credentials stay in this handler's arguments: they are never logged, stored or put in the state.
  on<[string, unknown]>(Channel.answerAuth, (id, credentials) => {
    if (isId(id)) browser.answerAuth(id, credentialsOf(credentials), false, (credentials as { remember?: unknown } | null)?.remember === true)
  })

  // The box « sans redemander » and the certificate are read again by the browser: only a certificate it offered for this question is presented.
  on<[unknown, unknown, unknown]>(Channel.answerClientCertificate, (id, fingerprint, remember) => {
    if (isId(id) && (fingerprint === null || typeof fingerprint === 'string')) browser.answerClientCertificate(id, fingerprint, remember === true)
  })
  on(Channel.openCertificateManager, () => {
    void openCertificateManager(process.platform, (path) => shell.openPath(path)).then((opened) => {
      if (!opened) browser.showToast(t('certificates.gestionnaire-introuvable'))
    })
  })

  // The sheet of an extension (install or update from the Web Store): the answer of the window that shows it; any other id does nothing.
  on<[unknown, unknown, unknown]>(Channel.answerExtensionReview, (id, allow, proxy) => {
    if (isId(id) && typeof allow === 'boolean') browser.answerExtensionReviewFromPanel(id, allow, proxy === true)
  })

  // The sheet « Lucium {version} est disponible »: one word of three, read again by the browser; any other message does nothing.
  on<[unknown]>(Channel.answerUpdateOffer, (choice) => browser.answerUpdateOffer(choice))

  // Files dropped on a window open in tabs of the main window. The interface sends paths and is not trusted: they are read again here, a type a tab
  // would download is refused, and the user is told when something was left out (the drop would otherwise do nothing, and look broken).
  on<[unknown]>(Channel.openLocalFiles, (paths) => {
    const { urls, refused } = localFileUrls(paths)
    urls.forEach((url, i) => browser.dispatch({ type: 'tab/open', url, background: i > 0, ...(browser.isPrivate() ? { private: true } : {}) }))
    if (refused > 0) browser.showToast(t('ipc.fichiers-non-ouverts', { max: LOCAL_FILES_MAX }))
  })

  // A link another application dropped on a window opens in new tabs of the window, in the space on show and with no opener (so no referrer): the way a link
  // from another application opens. The interface only sends the text of the drop, which is read again here: it is a text, at most 16 KB, and every address in it
  // is a web address with no name or password (shared/dropped-links.ts). Whatever is left out is counted, and the user is told.
  on<[unknown]>(Channel.openDroppedLinks, (text) => {
    const { urls, refused } = droppedLinkUrls(text)
    urls.forEach((url, i) => browser.dispatch({ type: 'tab/open', url, background: i > 0, ...(browser.isPrivate() ? { private: true } : {}) }))
    if (refused > 0) browser.showToast(tp('ipc.liens-deposes-non-ouverts', refused, { max: DROPPED_LINKS_MAX }))
  })

  on(Channel.openWebStore, () => {
    browser.openWebStore()
    if (win.isDestroyed()) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  })

  // Uninstalling and looking for updates are run by the main window's browser, which asks the user to confirm and tells how it went.
  on<[unknown, unknown]>(Channel.extensionUninstall, (profileId, extensionId) => {
    if (browser.isPrivate() || !isProfileId(profileId) || !isExtensionId(extensionId)) return
    void browser.extensionControl?.uninstall(profileId, extensionId)
  })
  on<[unknown]>(Channel.extensionUpdates, (target) => {
    if (browser.isPrivate()) return
    if (target === undefined || target === null) return void browser.extensionControl?.checkUpdates()
    const { profileId, extensionId } = (typeof target === 'object' ? target : {}) as { profileId?: unknown; extensionId?: unknown }
    if (isProfileId(profileId) && isExtensionId(extensionId)) void browser.extensionControl?.reviewUpdate(profileId, extensionId)
  })

  // The value typed in the box of a page's prompt() stays in this handler's arguments: it goes to the page, and is never logged or stored.
  on<[string, unknown]>(Channel.answerDialog, (id, answer) => {
    if (!isId(id)) return
    const parsed = parsePromptAnswer(answer)
    // An answer that is not one is a cancel, not a box left open: the page is waiting for it.
    if (!parsed) console.warn('[dialog] the interface sent an answer that is not one; the box is cancelled')
    browser.answerDialog(id, parsed ?? PROMPT_CANCELLED)
  })

  on<[boolean]>(Channel.hotEdge, (inside) => browser.hotEdge(inside === true))

  // The pictures of the hover cards are taken (two shots per page shown, kept in memory) only while the cards are on.
  const gates = new FeatureGates(store)
  const thumbnails = gateThumbnails(gates, () => new Thumbnails(browser, store))
  // The panel of ⌃Tab shows the same pictures as the hover card (none while the cards are switched off). A picture of a page of a locked space is a
  // picture of what the lock hides: `Thumbnails.get` gives none, for the card as for the panel.
  browser.setThumbnailSource({ get: (tabId) => thumbnails.current()?.get(tabId) ?? null, forgetLocked: () => thumbnails.current()?.forgetLocked() })
  ipcMain.handle(Channel.tabThumbnail, (e, tabId: unknown) => (guard(e.sender, Channel.tabThumbnail) && isId(tabId) ? (thumbnails.current()?.get(tabId) ?? null) : null))

  ipcMain.handle(Channel.blockedCount, (e, tabId: unknown) => (guard(e.sender, Channel.blockedCount) && shownTab(tabId) ? browser.blockedCount(tabId) : 0))
  ipcMain.handle(Channel.blockedHosts, (e, tabId: unknown) => (guard(e.sender, Channel.blockedHosts) && shownTab(tabId) ? browser.blockedHosts(tabId) : NO_BLOCKED_REPORT))
  ipcMain.handle(Channel.sessionBlockedCount, (e) => (guard(e.sender, Channel.sessionBlockedCount) ? browser.sessionBlockedCount() : 0))
  // The address is checked first: the request is made here, by the main process, and only to an address of this computer
  // (the rule of the summary, isOllamaAddress). Any other host is asked nothing, not even its list of models.
  ipcMain.handle(Channel.ollamaTest, (e, url: unknown) => {
    if (!guard(e.sender, Channel.ollamaTest) || typeof url !== 'string') return { ok: false, error: 'invalid address' }
    if (!isOllamaAddress(url)) return { ok: false, error: t('summary.adresse-non-locale', { settingsPath: settingsPath('summary') }) }
    // The same way out as the summary (shell/ollama-fetch.ts), not the fetch of Node, and like it without the cookies or the HTTP credentials
    // of a session.
    return testOllamaConnection(url, ollamaFetch)
  })
  // The models of that server for the list of the settings: the same checks and the same way out, asked by a click of the AI settings only.
  ipcMain.handle(Channel.ollamaModels, (e, url: unknown) => {
    if (!guard(e.sender, Channel.ollamaModels) || typeof url !== 'string') return { ok: false, error: 'invalid address' }
    if (!isOllamaAddress(url)) return { ok: false, error: t('summary.adresse-non-locale', { settingsPath: settingsPath('summary') }) }
    return listOllamaModels(url, ollamaFetch)
  })
  ipcMain.handle(Channel.sessionBlockedByKind, (e) => (guard(e.sender, Channel.sessionBlockedByKind) ? browser.sessionBlockedByKind() : { ads: 0, banners: 0 }))
  ipcMain.handle(Channel.resetSessionBlockedCount, (e) => {
    if (guard(e.sender, Channel.resetSessionBlockedCount)) {
      browser.resetSessionBlockedCount()
      return true
    }
    return false
  })
  ipcMain.handle(Channel.updateFilterLists, async (e) => {
    if (guard(e.sender, Channel.updateFilterLists)) await browser.updateFilterLists()
  })

  on<[unknown, unknown]>(Channel.moveTabsToSpace, (ids, spaceId) => {
    // A tab the lock hides is not the interface's to move: it never saw it.
    if (Array.isArray(ids) && ids.length <= TAB_IDS_MAX && ids.every(isId) && isId(spaceId) && !browser.namesLockedTarget({ ids })) moveTabsToSpace(browser, store, win, ids as string[], spaceId)
  })

  // Tab rows of the sidebar start or end a drag: the other windows take a drop of them (the drop names a place of the list, never the tabs).
  on<[unknown, unknown]>(Channel.tabDrag, (phase, ids) => {
    if (phase === 'start') browser.beginTabDrag(ids)
    else if (phase === 'end') browser.endTabDrag()
  })
  on<[unknown]>(Channel.dropWindowTabs, (target) => browser.dropForeignTabs(target))

  ipcMain.handle(Channel.suggest, (e, query: unknown) => {
    const state = store.get()
    const { url: searchUrlTemplate, suggestions } = activeSearch(state)
    if (!guard(e.sender, Channel.suggest) || typeof query !== 'string' || !suggestions) return []
    // What is typed in a private window, or over a private tab, goes nowhere. Decided here: the interface is not trusted to have held its question back.
    if (typedStaysPrivate(state, browser.isPrivate())) return []
    // While a VPN extension routes a profile, what is typed would leave by the person's own address: no suggestion is asked (shared/extension-proxy.ts).
    if (holdsOwnLookups(state.settings)) return []
    // Nothing cached and no credentials (see SUGGEST_FETCH_INIT): `net` is the application's own session.
    // `userAgentFallback` is what the pages present (`presentPagesAsChrome`).
    return fetchSuggestions(searchUrlTemplate, query, (url, init) => net.fetch(url, init), app.userAgentFallback)
  })

  on<[{ x: number; y: number; width: number; height: number }, unknown]>(Channel.captureRegion, (rect, then) => {
    const ok = [rect?.x, rect?.y, rect?.width, rect?.height].every((n) => typeof n === 'number' && Number.isFinite(n))
    // Close the selection overlay first so the next frame is the page itself.
    browser.closeOverlay()
    if (ok && rect.width >= 4 && rect.height >= 4) {
      void captureSelectionOrTell(browser, rect, (message) => browser.showToast(message), parseCaptureThen(then) ?? undefined, win)
    }
  })

  // The tile of the site panel: the page annotation starts or ends here (shell/page-annotate.ts decides which window may). No argument: nothing to validate.
  on<[]>(Channel.annotatePage, () => notifyAnnotateRequest(browser.annotationSource()))

  on<[]>(Channel.captureFullPage, () => void captureFromLayer(browser, true))

  on<[]>(Channel.captureVisible, () => void captureFromLayer(browser, false))

  ipcMain.handle(Channel.siteColor, (e) => (guard(e.sender, Channel.siteColor) ? browser.siteColor() : null))

  on<[string]>(Channel.openSidePanel, (extensionId) => {
    // Only an extension that asked for it opens its panel from a click on its icon.
    if (typeof extensionId !== 'string' || store.get().sidePanelBehavior[extensionId] !== true) return
    try {
      browser.openSidePanel(extensionId, undefined)
    } catch (error) {
      console.warn(`[side panel] ${extensionId} could not open from its icon:`, (error as Error).message)
    }
  })

  on<[string]>(Channel.activateExtension, (extensionId) => {
    // Only a loaded extension can be clicked. The overlay goes first so the popup opens on the page, not under the command bar.
    if (typeof extensionId !== 'string' || !browser.snapshot().extensions.some((e) => e.id === extensionId)) return
    browser.closeOverlay()
    void browser.activateExtension(extensionId).catch((error: unknown) => console.warn(`[extensions] ${extensionId} could not be activated:`, (error as Error).message))
  })

  // The processor in % of one core over each reader's own interval (shell/process-meter.ts): the task manager and the card of a tab each have their meter.
  const measureForTaskManager = processMeter()
  const measureForCard = processMeter()
  ipcMain.handle(Channel.listProcesses, async (e) => {
    if (!guard(e.sender, Channel.listProcesses)) return []
    const raw = measureForTaskManager()
    // A lock hides the tabs of its spaces from the interface, and this window is part of the interface: their titles stay behind it. A private tab is not named either.
    // The tabs of every window: with windows of their own, the view of this one lists its own only.
    const state = store.root().get()
    const view = getLockService()?.view()
    const locked = view ? hiddenIds(state, view) : new Set<string>()
    const untitled = { locked, private: new Set(state.tabs.filter((t) => t.private === true).map((t) => t.id)) }
    const { pages, pageTabs, group, sleeping } = withoutHiddenTitles({ pages: taskPages(browser), pageTabs: browser.pageTabs(), group: browser.rendererHosts(), sleeping: browser.sleepingTabs() }, untitled)
    // Every renderer is named after what it draws (the interface of a window, an extension, the frames of other sites of a tab, a worker…), never by an address.
    const hosts = await rendererHosts({
      group,
      pages,
      renderers: raw.filter((p) => p.type === 'Tab').map((p) => p.pid),
      profileOf: profileReader(knownProfiles(state)),
      tabOnOrigin: (origin) => {
        const tab = state.tabs.find((t) => t.private !== true && !locked.has(t.id) && URL.canParse(t.url) && new URL(t.url).origin === origin)
        return tab ? tabName(tab) : undefined
      }
    })
    const tabs = state.tabs
    // What "Fermer l’onglet" does is the rule of the sidebar's cross: a pinned tab is put to sleep, or leaves the pinned ones once asleep.
    const closeOf = (tabId: string, asleep: boolean) => {
      const tab = tabs.find((t) => t.id === tabId)
      return tab ? tabCloseAction(tab, asleep) : undefined
    }
    const live = processRows(raw, pages, hosts).map((row) => {
      const hit = row.kind === 'tab' ? pageTabs.get(row.pid) : undefined
      return hit ? { ...row, tabId: hit.tabId, space: hit.space, closeAction: closeOf(hit.tabId, false) } : row
    })
    // Sleeping tabs have no process: they get a negative pid of their own, no memory, and no way to be killed.
    const asleep = sleeping.map((tab, index) => ({ pid: -(index + 1), kind: 'tab' as const, name: tab.name, cpu: 0, memoryMb: 0, space: tab.space, tabId: tab.tabId, asleep: true, closeAction: closeOf(tab.tabId, true) }))
    return [...live, ...asleep]
  })
  const taskSnapshot = new TaskSnapshot()
  ipcMain.handle(Channel.taskSnapshot, async (e, choose: unknown) => {
    if (!guard(e.sender, Channel.taskSnapshot)) return null
    // Read here and not from the watch of the resource panel: it has no figures while no panel is open.
    const pressure = (await memoryPressure()) !== 'normal'
    // The measure is taken when the file is written, after the dialog if there is one. The addresses are those of every window (this store is the view of
    // the first one, which lists its own tabs only with windows of their own), without a private tab nor a locked space.
    return taskSnapshot.save(BrowserWindow.fromWebContents(e.sender), () => ({
      processes: measureForTaskManager(),
      tabs: browser.resourceTabCounts(),
      totalMemoryMb: totalmem() / 1024 / 1024,
      memoryPressure: pressure,
      addresses: browser.openTabAddresses()
    }), choose === true)
  })
  on<[]>(Channel.taskSnapshotReveal, () => taskSnapshot.reveal())
  // The card of a tab asks while it is open, a few times: the figures of the process of that tab's page, never another process's.
  ipcMain.handle(Channel.tabResources, (e, tabId: unknown) => {
    if (!guard(e.sender, Channel.tabResources)) return null
    return shownTab(tabId) ? browser.tabResources(tabId, measureForCard) : null
  })
  ipcMain.handle(Channel.killProcess, (e, pid: unknown, confirmed: unknown) => {
    // Only the process of a tab's page can be ended from the task manager, never the browser, a service, or the renderer of an extension.
    if (!guard(e.sender, Channel.killProcess)) return
    return endProcess(pid, confirmed, { ownPid: process.pid, pages: () => taskPages(browser), holdsUnsentInput: (id) => taskHoldsUnsentInput(browser, id), kill: (id) => process.kill(id) })
  })

  on<[number, boolean?]>(Channel.toastAction, (id, second) => {
    if (Number.isInteger(id)) browser.runToastAction(id, second === true)
  })
  on<[number]>(Channel.toastDismiss, (id) => {
    if (Number.isInteger(id)) browser.dismissToastById(id)
  })
  on<[number, unknown]>(Channel.toastTurn, (id, turn) => {
    if (!Number.isInteger(id)) return
    if (turn === 'next') browser.nextToast(id)
    else if (turn === 'later') browser.laterToast(id)
  })
  on<[number, boolean]>(Channel.toastHold, (id, held) => {
    if (Number.isInteger(id)) browser.holdToast(id, held === true)
  })
  on<[unknown]>(Channel.messagesSize, (size) => browser.setMessagesSize(size))
  // The card of a hovered tab: the sidebar asks for it, its view says its size, the pointer and what is clicked (each checked in shell/tab-card-host.ts).
  const card = (channel: string, act: (host: NonNullable<Browser['tabCard']>, raw: unknown, sender: number) => void): void => {
    ipcMain.on(channel, (e, raw: unknown) => {
      if (guard(e.sender, channel) && browser.tabCard) act(browser.tabCard, raw, e.sender.id)
    })
  }
  card(Channel.tabCard, (host, request, sender) => host.set(request, sender))
  card(Channel.tabCardFocus, (host, _raw, sender) => host.focus(sender))
  card(Channel.tabCardBlur, (host, _raw, sender) => host.blur(sender))
  card(Channel.tabCardSize, (host, size, sender) => host.setSize(size, sender))
  card(Channel.tabCardPointer, (host, inside, sender) => host.pointer(inside, sender))
  card(Channel.tabCardRun, (host, message, sender) => host.run(message, sender))
  card(Channel.tabCardEscape, (host, _raw, sender) => host.escape(sender))
  // "Quitter ce site ?": only an explicit true leaves the page; anything else is staying.
  on<[string, unknown]>(Channel.answerLeave, (id, leave) => {
    if (isId(id)) browser.answerLeave(id, leave === true)
  })
  // A question of Lucium: the button and the tick are checked against the question it waits for (shared/ask-sheet.ts).
  on<[string, unknown, unknown, unknown]>(Channel.answerAsk, (id, response, checked, choice) => {
    if (isId(id)) browser.answerAsk(id, response, checked, false, choice)
  })
  // The print sheet: the id, the settings and the rectangle are read again by its controller (print-sheet.ts).
  ipcMain.handle(Channel.printPreview, (e, id: unknown, settings: unknown) => (guard(e.sender, Channel.printPreview) ? browser.printSheet.preview(id, settings) : { ok: false }))
  on<[unknown, unknown]>(Channel.printPlace, (id, rect) => browser.printSheet.place(id, rect))
  on<[unknown, unknown, unknown]>(Channel.printAct, (id, action, settings) => void browser.printSheet.act(id, action, settings))
  on<[]>(Channel.whatsNewDismiss, () => browser.dismissWhatsNew())

  // The tile « Partager » of the site panel: the same system menu as Page › Share…; the page is the one on screen, read here, never from the request.
  on<[]>(Channel.shareSite, () => sharePage(browser, store, win))
  on<[unknown]>(Channel.qrImage, (action) => void runQrImage(browser, win, action))

  on<[]>(Channel.openDevTools, () => browser.devTools('tools'))
  on<[unknown, unknown]>(Channel.localSiteAction, (tabId, action) => runLocalSiteAction(browser, tabId, action))
  on<[unknown, unknown, unknown]>(Channel.pdfOcrAction, (tabId, action, argument) => runPdfOcrAction(browser, tabId, action, argument))
  ipcMain.handle(Channel.pdfOcrText, (e, tabId: unknown) => (guard(e.sender, Channel.pdfOcrText) ? pdfOcrText(browser, tabId) : null))

  on<[]>(Channel.closeSidePanel, () => browser.closeSidePanel())

  on<[string, string]>(Channel.zapStart, (host, id) => {
    if (typeof host === 'string' && host.length > 0 && host.length < 254 && isId(id)) void browser.startZap(host, id)
  })

  ipcMain.handle(Channel.siteCookieCount, (e, host: unknown, subdomains: unknown) =>
    guard(e.sender, Channel.siteCookieCount) && typeof host === 'string' && parseSiteHost(host) ? browser.siteCookieCount(host, subdomains === true) : 0
  )
  ipcMain.handle(Channel.clearSites, (e, request: unknown) => {
    if (!guard(e.sender, Channel.clearSites)) return []
    // Same distrust as for one site: any site or type that is not valid refuses the whole run, so nothing is erased on a doubt.
    const parsed = parseSiteDataBatchRequest(request)
    if (!parsed) throw new Error('Invalid site data request')
    if (!parsed.detached) return browser.clearSitesFor(parsed)
    // The panel has closed (or is about to): the run ends on its own and tells how it went.
    void browser.clearSitesInBackground(parsed).catch((error: unknown) => console.error('[site] cannot clear site data:', error))
    return []
  })
  on<[]>(Channel.clearSiteNow, () => {
    void browser.quickClearSite().catch((error: unknown) => console.error('[site] cannot clear site data:', error))
  })
  // The question and the erasure are the menu's own flow (clear-everything.ts); a kind that is not one of the two is refused there.
  on<[unknown]>(Channel.clearEverything, (kind) => void startClearEverything(kind))
  // The button of the space on screen is a button only: it reloads every tab of the space, the sleeping ones too, whatever `reloadAllWakes` says.
  on<[]>(Channel.reloadSpaceTabs, () => {
    void browser.reloadAllTabs(undefined, true, true).catch((error: unknown) => noteFailure('[reload-space] cannot reload the tabs:', error, (message) => browser.showToast(message), t('ipc.les-ongl-space')))
  })
  // The button of the sidebar says `true`: every tab, the sleeping ones too. The command bar says nothing, and the setting decides (as the menu does).
  // Only a real `true` counts: anything else the interface sends is the command.
  on<[unknown]>(Channel.reloadAllTabs, (everything) => {
    void browser.reloadAllTabs(undefined, everything === true ? true : undefined).catch((error: unknown) => noteFailure('[reload-all] cannot reload the tabs:', error, (message) => browser.showToast(message), t('ipc.les-onglets-n-ont-pas-pu-etre-actualises')))
  })

  // A tab row of the sidebar starts or ends a drag; the veil over the page answers with the zone of the drop. Anything else does nothing.
  on<[unknown, unknown]>(Channel.splitDrag, (phase, tabId) => {
    if (phase === 'start' && isId(tabId)) browser.beginSplitDrag(tabId)
    else if (phase === 'end') browser.endSplitDrag()
  })
  on<[unknown]>(Channel.splitDrop, (zone) => {
    if (isSplitDropZone(zone)) browser.dropOnPage(zone)
  })

  // The ⌃Tab panel has the keyboard while it is up: its keys come here, since the page is not told of the release of ⌃.
  on<[unknown]>(Channel.cycleKey, (raw) => {
    const key = parseCycleKey(raw)
    if (key) browser.cycleKeyFromPanel(key)
  })
  // The layout of the keyboard, read by the window: one keyboard for every window. What is not a layout changes nothing.
  on<[unknown]>(Channel.keyboardLayout, (raw) => {
    const characters = parseKeyLayout(raw)
    if (characters) setKeyboardLayout(characters)
  })

  on<[unknown]>(Channel.tabMute, (tabId) => {
    if (shownTab(tabId)) browser.toggleMute(tabId)
  })
  // The mark of a floating tab in the sidebar, and the place of its page: its window comes to the front, or its video comes back to the tab.
  on<[unknown, unknown]>(Channel.floatingVideoTab, (tabId, command) => {
    if (shownTab(tabId) && (command === 'show' || command === 'back')) browser.floatingVideoTab(tabId, command)
  })
  // The mark of a tab an extension captures the sound of: the person stops the capture. Only a tab id is taken; the browser asks the engine what runs.
  on<[unknown]>(Channel.stopTabCapture, (tabId) => {
    if (shownTab(tabId)) browser.stopTabCapture(tabId)
  })
  // The task manager lists the tabs of every window: the one that holds the page puts it to sleep. It answers whether the tab went, so that nothing is claimed that did not happen.
  ipcMain.handle(Channel.sleepTab, (e, tabId: unknown) => (guard(e.sender, Channel.sleepTab) && shownTab(tabId) ? browser.sleepTabAnywhere(tabId) : false))
  on<[unknown]>(Channel.showCookieBanner, (tabId) => {
    if (shownTab(tabId)) browser.showCookieBanner(tabId)
  })
  on<[unknown]>(Channel.thawTab, (tabId) => {
    if (isId(tabId)) void browser.thawTab(tabId)
  })

  on<[PeekAction]>(Channel.peekAction, (action) => {
    if (PEEK_ACTIONS.includes(action)) browser.peekAction(action)
  })

  on<[string, boolean]>(Channel.setScrollSynced, (splitId, on) => {
    if (isId(splitId) && typeof on === 'boolean') browser.setScrollSynced(splitId, on)
  })

  registerFeatureIpc(ipcMain, guard, browser, store, win)
  registerAnnotateIpc(ipcMain, guard, browser, win)
  registerFileOfferIpc(ipcMain, guard, browser)
  registerLockIpc(ipcMain, guard, browser)
  registerSyncIpc(ipcMain, guard, browser, win)
  registerLiveTokenIpc(ipcMain, guard, browser, store)
  registerFileLibraryIpc(ipcMain, guard, browser)
  registerPasswordIpc(ipcMain, guard, browser)
  registerCertificateIpc(ipcMain, guard, browser)
  registerPrivacyIpc(ipcMain, guard, browser, store, (url) => {
    const record = getWindowManager().openPrivate({ commandBar: url === undefined })
    if (url !== undefined) record.browser.submitUrl(url, 'new')
  })
  registerHardwareIpc(ipcMain, guard, browser)
  registerClipboardIpc(ipcMain, guard, clipboard)
  registerUsageIpc(ipcMain, guard, browser, store, win)
  registerKeyExtIpc(ipcMain, guard, browser, store)
  registerAboutIpc(ipcMain, guard, browser, win, store)
  registerScreensIpc(ipcMain, guard, win)
  registerNewerDataIpc(ipcMain, guard, browser)
  registerProblemReportIpc(ipcMain, guard, problemReportEnv(browser, store, win))
  // « Partager avec … »: the answer of the picker and the request for its pictures.
  registerSharePickerIpc(ipcMain, guard, browser)
  const releaseResources = registerResourceIpc(ipcMain, guard, browser)
  // The Extensions page: the boxes open over the window that asked (the page's own), which is the sender of the request being answered.
  let asking: WebContents | null = null
  const extensionsService = new ExtensionsService(extensionsEnv(browser, store, win, () => asking))
  registerExtensionsIpc(ipcMain, (sender, channel) => (asking = guard(sender, channel) ? sender : null) !== null, extensionsService)
  // The same page when it is a tab of this window: channels of its own, answered for the web contents of this window that show it, each message judged by the main
  // process (shell/internal-page-ipc.ts). The boxes of the service open over the window of the tab that asked.
  const internalPageSenders = { has: (id: number): boolean => (browser.internalPageTab(id) ?? null) !== null }
  registerInternalPageIpc(
    scopedIpc(electronIpc, internalPageSenders),
    {
      tabOf: (id) => browser.internalPageTab(id),
      isPrivate: () => browser.isPrivate(),
      snapshot: () => browser.snapshot(),
      appLocked: () => getLockService()?.isAppLocked() === true,
      openSettings: (pane, anchor) => browser.openOverlay({ panel: 'settings', pane, ...(anchor !== undefined ? { anchor } : {}) }),
      openWebStore: () => browser.openWebStore(),
      storeView: (id, rect) => browser.placeStoreView(id, rect),
      updates: (target) => void (target ? browser.extensionControl?.reviewUpdate(target.profileId, target.extensionId) : browser.extensionControl?.checkUpdates()),
      openFiles: (urls, refused) => {
        urls.forEach((url, i) => browser.dispatch({ type: 'tab/open', url, background: i > 0 }))
        if (refused > 0) browser.showToast(t('ipc.fichiers-non-ouverts', { max: LOCAL_FILES_MAX }))
      },
      openUrl: (url) => browser.dispatch({ type: 'tab/open', url }),
      asking: (sender) => void (asking = sender)
    },
    extensionsService
  )

  return () => {
    browser.setThumbnailSource(null)
    gates.disposeAll()
    releaseResources()
    releaseIpcScope(electronIpc, internalPageSenders)
  }
}

export async function loadExtensionFromDialog(browser: Browser, store: StateStore, win: BrowserWindow): Promise<void> {
  const picked = await dialog.showOpenDialog(win, {
    title: t('ipc.choisir-le-dossier-d-une-extension-non'),
    properties: ['openDirectory']
  })
  const [path] = picked.filePaths
  if (picked.canceled || !path) return
  let failure: unknown = null
  await browser.loadExtensions([path], (_p, error) => (failure = error))
  if (failure) {
    dialog.showErrorBox(t('ipc.extension-non-chargee'), `${path}\n\n${String((failure as Error).message ?? failure)}`)
    return
  }
  const known = store.get().settings.extensionPaths
  if (!known.includes(path)) browser.dispatch({ type: 'settings/update', patch: { extensionPaths: [...known, path] } })
}
