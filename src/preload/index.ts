import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { injectBrowserAction } from 'electron-chrome-extensions/browser-action'
import { Channel, isPrivateSurface, type LuciumApi, type LittleState, type OverlayRequest, type UiSnapshot } from '../shared/ipc'
import type { FloatingVideoState } from '../shared/floating-video'
import type { DrawnMenuMessage } from '../shared/page-menu'
import type { CallWindowState } from '../shared/call-window'
import type { ResourceReport } from '../shared/resources'

// The focus of the window, kept from the start: the main process tells it once the page has loaded, before the interface listens (main/shell/window-focus.ts).
let windowFocused: boolean | null = null
const windowFocusListeners = new Set<(focused: boolean) => void>()
ipcRenderer.on(Channel.windowFocus, (_e, focused: unknown) => {
  if (typeof focused !== 'boolean') return
  windowFocused = focused
  for (const listener of windowFocusListeners) listener(focused)
})

const api: LuciumApi = {
  getSnapshot: () => ipcRenderer.invoke(Channel.getSnapshot),
  dispatch: (action) => ipcRenderer.invoke(Channel.dispatch, action),
  nav: (command) => ipcRenderer.send(Channel.nav, command),
  openOverlay: (request) => ipcRenderer.send(Channel.openOverlay, request),
  closeOverlay: (comeBack) => (comeBack === undefined ? ipcRenderer.send(Channel.closeOverlay) : ipcRenderer.send(Channel.closeOverlay, comeBack)),
  submitUrl: (url, mode, instant, privately) => ipcRenderer.send(Channel.submitUrl, url, mode, instant, privately),
  loadExtension: () => ipcRenderer.invoke(Channel.loadExtension),
  find: (text, options) => ipcRenderer.send(Channel.find, text, options),
  searchHistory: (query, limit, profileId, spaceId) => ipcRenderer.invoke(Channel.searchHistory, query, limit, profileId, spaceId),
  forgetHistory: (url, profileId, undoable) => ipcRenderer.invoke(Channel.forgetHistory, url, profileId, undoable),
  putBackHistory: (url, profileId) => ipcRenderer.invoke(Channel.putBackHistory, url, profileId),
  forgetHistoryRange: (range, profileId) => ipcRenderer.invoke(Channel.forgetHistoryRange, range, profileId),
  searchPageContent: (query, profileId, filters) => ipcRenderer.invoke(Channel.searchPageContent, query, profileId, filters),
  pageIndexStats: () => ipcRenderer.invoke(Channel.pageIndexStats),
  clearPageIndex: () => ipcRenderer.invoke(Channel.clearPageIndex),
  showMenu: (target) => ipcRenderer.send(Channel.showMenu, target),
  showAppMenu: (anchor) => ipcRenderer.invoke(Channel.showAppMenu, anchor),
  setPhonePreview: (id, choice) => ipcRenderer.send(Channel.setPhonePreview, id, choice),
  togglePhonePreview: (id) => ipcRenderer.send(Channel.togglePhonePreview, id),
  setShieldAt: (x) => ipcRenderer.send(Channel.setShieldAt, x),
  watchCurrentPage: () => ipcRenderer.send(Channel.watchCurrentPage),
  restartForGraphics: () => ipcRenderer.send(Channel.restartForGraphics),
  downloadAction: (id, command) => ipcRenderer.send(Channel.downloadAction, id, command),
  dragDownload: (id) => ipcRenderer.send(Channel.dragDownload, id),
  answerPermission: (id, allow, remember) => ipcRenderer.send(Channel.answerPermission, id, allow, remember),
  answerAuth: (id, credentials) => ipcRenderer.send(Channel.answerAuth, id, credentials),
  answerClientCertificate: (id, fingerprint, remember) => ipcRenderer.send(Channel.answerClientCertificate, id, fingerprint, remember === true),
  openCertificateManager: () => ipcRenderer.send(Channel.openCertificateManager),
  answerExtensionReview: (id, allow, proxy) => ipcRenderer.send(Channel.answerExtensionReview, id, allow, proxy === true),
  revealNewerDataCopy: () => ipcRenderer.send(Channel.revealNewerDataCopy),
  answerUpdateOffer: (choice) => ipcRenderer.send(Channel.answerUpdateOffer, choice),
  openWebStore: () => ipcRenderer.send(Channel.openWebStore),
  pathOfDroppedFile: (file) => {
    try {
      return webUtils.getPathForFile(file)
    } catch (error) {
      // Not a file of the disk (a dragged picture of a page, say): there is nothing to open, and the cause is written.
      console.warn('[drop] no path for the dropped item:', error instanceof Error ? error.message : String(error))
      return ''
    }
  },
  openLocalFiles: (paths) => ipcRenderer.send(Channel.openLocalFiles, paths),
  openDroppedLinks: (text) => ipcRenderer.send(Channel.openDroppedLinks, text),
  extensionUninstall: (profileId, extensionId) => ipcRenderer.send(Channel.extensionUninstall, profileId, extensionId),
  extensionUpdates: (target) => ipcRenderer.send(Channel.extensionUpdates, target),
  answerDialog: (id, answer) => ipcRenderer.send(Channel.answerDialog, id, answer),
  answerLeave: (id, leave) => ipcRenderer.send(Channel.answerLeave, id, leave),
  answerAsk: (id, response, checked, choice) => ipcRenderer.send(Channel.answerAsk, id, response, checked, choice),
  printPreview: (id, settings) => ipcRenderer.invoke(Channel.printPreview, id, settings),
  printPlace: (id, rect) => ipcRenderer.send(Channel.printPlace, id, rect),
  printAct: (id, action, settings) => ipcRenderer.send(Channel.printAct, id, action, settings),
  answerShare: (id, picked, audio) => ipcRenderer.send(Channel.answerShare, id, picked, audio),
  shareThumbnails: (id, ids) => ipcRenderer.invoke(Channel.shareThumbnails, id, ids),
  hotEdge: (inside) => ipcRenderer.send(Channel.hotEdge, inside),
  littleAction: (id, command) => ipcRenderer.send(Channel.littleAction, id, command),
  onLittleState: (listener) => {
    const handler = (_e: Electron.IpcRendererEvent, state: LittleState) => listener(state)
    ipcRenderer.on(Channel.littleState, handler)
    return () => ipcRenderer.removeListener(Channel.littleState, handler)
  },
  siteColor: () => ipcRenderer.invoke(Channel.siteColor),
  captureRegion: (rect, then) => ipcRenderer.send(Channel.captureRegion, rect, then),
  captureFullPage: () => ipcRenderer.send(Channel.captureFullPage),
  annotatePage: () => ipcRenderer.send(Channel.annotatePage),
  captureVisible: () => ipcRenderer.send(Channel.captureVisible),
  annotateImage: (id) => ipcRenderer.invoke(Channel.annotateImage, id),
  fileOfferAnswer: (answer) => ipcRenderer.invoke(Channel.fileOfferAnswer, answer),
  fileOfferThumbnail: (id, key) => ipcRenderer.invoke(Channel.fileOfferThumbnail, id, key),
  annotateDone: (request) => ipcRenderer.invoke(Channel.annotateDone, request),
  closeSidePanel: () => ipcRenderer.send(Channel.closeSidePanel),
  openSidePanel: (extensionId) => ipcRenderer.send(Channel.openSidePanel, extensionId),
  activateExtension: (extensionId) => ipcRenderer.send(Channel.activateExtension, extensionId),
  zapStart: (host, id) => ipcRenderer.send(Channel.zapStart, host, id),
  siteCookieCount: (host, subdomains) => ipcRenderer.invoke(Channel.siteCookieCount, host, subdomains),
  clearSites: (request) => ipcRenderer.invoke(Channel.clearSites, request),
  clearSiteNow: () => ipcRenderer.send(Channel.clearSiteNow),
  clearEverything: (kind) => ipcRenderer.send(Channel.clearEverything, kind),
  reloadAllTabs: (everything?: boolean) => ipcRenderer.send(Channel.reloadAllTabs, everything === true),
  reloadSpaceTabs: () => ipcRenderer.send(Channel.reloadSpaceTabs),
  splitDrag: (phase, tabId) => ipcRenderer.send(Channel.splitDrag, phase, tabId),
  splitDrop: (zone) => ipcRenderer.send(Channel.splitDrop, zone),
  cycleKey: (key) => ipcRenderer.send(Channel.cycleKey, key),
  keyboardLayout: (characters) => ipcRenderer.send(Channel.keyboardLayout, characters),
  onCycleIndex: (listener) => {
    const handler = (_e: Electron.IpcRendererEvent, index: number) => listener(index)
    ipcRenderer.on(Channel.cycleIndex, handler)
    return () => ipcRenderer.removeListener(Channel.cycleIndex, handler)
  },
  onOpenAppMenu: (listener) => {
    const handler = () => listener()
    ipcRenderer.on(Channel.openAppMenu, handler)
    return () => ipcRenderer.removeListener(Channel.openAppMenu, handler)
  },
  onWindowFocus: (listener) => {
    windowFocusListeners.add(listener)
    if (windowFocused !== null) listener(windowFocused)
    return () => void windowFocusListeners.delete(listener)
  },
  setWindowName: (name) => ipcRenderer.send(Channel.setWindowName, name),
  windowSidebar: (change) => ipcRenderer.send(Channel.windowSidebar, change),
  goToWindow: (id) => ipcRenderer.send(Channel.goToWindow, id),
  omniboxEnter: (request) => ipcRenderer.send(Channel.omniboxEnter, request),
  omniboxInput: (request) => ipcRenderer.invoke(Channel.omniboxInput, request),
  omniboxCancel: () => ipcRenderer.send(Channel.omniboxCancel),
  resetZoom: () => ipcRenderer.send(Channel.resetZoom),
  bookmarksTransfer: (request) => ipcRenderer.invoke(Channel.bookmarksTransfer, request),
  openAsApp: () => ipcRenderer.send(Channel.openAsApp),
  defaultBrowser: () => ipcRenderer.invoke(Channel.defaultBrowser),
  setDefaultBrowser: () => ipcRenderer.invoke(Channel.setDefaultBrowser),
  appIconIssue: () => ipcRenderer.invoke(Channel.appIconIssue),
  clearProfile: (profileId) => ipcRenderer.invoke(Channel.clearProfile, profileId),
  deleteProfile: (profileId) => ipcRenderer.invoke(Channel.deleteProfile, profileId),
  unusedProfiles: () => ipcRenderer.invoke(Channel.unusedProfiles),
  purgeProfiles: (profileIds) => ipcRenderer.invoke(Channel.purgeProfiles, profileIds),
  chooseFolder: () => ipcRenderer.invoke(Channel.chooseFolder),
  chooseOpenWith: (type) => ipcRenderer.send(Channel.chooseOpenWith, type),
  toastAction: (id, second) => ipcRenderer.send(Channel.toastAction, id, second === true),
  toastDismiss: (id) => ipcRenderer.send(Channel.toastDismiss, id),
  toastTurn: (id, turn) => ipcRenderer.send(Channel.toastTurn, id, turn),
  toastHold: (id, held) => ipcRenderer.send(Channel.toastHold, id, held),
  messagesSize: (size) => ipcRenderer.send(Channel.messagesSize, size),
  tabCard: (request) => ipcRenderer.send(Channel.tabCard, request),
  tabCardFocus: () => ipcRenderer.send(Channel.tabCardFocus),
  tabCardSize: (size) => ipcRenderer.send(Channel.tabCardSize, size),
  tabCardPointer: (inside) => ipcRenderer.send(Channel.tabCardPointer, inside),
  tabCardRun: (tabId, command, anchor, target) => ipcRenderer.send(Channel.tabCardRun, { tabId, command, anchor, ...(target !== undefined ? { target } : {}) }),
  tabCardBlur: () => ipcRenderer.send(Channel.tabCardBlur),
  tabCardEscape: () => ipcRenderer.send(Channel.tabCardEscape),
  whatsNewDismiss: () => ipcRenderer.send(Channel.whatsNewDismiss),
  listProcesses: () => ipcRenderer.invoke(Channel.listProcesses),
  killProcess: (pid, confirmed) => ipcRenderer.invoke(Channel.killProcess, pid, confirmed),
  saveTaskSnapshot: (choose) => ipcRenderer.invoke(Channel.taskSnapshot, choose),
  revealTaskSnapshot: () => ipcRenderer.send(Channel.taskSnapshotReveal),
  shareSite: () => ipcRenderer.send(Channel.shareSite),
  qrImage: (action) => ipcRenderer.send(Channel.qrImage, action),
  openDevTools: () => ipcRenderer.send(Channel.openDevTools),
  localSiteAction: (tabId, action) => ipcRenderer.send(Channel.localSiteAction, tabId, action),
  pdfOcrAction: (tabId, action, argument) => ipcRenderer.send(Channel.pdfOcrAction, tabId, action, argument),
  pdfOcrText: (tabId) => ipcRenderer.invoke(Channel.pdfOcrText, tabId),
  exportData: (request) => ipcRenderer.invoke(Channel.exportData, request),
  exportBookmarks: (options) => ipcRenderer.invoke(Channel.exportBookmarks, options),
  answerPassphrase: (id, passphrase) => ipcRenderer.send(Channel.answerPassphrase, id, passphrase),
  lockUnlock: (request) => ipcRenderer.invoke(Channel.lockUnlock, request),
  lockConfigure: (request) => ipcRenderer.invoke(Channel.lockConfigure, request),
  sync: (request) => ipcRenderer.invoke(Channel.syncRequest, request),
  passwords: (request) => ipcRenderer.invoke(Channel.passwords, request),
  fileLibrary: (request) => ipcRenderer.invoke(Channel.fileLibrary, request),
  moveTabsToSpace: (ids, spaceId) => ipcRenderer.send(Channel.moveTabsToSpace, ids, spaceId),
  tabDrag: (phase, ids) => ipcRenderer.send(Channel.tabDrag, phase, ids),
  dropWindowTabs: (target) => ipcRenderer.send(Channel.dropWindowTabs, target),
  tabThumbnail: (tabId) => ipcRenderer.invoke(Channel.tabThumbnail, tabId),
  tabResources: (tabId) => ipcRenderer.invoke(Channel.tabResources, tabId),
  resourcePanel: (open) => ipcRenderer.send(Channel.resourcePanel, open === true),
  onResources: (listener) => {
    const handler = (_e: Electron.IpcRendererEvent, report: ResourceReport) => listener(report)
    ipcRenderer.on(Channel.resources, handler)
    return () => ipcRenderer.removeListener(Channel.resources, handler)
  },
  resourceAction: (action) => ipcRenderer.invoke(Channel.resourceAction, action),
  suggest: (query) => ipcRenderer.invoke(Channel.suggest, query),
  media: (request) => ipcRenderer.send(Channel.media, request),
  toggleMute: (tabId) => ipcRenderer.send(Channel.tabMute, tabId),
  floatingVideoAction: (command) => ipcRenderer.send(Channel.floatingVideoAction, command),
  onFloatingVideoState: (listener) => {
    const handler = (_e: Electron.IpcRendererEvent, state: FloatingVideoState) => listener(state)
    ipcRenderer.on(Channel.floatingVideoState, handler)
    return () => ipcRenderer.removeListener(Channel.floatingVideoState, handler)
  },
  floatingVideoTab: (tabId, command) => ipcRenderer.send(Channel.floatingVideoTab, tabId, command),
  drawnMenuChoose: (token, id) => ipcRenderer.send(Channel.drawnMenuChoose, { token, id }),
  drawnMenuClose: (token) => ipcRenderer.send(Channel.drawnMenuClose, token),
  onDrawnMenu: (listener) => {
    const handler = (_e: Electron.IpcRendererEvent, menu: DrawnMenuMessage | null) => listener(menu)
    ipcRenderer.on(Channel.drawnMenuShow, handler)
    return () => ipcRenderer.removeListener(Channel.drawnMenuShow, handler)
  },
  callWindowAction: (command) => ipcRenderer.send(Channel.callWindowAction, command),
  onCallWindowState: (listener) => {
    const handler = (_e: Electron.IpcRendererEvent, state: CallWindowState) => listener(state)
    ipcRenderer.on(Channel.callWindowState, handler)
    return () => ipcRenderer.removeListener(Channel.callWindowState, handler)
  },
  stopTabCapture: (tabId) => ipcRenderer.send(Channel.stopTabCapture, tabId),
  sleepTab: (tabId) => ipcRenderer.invoke(Channel.sleepTab, tabId),
  thawTab: (tabId) => ipcRenderer.send(Channel.thawTab, tabId),
  blockedCount: (tabId) => ipcRenderer.invoke(Channel.blockedCount, tabId),
  blockedHosts: (tabId) => ipcRenderer.invoke(Channel.blockedHosts, tabId),
  showCookieBanner: (tabId) => ipcRenderer.send(Channel.showCookieBanner, tabId),
  sessionBlockedCount: () => ipcRenderer.invoke(Channel.sessionBlockedCount),
  ollamaTest: (url) => ipcRenderer.invoke(Channel.ollamaTest, url),
  ollamaModels: (url) => ipcRenderer.invoke(Channel.ollamaModels, url),
  liveToken: (request) => ipcRenderer.invoke(Channel.liveToken, request),
  sessionBlockedByKind: () => ipcRenderer.invoke(Channel.sessionBlockedByKind),
  resetSessionBlockedCount: () => ipcRenderer.invoke(Channel.resetSessionBlockedCount),
  updateFilterLists: () => ipcRenderer.invoke(Channel.updateFilterLists),
  addFilterListFile: () => ipcRenderer.invoke(Channel.addFilterListFile),
  addFilterListText: (title, text) => ipcRenderer.invoke(Channel.addFilterListText, title, text),
  removeFilterList: (id) => ipcRenderer.invoke(Channel.removeFilterList, id),
  tooltip: (request) => ipcRenderer.send(Channel.tooltip, request),
  copyUrl: () => ipcRenderer.send(Channel.copyUrl),
  copyCalcResult: (text) => ipcRenderer.send(Channel.copyCalcResult, text),
  readClipboardText: () => ipcRenderer.invoke(Channel.clipboardRead),
  writeClipboardText: (text) => ipcRenderer.invoke(Channel.clipboardWrite, text),
  markdownExport: (mode) => ipcRenderer.send(Channel.markdownExport, mode),
  themeCode: (request) => ipcRenderer.invoke(Channel.themeCode, request),
  boostShare: (request) => ipcRenderer.invoke(Channel.boostShare, request),
  boostPreview: (boostId) => ipcRenderer.invoke(Channel.boostPreview, boostId),
  peekAction: (action) => ipcRenderer.send(Channel.peekAction, action),
  setScrollSynced: (splitId, on) => ipcRenderer.send(Channel.setScrollSynced, splitId, on),
  importSources: () => ipcRenderer.invoke(Channel.importSources),
  importRun: (request) => ipcRenderer.invoke(Channel.importRun, request),
  importPreview: (request) => ipcRenderer.invoke(Channel.importPreview, request),
  importCommit: (token) => ipcRenderer.invoke(Channel.importCommit, token),
  importUndo: (token) => ipcRenderer.invoke(Channel.importUndo, token),
  openDiskAccessSettings: () => ipcRenderer.send(Channel.openDiskAccessSettings),
  firstLaunchPreview: (request) => ipcRenderer.invoke(Channel.firstLaunchPreview, request),
  firstLaunchConfirm: (token) => ipcRenderer.invoke(Channel.firstLaunchConfirm, token),
  findReplace: (request) => ipcRenderer.invoke(Channel.findReplace, request),
  findEditable: () => ipcRenderer.invoke(Channel.findEditable),
  translate: (request) => ipcRenderer.invoke(Channel.translate, request),
  translateText: (request) => ipcRenderer.invoke(Channel.translateText, request),
  aboutVersion: () => ipcRenderer.invoke(Channel.aboutVersion),
  openAbout: (target) => ipcRenderer.send(Channel.openAbout, target),
  aboutEngine: () => ipcRenderer.invoke(Channel.aboutEngine),
  aboutCheckUpdates: () => ipcRenderer.invoke(Channel.aboutCheckUpdates),
  aboutUpdateState: () => ipcRenderer.invoke(Channel.aboutUpdateState),
  aboutRestartUpdate: () => ipcRenderer.send(Channel.aboutRestartUpdate),
  engineStatus: () => ipcRenderer.invoke(Channel.engineStatus),
  panelScreens: () => ipcRenderer.invoke(Channel.panelScreens),
  clearErrorLog: () => ipcRenderer.invoke(Channel.clearErrorLog),
  problemReport: () => ipcRenderer.invoke(Channel.problemReport),
  saveProblemReport: (words) => ipcRenderer.invoke(Channel.saveProblemReport, words),
  openProblemSite: () => ipcRenderer.send(Channel.openProblemSite),
  sessionBackups: () => ipcRenderer.invoke(Channel.sessionBackups),
  restoreBackup: (id) => ipcRenderer.invoke(Channel.restoreBackup, id),
  backUpNow: () => ipcRenderer.invoke(Channel.backUpNow),
  asideSpace: () => ipcRenderer.send(Channel.asideSpace),
  pageCertificate: () => ipcRenderer.invoke(Channel.pageCertificate),
  cookieSites: () => ipcRenderer.invoke(Channel.cookieSites),
  cookieNames: (host) => ipcRenderer.invoke(Channel.cookieNames, host),
  removeCookieSite: (host) => ipcRenderer.invoke(Channel.cookieRemoveSite, host),
  cleanCookies: () => ipcRenderer.invoke(Channel.cookieClean),
  testProxy: (address) => ipcRenderer.invoke(Channel.testProxy, address),
  webHardware: (request) => ipcRenderer.invoke(Channel.webHardware, request),
  newPrivateTab: () => ipcRenderer.send(Channel.newPrivateTab),
  newPrivateWindow: (url) => ipcRenderer.send(Channel.newPrivateWindow, url),
  userScripts: (request) => ipcRenderer.invoke(Channel.userScripts, request),
  extensionsPage: (request) => ipcRenderer.invoke(Channel.extensionsPage, request),
  spaceImage: (request) => ipcRenderer.invoke(Channel.spaceImage, request),
  spaceBackgroundMedia: (request) => ipcRenderer.invoke(Channel.spaceBackgroundMedia, request),
  webPanel: (request) => ipcRenderer.send(Channel.webPanel, request),
  offlineCopy: (request) => ipcRenderer.invoke(Channel.offlineCopy, request),
  notes: (request) => ipcRenderer.invoke(Channel.notes, request),
  noteFiles: (request) => ipcRenderer.invoke(Channel.noteFiles, request),
  onSnapshot: (listener) => {
    const handler = (_e: Electron.IpcRendererEvent, snapshot: UiSnapshot) => listener(snapshot)
    ipcRenderer.on(Channel.snapshot, handler)
    return () => ipcRenderer.removeListener(Channel.snapshot, handler)
  },
  onShowOverlay: (listener) => {
    const handler = (_e: Electron.IpcRendererEvent, request: OverlayRequest | null) => listener(request)
    ipcRenderer.on(Channel.showOverlay, handler)
    return () => ipcRenderer.removeListener(Channel.showOverlay, handler)
  }
}

contextBridge.exposeInMainWorld('lucium', api)

// Defines the <browser-action-list> element (extension icons, badges and popups) in the sidebar.
// Not in a private window: extensions do not run there, and the element would open a disk-backed session for its profile.
if (!isPrivateSurface(location.search)) injectBrowserAction()
