// `window.lucium`: everything the interface can ask of the main process, as the preload exposes it. Moved out of ipc.ts as it was;
// ipc.ts still exports it.

import type { HelpDocument } from './help-document'
import type { PrintAction, PrintPreviewReply, PrintRect, PrintSettings } from './print-preview'
import type { ClearChoice } from './clear-all'
import type { TextTranslateReply, TextTranslateRequest } from './translate-text'
import type { StoreViewRect } from './store-view'
import type { FileOfferAnswer, FileOfferReply } from './file-offer'
import type { TabCardAnchor, TabCardCommand, TabCardRequest, TabCardSize } from './tab-card'
import type { AboutUpdateState } from './about'
import type { LibraryReply, LibraryRequest } from './file-library'
import type { LocalSiteAction } from './local-site'
import type { PdfOcrAction, PdfOcrText } from './pdf-ocr'
import type { BlockedReport } from './blocked-hosts'
import type { OllamaModelList } from './ollama'
import type { LiveTokenReply, LiveTokenRequest } from './live-token'
import type { TranslateRequest, TranslateView } from './translate-local'
import type { HistoryEntry } from './model'
import type { DISCOVER_BACK } from './discover'
import type { PageMatch, PageSearchFilters } from './page-index'
import type { HistoryRange } from './history-range'
import type { Action } from './sidebar'
import type { AddFilterListResult } from './custom-filter-lists'
import type { SiteDataBatchRequest, SiteDataSiteResult } from './site-data'
import type { ReplaceRequest } from './find-replace'
import type { BookmarksExportOptions, BookmarksExportOutcome } from './bookmarks-html'
import type { BookmarksTransferReply, BookmarksTransferRequest } from './bookmarks'
import type { ImportReport, ImportRequest, ImportSourceInfo } from './import-sources'
import type { PromptAnswer } from './page-dialog'
import type { ProblemReportSave } from './problem-report'
import type { MediaRequest } from './media-player'
import type { FloatingVideoCommand, FloatingVideoState } from './floating-video'
import type { DrawnMenuMessage } from './page-menu'
import type { CallWindowCommand, CallWindowState } from './call-window'
import type { AboutEngine, AboutTarget } from './about'
import type { EngineHost } from './engine-status'
import type { ThemeReply, ThemeRequest } from './theme-code'
import type { BoostShareRequest, ShareReply } from './boost-share'
import type { ScriptPreviewReply } from './boost'
import type { WindowSidebarChange } from './window-sidebar'
import type { AppIconIssue } from './icons'
import type { DefaultBrowserOutcome } from './default-browser'
import type { OmniboxAnswer, OmniboxInputRequest, OmniboxRequest } from './omnibox'
import type { BackupListing, BackupRestoreResult } from './session-backups'
import type { LockConfig, LockReply, UnlockRequest } from './lock'
import type { CookieName, CookieRemoval, CookieSite } from './cookies'
import type { CertificateReport } from './certificate-info'
import type { ProxyTestResult } from './proxy'
import type { UserScriptReply, UserScriptRequest } from './userscript'
import type { HardwareReply, HardwareRequest } from './web-hardware'
import type { SpaceImageReply, SpaceImageRequest } from './space-image'
import type { SpaceBackgroundMediaReply, SpaceBackgroundMediaRequest } from './space-background-media'
import type { WebPanelRequest } from './web-panels'
import type { SplitDropZone } from './split-drop'
import type { ScreenView } from './panel-scale'
import type { ClipboardTextReply } from './clipboard-text'
import type { DropTarget } from './dnd'
import type { CycleKey } from './tab-cycle'
import type { AnnotateDoneRequest, AnnotateReply, CaptureThen } from './annotate'
import type { PasswordReply, PasswordRequest } from './passwords'
import type { ExtensionsReply, ExtensionsRequest } from './extension-page'
import type { NotesReply, NotesRequest } from './notes'
import type { OfflineCopyReply, OfflineCopyRequest } from './offline-copy-ipc'
import type { SyncReply, SyncRequest } from './sync-ipc'
import type { NoteFileReply, NoteFileRequest } from './note-files'
import type { ResourceAction, ResourceActionReply, ResourceReport } from './resources'
import type { UiSnapshot, NavCommand, OverlayRequest, CommandBarMode, FindOptions, MenuTarget, DownloadCommand, LittleCommand, LittleState, ProcessRow, ExportRequest, ExportReply, TabResources, TooltipRequest, PeekAction, TaskSnapshotResult } from './ipc'

/** Surface exposed to the UI by the preload script as `window.lucium`. */
export interface LuciumApi {
  getSnapshot(): Promise<UiSnapshot>
  dispatch(action: Action): Promise<void>
  nav(command: NavCommand): void
  openOverlay(request: OverlayRequest): void
  /** `comeBack: 'discover'` (« Essayer » of Découvrir Lucium): the panel closes and a message offers the way back to it (main/shell/discover-return.ts). */
  closeOverlay(comeBack?: typeof DISCOVER_BACK): void
  /** `instant` opens the first result of each comma-separated search instead of the results page (⇧↩). `privately`: in a private tab of this window, or not at all. */
  submitUrl(url: string, mode: CommandBarMode, instant?: boolean, privately?: boolean): void
  loadExtension(): Promise<void>
  find(text: string, options?: FindOptions): void
  /** The history of the profile of the space on screen. `profileId` (the history panel): the profile the caller lists; no page when it is no longer the one on screen. */
  searchHistory(query: string, limit?: number, profileId?: string, spaceId?: string): Promise<HistoryEntry[]>
  /**
   * Removes one page from the history: of `profileId` when given (the profile the page was listed from), otherwise of the space on screen.
   * `undoable`: the page is kept aside for a few seconds, the time for `putBackHistory` to put it back.
   */
  forgetHistory(url: string, profileId?: string, undoable?: boolean): Promise<void>
  /**
   * Puts back in the history of `profileId` the page at `url` that `forgetHistory` just removed with `undoable`, as it was. The caller sends an address,
   * never a page: nothing but what was just forgotten there can come back. Answers whether the page is back.
   */
  putBackHistory(url: string, profileId: string): Promise<boolean>
  /** Removes from the history of `profileId` every page last visited from `from` (included) to `to` (excluded), the bounds of one day. Answers how many went. */
  /** « Effacer l'historique » over a span named by a word (the last hour, today, 7 days, 4 weeks, all): the main process works the bounds out. Answers how many pages went. */
  forgetHistoryRange(range: HistoryRange, profileId: string): Promise<number>
  /** The pages whose text holds the words (the full-text index of the profile on screen; nothing while the setting is off or in a private window). */
  searchPageContent(query: string, profileId?: string, filters?: PageSearchFilters): Promise<PageMatch[]>
  /** The pages the full-text index keeps and the room they take, all profiles together. */
  pageIndexStats(): Promise<{ pages: number; bytes: number }>
  /** Erases the full-text index of every profile; answers whether nothing is left. */
  clearPageIndex(): Promise<boolean>
  showMenu(target: MenuTarget): void
  /**
   * The button ☰ of the toolbar (Windows, where the window has no menu bar): opens the menu of the application, at `anchor` (the lower left corner of the button,
   * in CSS pixels of the window). The menu bar drawn in the window (Linux) names the `menu` it asks for, and says with `field` that a text field of the
   * interface has the keyboard. The main process reads it all again and opens nothing for a point outside the window or a menu that is not one.
   * Answers when the menu closes, or at once when none opened.
   */
  showAppMenu(anchor: { x: number; y: number; menu?: number; field?: boolean; title?: boolean; short?: boolean }): Promise<void>
  /** A click on the toolbar's button « Contraste de la page »: the page of tab `id` goes dark or light, or back to Original (the main process looks at the page and decides). */
  /** « Aperçu mobile » of tab `id`, on or off: its page takes the room of a phone (shared/phone-preview.ts). */
  togglePhonePreview(id: string): void
  /** Where the shield of the address is (its middle, CSS pixels of the window), so that a question of the page hangs from it; null: there is none. */
  setShieldAt(x: number | null): void
  /** « Surveiller la page actuelle » (Réglages › Pages surveillées): what Page › Surveiller cette page does, for the tab on screen. */
  watchCurrentPage(): void
  /** « Relancer Lucium » of the Settings: restarts only while a change of the way Lucium draws waits for it. */
  restartForGraphics(): void
  /** The phone of a tab in preview, and whether it is turned (planche A08). */
  setPhonePreview(tabId: string, choice: { device: string; landscape: boolean }): void
  downloadAction(id: string, command: DownloadCommand): void
  /** Starts the system's drag of a finished download (main revalidates the id and the file). */
  dragDownload(id: string): void
  answerPermission(id: string, allow: boolean, remember: boolean): void
  /** The sign-in panel's answer: the credentials, or null to cancel. They go to the engine and nowhere else. */
  answerAuth(id: string, credentials: { username: string; password: string; remember?: boolean } | null): void
  /** The certificate sheet's answer: the fingerprint of the certificate to present, or null to present none. The main process reads both again. */
  answerClientCertificate(id: string, fingerprint: string | null, remember: boolean): void
  /** Opens the certificate manager of the system (macOS and Windows): the interface names no path. */
  openCertificateManager(): void
  /** The extension sheet's answer: install (or update), or refuse. The renderer is not trusted: only the pending request of that id is answered. */
  answerExtensionReview(id: string, allow: boolean, proxy?: boolean): void
  /** « Afficher la copie » of the sheet « Ces données viennent de Lucium {version} »: the main process shows the copy it made, which the window never names (no path crosses this channel). */
  revealNewerDataCopy(): void
  /**
   * The answer of the sheet « Lucium {version} est disponible »: 'install', 'later' or 'notes' (shared/update-sheet.ts). The main process reads the word again and acts only on the
   * offer it made itself, while that sheet is on screen: the window names no version, no address and no file.
   */
  answerUpdateOffer(choice: 'install' | 'later' | 'notes'): void
  /** Opens the Chrome Web Store in a tab of the main window (when installing from it is allowed). */
  openWebStore(): void
  /** The path on disk of a file dropped on the window: the page is no longer given it by Electron. An empty text when there is none. */
  pathOfDroppedFile(file: File): string
  /** Opens files of the disk (the paths of a drop) in tabs of the main window. The main process checks every path again, and tells what it left out. */
  openLocalFiles(paths: string[]): void
  /** The text of a link another application dropped on the window (`text/uri-list` or `text/plain`), sent as it came. The main process reads it again and opens the web addresses in it in new tabs, whatever the window sent. */
  openDroppedLinks(text: string): void
  /** Uninstalls an extension of the Web Store from one profile, after the main process has asked the user to confirm. */
  extensionUninstall(profileId: string, extensionId: string): void
  /**
   * Looks for newer versions of the Web Store extensions now (Settings › Extensions), or, with a profile and an extension id, opens the
   * sheet of the update that waits for the user's agreement. The notice at the foot of the sidebar tells how it went.
   */
  extensionUpdates(target?: { profileId: string; extensionId: string }): void
  /** The box of a page's `prompt()`: the value typed (null for Cancel) and the state of the box that stops the page. They go to the page and nowhere else. */
  answerDialog(id: string, answer: PromptAnswer): void
  /** The answer of "Quitter ce site ?": true leaves the page, false stays. Only the question of the window is answered, once. */
  answerLeave(id: string, leave: boolean): void
  /** The answer to a question of Lucium (⌘Q, « Tout effacer »): the index of the button and the box ticked. Only the question of the window is answered, once. */
  answerAsk(id: string, response: number, checked: boolean, choice?: ClearChoice): void
  /** Makes the preview of the print sheet with these settings; the number of pages of the PDF, or a failure. */
  printPreview(id: string, settings: PrintSettings): Promise<PrintPreviewReply>
  /** Where the print sheet draws its preview, in its own CSS pixels; null while it shows a message there. */
  printPlace(id: string, rect: PrintRect | null): void
  /** The answer of the print sheet: print (or save a PDF), the box of the system, or cancel. */
  printAct(id: string, action: PrintAction, settings: PrintSettings): void
  /** The answer of the picker of what to share: the source picked and whether the box for the sound was ticked. Only the question of the window is answered, once, for a source that was offered. Closing the sheet without answering refuses the share. */
  answerShare(id: string, picked: string, audio: boolean): void
  /** The pictures (small `data:` JPEGs, by source id) of the sources the picker asked for, drawn once after its list is shown; `{}` when the system cannot draw them. */
  shareThumbnails(id: string, ids: string[]): Promise<Record<string, string>>
  /** The pointer entered (true) or left (false) the floating sidebar zone. */
  hotEdge(inside: boolean): void
  /** Mini window controls (the header is its own UI surface). */
  littleAction(id: string, command: LittleCommand): void
  onLittleState(listener: (state: LittleState) => void): () => void
  /** The colour the current page declares (its theme-color), as hex, or null when it has none. */
  siteColor(): Promise<string | null>
  /** Captures the part of the page under a rectangle drawn by the user (window coordinates). */
  captureRegion(rect: { x: number; y: number; width: number; height: number }, then?: CaptureThen): void
  /** The whole page from top to bottom (the button of the selection layer), as the menu's "Capturer la page entière" does. */
  captureFullPage(): void
  /** The tile « Annoter la page » of the site panel (and the « Plus d'actions » entry in the main process): starts or ends the annotation of the page, in this window (on by default; LUCIUM_ANNOTATE=0 turns it off). */
  annotatePage(): void
  /** The part of the page that is on screen now (the picture of the capture bar's « Fenêtre visible »). */
  captureVisible(): void
  /** The picture the annotation sheet is for (a `data:` URL of the capture), or null when that sheet is not the one open or the id is not its. */
  annotateImage(id: string): Promise<string | null>
  /** What the person did in the sheet of recent files (main/shell/file-offer.ts). */
  fileOfferAnswer(answer: FileOfferAnswer): Promise<FileOfferReply>
  /** The thumbnail of a picture row of that sheet; null when there is none. */
  fileOfferThumbnail(id: string, key: number): Promise<string | null>
  /** The sheet's choice: copy, save or share the picture drawn on. The reply says how it went; the sheet closes itself on success. */
  annotateDone(request: AnnotateDoneRequest): Promise<AnnotateReply>
  /** Closes the extension side panel. */
  closeSidePanel(): void
  /** An extension icon of the toolbar was clicked: open its side panel when it asked for that (`openPanelOnActionClick`). */
  openSidePanel(extensionId: string): void
  /** Clicks the toolbar icon of a loaded extension for the user (command bar: "use an extension's action"); closes the overlay first. */
  activateExtension(extensionId: string): void
  /** Lets the user click an element of the current page to hide it for the host's Tweak. */
  zapStart(host: string, id: string): void
  /** How many cookies a site has in the profile of the window (the panel "Effacer les données du site" shows it). */
  siteCookieCount(host: string, subdomains: boolean): Promise<number>
  /**
   * The same for several sites at once (the panel's tags); one entry per site, one result per type. Rejects when a site or the types
   * are not valid (nothing is erased then). With `detached` the answer is empty at once: the run ends in the background.
   */
  clearSites(request: SiteDataBatchRequest): Promise<SiteDataSiteResult[]>
  /** Clears the site of the current page with the choices the panel remembers, and tells how it went (the shortcut without the panel). */
  clearSiteNow(): void
  /** « Tout effacer » (`everything`) or « Nouvelle identité » (`identity`) from the command bar: the main process asks for confirmation, then erases. */
  clearEverything(kind: 'everything' | 'identity'): void
  /**
   * Reloads the tabs of every space ("Actualiser tous les onglets"); the toast tells how many. `everything`: the button of the sidebar, which wakes
   * the sleeping tabs too whatever the setting `reloadAllWakes` says; without it (the command bar), the setting decides.
   */
  reloadAllTabs(everything?: boolean): void
  /** Reloads the tabs of the space on screen only (the button next to the one that reloads the tabs of every space). */
  reloadSpaceTabs(): void
  /** Whether Lucium is the default browser; `null` when the system gave no answer to trust. */
  defaultBrowser(): Promise<boolean | null>
  /** Asks the system to make Lucium the default web browser: `done`, `system-settings` (Windows: Settings was opened, the choice is the user's) or `failed`. */
  setDefaultBrowser(): Promise<DefaultBrowserOutcome>
  /** Why the Dock does not show the icon chosen in Settings › Icône (its picture is missing from the application); null when it does. */
  appIconIssue(): Promise<AppIconIssue | null>
  /** Erases cookies, storage and cache of a profile and reloads its open tabs. */
  clearProfile(profileId: string): Promise<void>
  /** Deletes a profile no space uses: erases all it holds (its Chrome Web Store extensions included), then forgets its name and retires its id. */
  deleteProfile(profileId: string): Promise<void>
  /** The profiles that still hold data and that no space uses: what "Nettoyer" would erase. Erases nothing. */
  unusedProfiles(): Promise<string[]>
  /** Erases the data of these profiles, those of the list `unusedProfiles` gave that no space uses still; resolves to how many were cleaned. */
  purgeProfiles(profileIds: string[]): Promise<number>
  /** Runs the action of the toast that is showing (the id guards against a toast that has just been replaced). */
  toastAction(id: number, second?: boolean): void
  /** Closes the notice that is showing (its ✕, Escape); a stale id does nothing. */
  toastDismiss(id: number): void
  /** A card notice makes way: for the one that waits behind it (`next`), or until the next one comes (`later`). */
  toastTurn(id: number, turn: 'next' | 'later'): void
  /** The pointer or the focus entered (true) or left (false) the notice: its time stops and goes on. */
  toastHold(id: number, held: boolean): void
  /** The view of the messages: how big its stack is in CSS pixels, its band of shadow included (the main process checks it, shared/message-view.ts). */
  messagesSize(size: { width: number; height: number }): void
  /** The sidebar: the card of the tab the pointer rests on, or null when there is none any more (shared/tab-card.ts). */
  tabCard(request: TabCardRequest | null): void
  /** The sidebar: the keyboard goes into the card (Tab on its row). */
  tabCardFocus(): void
  /** The view of the card: its size, the pointer on it or off it, a click on a button (the main process checks each), Escape. */
  tabCardSize(size: TabCardSize): void
  tabCardPointer(inside: boolean): void
  tabCardRun(tabId: string, command: TabCardCommand | 'more' | 'open', anchor?: TabCardAnchor, target?: string): void
  /** The view of the card has lost the focus. */
  tabCardBlur(): void
  tabCardEscape(): void
  /** "Ne plus montrer" of the sheet of the news: the setting `whatsNewSheet` goes off, and a notice offers to undo it. */
  whatsNewDismiss(): void
  /** The processes of the application, for the task manager. */
  listProcesses(): Promise<ProcessRow[]>
  /** Ends the process of a tab (it reloads when selected again). */
  /** Ends the process of a tab's page. `'unsaved'`: nothing was done, a tab of it holds input not sent; asked again with `confirmed`. */
  killProcess(pid: number, confirmed?: boolean): Promise<'unsaved' | void>
  /** « Enregistrer un relevé » of the task manager: writes in Downloads, or in the folder the person picks (`choose`); null when refused. */
  saveTaskSnapshot(choose: boolean): Promise<TaskSnapshotResult | null>
  /** Shows the last statement written in the file manager of the system. */
  revealTaskSnapshot(): void
  /** The tile « Partager » of the site panel: opens the system share menu for the current page (what Page › Share… does). */
  shareSite(): void
  /** « Copier l’image » and « Enregistrer… » of the QR sheet: the main process draws the code of the address its open sheet holds. */
  qrImage(action: 'copy' | 'save'): void
  /** Opens the developer tools of the current page. */
  openDevTools(): void
  /** A button of the strip of a local site, for the tab the strip is under (shared/local-site.ts). */
  localSiteAction(tabId: string, action: LocalSiteAction): void
  /** A button of the banner or of the panel of a scanned PDF (shared/pdf-ocr.ts); `argument` is a page number or a language. */
  pdfOcrAction(tabId: string, action: PdfOcrAction, argument?: number | string): void
  /** The text recognized in the PDF of the tab on screen; null when there is none. */
  pdfOcrText(tabId: string): Promise<PdfOcrText | null>
  /** Asks the user for a folder; resolves to its path, or null when they cancel. */
  chooseFolder(): Promise<string | null>
  /** Settings › Téléchargements et fichiers › Plus de réglages › Changer… : opens the box that chooses the application remembered for a type of file (an extension without its dot). */
  chooseOpenWith(type: string): void
  /**
   * Saves a copy of the sidebar data (spaces, tabs, folders, favourites, archive, settings) as a file the user names: plain JSON, or sealed
   * with the passphrase of the request (AES-256-GCM, see main/export-crypto.ts). The passphrase goes to the file's encryption and nowhere else.
   */
  exportData(request?: ExportRequest): Promise<ExportReply>
  /**
   * Writes the favourites, pinned tabs and folders of every space as a bookmarks file (HTML, the format every browser imports) at the path the user
   * picks in a save dialog; the Today tabs only when asked. Refused in a private window. Resolves to the path (null when nothing was written) and a sentence.
   */
  exportBookmarks(options: BookmarksExportOptions): Promise<BookmarksExportOutcome>
  /** The passphrase panel's answer (the encrypted export being restored): the passphrase, or null to give up. It is not kept or logged. */
  answerPassphrase(id: string, passphrase: string | null): void
  /** Unlocks the application or a space, with the phrase or (without one) Touch ID. */
  lockUnlock(request: UnlockRequest): Promise<LockReply>
  /** Changes the lock: its phrase, switching it off, the application lock, Touch ID, the locked spaces, locking now. */
  lockConfigure(request: LockConfig): Promise<LockReply>
  /** The page « Synchronisation » of the Settings: the switch, the window, the pairing sheet, the devices (see sync-ipc.ts). The reply is the state to draw; it holds no key. */
  sync(request: SyncRequest): Promise<SyncReply>
  /** The password manager: every request of its panel and of the command bar (see passwords.ts). The reply holds rows and counts, never a password (the generator's text aside). */
  passwords(request: PasswordRequest): Promise<PasswordReply>
  /** The file library: the rows, and opening or showing one by its id. */
  fileLibrary(request: LibraryRequest): Promise<LibraryReply>
  /** Moves tabs to another space (a tab dropped on a space of the footer). Crossing profiles asks the user first. */
  moveTabsToSpace(ids: string[], spaceId: string): void
  /** Tab rows of this sidebar start (`start`, with the dragged tabs) or end (`end`) a drag: the other windows are told, to take a drop of them. */
  tabDrag(phase: 'start' | 'end', ids?: string[]): void
  /** Tabs another window is dragging were dropped here, at this place of the list: the main process moves them (and their pages) to the space this window shows. */
  dropWindowTabs(target: DropTarget): void
  /** A small picture (a `data:` URL) of the last time a tab was on screen, for its hover card; null when there is none. */
  tabThumbnail(tabId: string): Promise<string | null>
  /** The memory and processor the page of a tab uses now; null for a tab with no process (asleep, frozen) or that is not one of the window's. */
  tabResources(tabId: string): Promise<TabResources | null>
  /** The resource panel of the sidebar opens (true) or closes (false): while one is open in any window, its figures come every 2 s (`onResources`). Opening is refused while the function is off. */
  resourcePanel(open: boolean): void
  /** The figures of the resource panel, while it is open. */
  onResources(listener: (report: ResourceReport) => void): () => void
  /** A button of the resource panel: put a tab to sleep, close it, show it (its window and its space), put every hidden tab to sleep, or open the task manager. */
  resourceAction(action: ResourceAction): Promise<ResourceActionReply>
  /** Completions from the search engine for what is typed in the command bar. */
  suggest(query: string): Promise<string[]>
  /** A button of a media player: play or pause, previous or next track, picture in picture, close, back to the tab, or the volume. */
  media(request: MediaRequest): void
  /** Mutes a tab, or gives its sound back (the speaker on its row). */
  toggleMute(tabId: string): void
  /** The bar of the floating video window: a button or a key (shared/floating-video.ts). Only that window's own surface is listened to. */
  floatingVideoAction(command: FloatingVideoCommand): void
  /** What the bar of the floating video window shows, as the main process sends it. */
  onFloatingVideoState(listener: (state: FloatingVideoState) => void): () => void
  /** The mark of a floating tab in the sidebar (`show`: its window comes to the front) or the place of its page (`back`: the video comes back to the tab). */
  floatingVideoTab(tabId: string, command: 'show' | 'back'): void
  /** The view of a menu drawn by Lucium: the entry chosen in the menu `token` (shell/drawn-menu.ts checks both against the menu on screen). */
  drawnMenuChoose(token: number, id: string): void
  /** The view of a menu drawn by Lucium: the menu `token` goes without a choice (Escape, a click beside it). */
  drawnMenuClose(token: number): void
  /** What the view of a menu drawn by Lucium shows, or null once the menu went. */
  onDrawnMenu(listener: (menu: DrawnMenuMessage | null) => void): () => void
  /** The band of the call mini window: one of its buttons (shared/call-window.ts). Only that window's own surface is listened to. */
  callWindowAction(command: CallWindowCommand): void
  /** What the band of the call mini window shows, as the main process sends it. */
  onCallWindowState(listener: (state: CallWindowState) => void): () => void
  /** The mark of a tab an extension captures the sound of (the row, the bar): stops the capture. The main process checks the tab and what runs. */
  stopTabCapture(tabId: string): void
  /** Puts a tab to sleep now (the hover card's « Mettre en veille »): its page is dropped, as the delay of the settings would do. */
  sleepTab(tabId: string): Promise<boolean>
  /** « Dégeler l'onglet » (the button on the row of a frozen tab): its page runs again where it was, without being shown or reloaded. */
  thawTab(tabId: string): void
  /** How many requests the blocker cancelled on a tab since it last navigated. */
  blockedCount(tabId: string): Promise<number>
  /** The hosts the blocker cancelled requests for on a tab since it last navigated, the most blocked first; none for a private tab (the detail of the site panel). */
  blockedHosts(tabId: string): Promise<BlockedReport>
  /** « Afficher le bandeau »: reloads the tab with its cookie banner left alone and the site's recorded answer forgotten, so that the user answers. */
  showCookieBanner(tabId: string): void
  /** How many requests the blocker cancelled on every page since the application started (or since the last reset). */
  sessionBlockedCount(): Promise<number>
  /** Tests the connection to Ollama at `url`, an address of this Mac (any other is refused); the request is made by the main process. */
  ollamaTest(url: string): Promise<{ ok: true; models: string[] } | { ok: false; error: string }>
  /** The models installed on the Ollama server at `url`, full names (tag included); the request is made by the main process. */
  ollamaModels(url: string): Promise<OllamaModelList>
  /** The token of a GitLab live folder, per host: `set` hands it over once (sealed by the keychain of this Mac), `has` says whether one is kept, `clear` forgets it. Never read back. */
  liveToken(request: LiveTokenRequest): Promise<LiveTokenReply>
  /** The session's blocks split by what stopped them: ad lists, cookie-banner lists. */
  sessionBlockedByKind(): Promise<{ ads: number; banners: number }>
  /** Puts the session total of the privacy dashboard back to zero. */
  resetSessionBlockedCount(): Promise<void>
  /** Fetches the active filter lists again now; resolves when done (the outcome of each list is in the snapshot). */
  updateFilterLists(): Promise<void>
  /** Settings › Listes de filtres › "Ajouter un fichier…": the main process shows the file dialog, reads the file and keeps its safe rules. Nothing is downloaded. */
  addFilterListFile(): Promise<AddFilterListResult>
  /** Adds rules pasted into the settings (at most 1,000,000 characters); `title` may be empty. */
  addFilterListText(title: string, text: string): Promise<AddFilterListResult>
  /** Takes a custom list out and deletes its rules. */
  removeFilterList(id: string): Promise<void>
  /** The browsers whose data can be imported, with the profiles found on this Mac. */
  importSources(): Promise<ImportSourceInfo[]>
  /** Imports what the user ticked from one browser at once; the report says what came in, or why nothing did. */
  importRun(request: ImportRequest): Promise<ImportReport>
  /** Reads what the import would bring and writes nothing: the report is the preview, with a `token` when there is something to confirm. */
  importPreview(request: ImportRequest): Promise<ImportReport>
  /** Carries out the preview that has this token; the report says what came in, and gives an `undoToken`. */
  importCommit(token: string): Promise<ImportReport>
  /** Takes back the latest import, the one that has this token. */
  importUndo(token: string): Promise<ImportReport>
  /** Opens the "Full Disk Access" pane of System Settings (Safari's data is protected by macOS). */
  openDiskAccessSettings(): void
  /** First-launch guide: preview what would be imported from selected browser and profile. */
  firstLaunchPreview(request: ImportRequest): Promise<ImportReport>
  /** First-launch guide: confirm and complete the import from the preview token. */
  firstLaunchConfirm(token: string): Promise<ImportReport>
  /** Replaces text in the editable parts of the current page; resolves to the sentence that says how many were replaced. */
  findReplace(request: ReplaceRequest): Promise<string>
  /** Whether the page on screen has a field a replacement could write in. */
  findEditable(): Promise<boolean>
  /** « Traduire du texte… » and the panel of an image or a zone (shared/translate-text.ts). */
  translateText(request: TextTranslateRequest): Promise<TextTranslateReply>
  /** The panel "Traduire cette page": asks the main process for a view of it, or to do one thing (translate, restore, look up or download a model). Null when refused. */
  translate(request: TranslateRequest): Promise<TranslateView | null>
  /** The application's version for Settings › À propos et mises à jour › À propos, read by the main process; '' when it is not one. */
  aboutVersion(): Promise<string>
  /** A link of the About group: one of four words, resolved by the main process into a tab of the browser (or the folder of the licences). */
  openAbout(target: AboutTarget): void
  /** The engine under the browser for the About window (major versions of Chromium and Electron, the system), read by the main process. */
  aboutEngine(): Promise<AboutEngine>
  /** "Rechercher les mises à jour" of the About window: the same look as the menu's, its answer a box of the system on that window; resolves when the box is closed. */
  aboutCheckUpdates(): Promise<void>
  /** What this run already knows of the updates, for the pill of the About window: asks nothing of the network. */
  aboutUpdateState(): Promise<AboutUpdateState>
  /** « Redémarrer »: installs the update that waits and starts again; nothing without one. */
  aboutRestartUpdate(): void
  /**
   * The screens that are connected, for the size of the windows and panels (Settings › Apparence): each with its size, its density and its name, whether it is the
   * one the asking window is on, and where the main window of the application stands on it. Read-only; an empty list when refused.
   */
  panelScreens(): Promise<ScreenView[]>
  /** What only the main process knows of the engine, for Settings › Général › État de Lucium (versions, platform, memory, the error log); null when refused. Read-only. */
  engineStatus(): Promise<EngineHost | null>
  /** Empties the error log of the main process (the pane shows it again after). */
  clearErrorLog(): Promise<void>
  /** Aide › Signaler un problème…: the report the main process builds (shell/problem-report.ts), kept for `saveProblemReport`; null when refused. Nothing is sent. */
  problemReport(): Promise<string | null>
  /** « Enregistrer… » of that sheet: the save dialog of the main process, then the report last given by `problemReport`, with the person's own `words`, written where the user chose. */
  saveProblemReport(words: string): Promise<ProblemReportSave>
  /** The link of that sheet: the community page of the site in a tab of the window. The interface never sends an address. */
  openProblemSite(): void
  /** Shows (or, with null, hides) the tooltip capsule at the pointer. */
  tooltip(request: TooltipRequest | null): void
  /** Puts the address of the selected tab on the clipboard (toolbar's link glyph; ⇧⌘C) and says so in a toast. */
  copyUrl(): void
  /** The command bar's calculator: puts the answer (a number as shared/calc.ts writes it) on the clipboard and says so in a toast. */
  copyCalcResult(text: string): void
  /** The command bar's "Coller": the text on the clipboard, read by the main process (plain text only, never HTML). The reply says when it could not be given (`unreadable`, `too-long`). */
  readClipboardText(): Promise<ClipboardTextReply>
  /** The command bar's "Copier": puts a text of 1 to 65,536 characters on the clipboard, without a notice (the button says it). False when the text was refused or could not be written. */
  writeClipboardText(text: string): Promise<boolean>
  /** The command bar's "Exporter la page en Markdown" (`'pick'`: the picker) or "Enregistrer la page en Markdown" (`'save'`: the whole page, saved): the bar closes first (see shell/markdown-export.ts). */
  markdownExport(mode: 'pick' | 'save'): void
  /** The theme editor's code fields and the theme files: copy a code or a colour, paste one into the space, apply a theme to every space, save the theme as a file or take one from a file. */
  themeCode(request: ThemeRequest): Promise<ThemeReply>
  /** Sharing a Tweak: bring one in from a file or the clipboard, send one out as a file or a link. The shell shows the dialogs and says how it went. */
  boostShare(request: BoostShareRequest): Promise<ShareReply>
  /** The preview of the Tweak editor: runs once, in the page shown, the script as the editor stored it (typed or saved). The answer is the sentence to show. */
  boostPreview(boostId: string): Promise<ScriptPreviewReply>
  /** The automatic copies of the session, newest first. Empty in a private window, which keeps none. */
  sessionBackups(): Promise<BackupListing>
  /** Puts a copy back (after a copy of the session it replaces); the answer says what came of it. */
  restoreBackup(id: string): Promise<BackupRestoreResult>
  /** Makes a copy of the session now; resolves to the sentence that says how it went. */
  backUpNow(): Promise<{ ok: boolean; message: string }>
  /** Onglets › Espaces › Mettre l’espace de côté… for the space on screen (the command bar's route): the shell asks before it closes the pages. */
  asideSpace(): void
  /** What the page on screen came over (« Certificat » of the site panel): the main process reads it from the active page, this names no address. */
  pageCertificate(): Promise<CertificateReport>
  /** The cookies of the profile of the space on screen grouped by site (no value). Rejects in a private window, and while the view is off. */
  cookieSites(): Promise<CookieSite[]>
  /** The cookies one site set, by name, with their sizes. */
  cookieNames(host: string): Promise<CookieName[]>
  /** Removes the cookies of one site (the exact domain of the list). */
  removeCookieSite(host: string): Promise<CookieRemoval>
  /** Removes every cookie but those of the sites the list keeps (read from the settings by the main process). */
  cleanCookies(): Promise<CookieRemoval>
  /** The facultative test of a proxy: does its server accept a connection? Reaches the proxy only. */
  testProxy(address: string): Promise<ProxyTestResult>
  /** The devices pages were let use (WebHID, WebUSB, Web Serial), and taking one or all back. Empty and refused in a private window. */
  webHardware(request: HardwareRequest): Promise<HardwareReply>
  /** File › Nouvel onglet privé: a blank private tab with the command bar over it. */
  newPrivateTab(): void
  /** The sidebar's « Nouvelle fenêtre privée » button: the same window as File › Nouvelle fenêtre privée. Refused from a private window. */
  newPrivateWindow(url?: string): void
  /** The user-script manager of Settings › Fonctions en option: the list, a script's code, a file to pick, adding, switching on, removing. The answer carries the list as it is now. */
  userScripts(request: UserScriptRequest): Promise<UserScriptReply>
  /** The Extensions page's one request (extension-page.ts); the answer says what was done, or why not. */
  extensionsPage(request: ExtensionsRequest): Promise<ExtensionsReply>
  /**
   * The picture of a space: the user picks a file in a dialog of the main process (`pick`), takes the picture away (`clear`) or the interface
   * asks for a stored one by its name (`read`, the answer is a `data:` URL). No request carries a path.
   */
  spaceImage(request: SpaceImageRequest): Promise<SpaceImageReply>
  /** Background media for spaces: upload, delete, or read image/GIF/video backgrounds for space sidebar pill backgrounds. */
  spaceBackgroundMedia(request: SpaceBackgroundMediaRequest): Promise<SpaceBackgroundMediaReply>
  /** Web panels: opens (or closes, if it is the open one) a site of the space on screen beside the page, or adds the page on screen to the list. */
  webPanel(request: WebPanelRequest): void
  /** The offline copies of « Lire plus tard » (setting `readLaterOfflineCopy`): which entries have one, and the document that shows one. Empty or refused in a private window. */
  offlineCopy(request: OfflineCopyRequest): Promise<OfflineCopyReply>
  /** A tab row of the sidebar starts (`start`, with the tab) or ends (`end`) a drag: the page shows where a split view would put it. */
  splitDrag(phase: 'start' | 'end', tabId?: string): void
  /** The tab being dragged was dropped on this zone of the page (the veil's answer); the browser makes the split view. */
  splitDrop(zone: SplitDropZone): void
  /** A key press seen by the ⌃Tab panel, which has the keyboard while it is up (the page would not be told when ⌃ goes up). */
  cycleKey(key: CycleKey): void
  /** The keyboard layout the window has read (the character of each key by its `code`): the shell needs it to recognise a shortcut held with Option. */
  keyboardLayout(characters: Record<string, string>): void
  /** The selection of the ⌃Tab panel moved to another entry. */
  onCycleIndex(listener: (index: number) => void): () => void
  /** Windows: Alt was pressed alone, the interface opens the menu of its ☰. */
  onOpenAppMenu(listener: () => void): () => void
  /** Whether the window has the focus (another window or application in front, or not): told at once with the last word of the main process, then at each change.
   *  The focus of the interface's own document says less: a page of the window takes it while the window keeps the focus. */
  onWindowFocus(listener: (focused: boolean) => void): () => void
  /** Gives the window the interface is in a name (empty: takes it away). Refused as a whole when windows cannot be named. */
  setWindowName(name: string): void
  /** The sidebar of the window the interface is in (« Barre de cette fenêtre »): dock it to a column of icons or give the full one back, or choose its side (window-sidebar.ts). */
  windowSidebar(change: WindowSidebarChange): void
  /** Brings a named window to the front (the command bar's "Aller à la fenêtre…"). */
  goToWindow(id: string): void
  /** The command bar hands the text typed after an extension's keyword to that extension (see omnibox.ts). Refused as a whole when the function is off. */
  omniboxEnter(request: OmniboxRequest): void
  /** The suggestions of the extension for the text typed after its keyword (empty from a private window or over a private tab). */
  omniboxInput(request: OmniboxInputRequest): Promise<OmniboxAnswer>
  /** The bar no longer holds a keyword: the extension is told that the typing was left. */
  omniboxCancel(): void
  /** Puts the page on screen back to 100 % (the mark in the toolbar while it is zoomed): the same as ⌘0. */
  resetZoom(): void
  /**
   * The bookmark library's file of bookmarks: `import` shows a file dialog of the main process and adds what the file holds, `export` asks where to
   * save the library. The interface names no path. Refused with the setting off and in a private window; the reply says how it went.
   */
  bookmarksTransfer(request: BookmarksTransferRequest): Promise<BookmarksTransferReply>
  /** "Ouvrir comme application" for the tab on screen (the command bar's route): the site opens in a window of its own. */
  openAsApp(): void
  /** The quick notes (setting `notes`): the list, a new note, a change, a deletion, or opening the panel. Refused as a whole in a private window and while the function is off. */
  notes(request: NotesRequest): Promise<NotesReply>
  /** A note out of the panel and in (setting `notes`, never in a private window): saved as a .md file, copied, shared, a .md file imported as a note, a mail link opened. */
  noteFiles(request: NoteFileRequest): Promise<NoteFileReply>
  /** Glance header actions. `back`, `forward`, `reload` and `stop` drive the previewed page. */
  peekAction(action: PeekAction): void
  /** "Défilement synchronisé" of the bar of a split view: its panes scroll together, or stop doing so (refused while the setting that offers it is off). */
  setScrollSynced(splitId: string, on: boolean): void
  onSnapshot(listener: (snapshot: UiSnapshot) => void): () => void
  /** The panel the layer must draw; `null` when the panel was closed: the layer then draws nothing and lets go of what the panel held. */
  onShowOverlay(listener: (request: OverlayRequest | null) => void): () => void
}

/** The answer to a request for the summary of the page: the text, or why there is none. */
export type PageSummaryReply = { ok: true; summary: string; model: string; duration: number } | { ok: false; error: string }

/**
 * What the Extensions page is given as `window.lucium` when it is a tab (preload/internal-extensions.ts): eight of the calls above and nothing else, so that the
 * page is the same component as before. `openOverlay` opens Settings only, and every call goes over a channel of its own (`InternalChannel`).
 */
export type InternalPageApi = Pick<LuciumApi, 'getSnapshot' | 'onSnapshot' | 'extensionsPage' | 'extensionUpdates' | 'openWebStore' | 'openOverlay' | 'pathOfDroppedFile' | 'openLocalFiles'> & {
  /** Draws the store over this rectangle of the page (CSS pixels), or takes it away (null). Answers whether it is drawn. */
  storeView(rect: StoreViewRect | null): Promise<boolean>
  /** The help page: the README in the language of the interface, or null when it cannot be read. */
  help(): Promise<HelpDocument | null>
  /** Opens a link of the help, as it is written in the README, in a tab. */
  helpLink(href: string): void
  /** Copies the n-th block of code of the help. */
  helpCopy(index: number): Promise<boolean>
}
