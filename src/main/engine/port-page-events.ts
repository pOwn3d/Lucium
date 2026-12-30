// The engine port (types.ts), what a page tells the shell (`PageEvents`, given to `Engine.createPage`) and what it asks of it. Re-exported by
// types.ts, which the rest of Lucium imports.

import type { AutoplayMode } from '@shared/autoplay'
import type { PagePost } from '@shared/popup'
import type { CertificateVerdict, OfferedCertificate } from '@shared/client-certificate'
import type { BannerState } from '@shared/cookie-refusal'
import type { CallSession } from '@shared/call-window'
import type { SummaryLength } from '@shared/summary-prompt'
import type { FindState } from '@shared/model'
import type { AuthChallenge, Credentials } from '@shared/http-auth'
import type { PromptAnswer, PromptRequest } from '@shared/page-dialog'
import type { KeyInput } from '@shared/little-bar'
import type { PageTools, ToolMessage } from '@shared/page-tools'
import type { ReaderThemeChange, ReaderThemeRef } from '@shared/reader-theme'
import type { ReaderThemeState } from '@shared/reader-theme-panel'
import type { Submission } from '@shared/passwords'
import type { ShareChoice, ShareTab } from '@shared/display-media'
import type { DrawnEntry, Box } from '@shared/page-menu'
import type { PictureInPictureOutcome } from './port-media'

/** What the user answered in the picker of what to share: the source picked, and whether the box for the sound of the computer was left ticked. */
export interface ShareAnswer {
  id: string
  audio: boolean
}

/** What the engine hands the shell to ask the user what to share (see `PageEvents.askShare`). `site` is the host of the page; the pictures are drawn on request. */
export interface SharePageAsk {
  site: string
  choices: ShareChoice[]
  lastId: string | null
  audioRequested: boolean
  platform: string
  /** The name of the space of the tabs offered, and whether the screen is closed to us (only the tabs are then offered). */
  space?: string
  screenBlocked?: true
  thumbnails(ids: string[]): Promise<Record<string, string>>
}

export interface PageUpdate {
  url?: string
  title?: string
  /** The icon the page declares, as the interface may load it. '': the page has none it may load (the one it declares is refused), and the one of the page before goes. */
  faviconUrl?: string
  loading?: boolean
  /** With `loading: false`: the load came to a page that was navigated to (not only to a frame that loaded inside the page); the history counts a visit then. Absent is a visit. */
  visit?: boolean
  audible?: boolean
  muted?: boolean
  canGoBack?: boolean
  canGoForward?: boolean
  /** Which track actions the site registered with the MediaSession API (the media player greys out the buttons of the others). */
  trackActions?: { previous: boolean; next: boolean }
  /** The page started, changed or ended a call (shared/call-window.ts); null is no call. */
  callSession?: CallSession | null
  /** The page may have come over a certificate that was not valid (one was let through for its host in this session): « Non sécurisé », never a padlock. */
  untrustedCertificate?: boolean
  /**
   * The language of the document when it is another one than the target of the translation (`translateTarget`): a language code, or '' once it is not (or
   * no longer) one. Sent only when it changes, and only while the language is read ('translate-local' on): a page in the target language sends nothing.
   */
  pageLanguage?: string
  /** What was done with the cookie banner of the document on screen. */
  cookieBanner?: BannerState
  /** Reader mode was laid over the page (true) or taken off it (false). */
  reader?: boolean
  /** Whether the document looks like it has an article; null: not known any more (the address changed within the page). Sent only while `readsArticle` says so. */
  article?: boolean | null
  /** With `url`: a new document of the page (a navigation, not one within the page): what belonged to the document before it (its translation) is over. */
  newDocument?: true
}

/** The entries the page's own menu may add to the usual ones: each is a web tool the settings switched on, asked for every time the menu opens. */
export interface PageMenuOptions {
  /** A private window: no video floats out of it, so its menu offers none. */
  noFloatingVideo?: boolean
  /** "Code QR de ce lien" on a link. */
  qrCode: boolean
  /** "Lire la sélection à voix haute" on selected text. */
  readAloud: boolean
  /** "Résumer la page" on the page itself, when the page summary of Settings › Outils web is on. */
  summary?: boolean
  /** « Traduire en <langue> » on the page itself, for a page in another language, while the translation is on (its language is read only then). */
  translate?: boolean
  /** The language pages are translated into (the settings' choice, else the interface's): the entry names it, and is offered for a page in another one. */
  translateTarget?: string
  /** The page is translated, or being translated: the entry is « Afficher l'original ». */
  translated?: boolean
  /** The mouse gestures are on for this site (the menu offers to leave it out), or left out of it (to bring it back); absent while the gestures are off. */
  gestures?: 'on' | 'off'
}

export const NO_MENU_OPTIONS: Readonly<PageMenuOptions> = Object.freeze({ qrCode: false, readAloud: false })

/** The page's menu as the engine hands it to the shell to draw: entries without actions, and the way back to them. */
export interface DrawnPageMenu {
  entries: DrawnEntry[]
  /** Where the pointer was, or the button the menu hangs from, in the coordinates of the window's content. */
  at: { x: number; y: number; align?: 'end'; above?: true }
  /** The box the menu stays in, in the same coordinates: the page it was opened on. Without it, the whole window. */
  within?: Box
  /** The name of the menu, for screen readers. */
  label: string
  /** The entry `id` was chosen (the shell checked that the menu has it). */
  choose(id: string): void
  /** The menu went without a choice: the page gets the keyboard back. */
  dismissed(): void
  /** The menu went, however it did: chosen, dismissed or taken off the screen. */
  closed?(): void
}

/** A window a page opened that waits for its tab: the engine's own, the shell only hands it back to `Engine.createPage`. */
export interface OpenedWindow {
  /** Whether a page was made of it. */
  readonly taken: boolean
}

/** What the shell answers when it takes the window a page opens: what that window is made with, and what becomes of it. */
export interface WindowTaker {
  /** The autoplay rule of the address the window is going to (it cannot be changed once the window exists). */
  autoplay: AutoplayMode
  /** The window is made to take the full screen of a Space of its own (see `Engine.createPage`, `ownSpace`). */
  ownSpace: boolean
  /** Makes the page of it, `Engine.createPage` taking `window` as `adopt` before this returns, or the engine closes it. */
  take(window: OpenedWindow): void
}

export interface PageEvents {
  update(patch: PageUpdate): void
  /** The page was just given the camera, the microphone or a screen to share (`Page.usesCapture`, `Page.sharesScreen`). */
  captureChanged?(): void
  /** The page asked for the screen and the user chose a window (`picked`, its media source id). The window may be another window of Lucium than the one of the page. Only wired by the page annotation. */
  ownWindowShared?(picked: string): void
  /**
   * The page asked for a new window, or the user chose a link action: `peek` is a Shift+click. `byPage` says the page asked (a click on a
   * link, a script after a click) rather than the user choosing in a menu: only then do the settings of Liens decide front or behind.
   * `chromium` is the disposition Chromium itself gave the window (Electron's `details.disposition`): ⌥⌘-clic is the only keys
   * combination Electron lets the shell tell apart (shared/little-modifier.ts). `features` is the feature list the page gave `window.open`
   * (`details.features`): a sign-in window that asks for a size stays out of the mini window a plain `target="_blank"` link opens.
   */
  openWindow(url: string, disposition: 'foreground' | 'background' | 'peek' | 'little' | 'split', byPage?: boolean, chromium?: string, features?: string, post?: PagePost): void
  /**
   * The error page asks for a mini window, which browses normally. True when this page is private (its window or its tab): the address then
   * stays private, and the shell has dealt with it.
   */
  keptPrivate?(url: string): boolean
  /**
   * The page opened an empty window it holds a handle to (`opensScriptWindow`, shared/popup.ts): the tab made for it must be that very window,
   * `Engine.createPage` taking it as `adopt` before this returns, or the engine closes it. A shell that cannot (a mini window, a web app, a
   * panel) leaves this out, and the request is an `openWindow` as any other.
   */
  openScriptWindow?(window: OpenedWindow, disposition: 'foreground' | 'background'): void
  /**
   * A page is about to open a window at a web address (`takesChromiumWindow`, shared/popup.ts). The shell answers with a `WindowTaker` when the
   * address goes to a place that can be made of that very window, in the session of the page; null (or nothing) keeps the request an `openWindow`.
   */
  takeWindow?(request: { url: string; disposition: 'foreground' | 'background'; chromium?: string; features?: string }): WindowTaker | null | undefined
  /**
   * The user pressed the mouse or a key inside this page, or in a cover of ours laid over it (the reader, the page of a crash): it becomes the focused pane of a
   * split view. A click in a frame of another site is not told (its process draws it); a key is, whichever frame has the keyboard (see `Page.hasFocus`).
   */
  focused(): void
  /** A mouse button went down in this page, the frames of other sites included (which `focused` does not hear). */
  pressed?(): void
  /** A new document is ready: time to apply per-site customizations. */
  domReady(): void
  /** Some media of the page started or stopped playing (the player of the sidebar asks the page what it is doing now). */
  mediaChanged?(): void
  /** The page went full screen (a video's own button, `requestFullscreen()`) or left it. Electron puts the window in full screen but leaves the page where it was: the shell gives the page the window. Only wired for the pages of tabs. */
  fullscreen?(on: boolean): void
  /**
   * The address of the link under the pointer changed (Chromium's `update-target-url`): '' when the pointer left the link. The shell shows it in a bubble at
   * the foot of the page while the pointer is on the link (docs/refonte/SPEC.md § 6.2). Only wired for the pages of tabs.
   */
  hoverLink?(url: string): void
  /** Whether the page menu of a link offers "Ouvrir sans l’enregistrer" now (the setting is on). Asked each time the menu opens. */
  canOpenUnsaved?(): boolean
  /** Whether the menu of a link offers « Open in a split view » (`openWindow(url, 'split')`): a tab only, a preview and a mini window have no split view. */
  canOpenInSplit?(): boolean
  /** Escape was pressed inside this page. Only wired when provided (the Glance preview closes on it). */
  escape?(): void
  /** The page closed itself (`window.close()`): Electron has already destroyed it, so whatever shows it must let it go. */
  closed?(): void
  /** HTTPS first: the site did not answer over https, and the page was opened over http instead. */
  httpsFallback?(host: string): void
  /** Result of an in-page search. `error` and `more` only come from the regular-expression search (see regex-find.ts). */
  found(result: { matches: number; ordinal: number; error?: FindState['error']; more?: boolean }): void
  /** "Search the web for the selection" chosen in the page context menu. */
  searchSelection(text: string): void
  /** "Copier l'adresse du lien" chosen in the page context menu: answers the text to put on the clipboard for this address (the setting may clean it). Only wired for a tab of a normal or private window. */
  copyLink?(url: string): string
  /** « Copy Text from Image »: `copyImage` is Chromium's own « Copy Image » at the place of the click. */
  copyImageText?: (copyImage: () => void) => void
  /** « Traduire le texte de l'image »: the place of the click in the page's CSS pixels, and Chromium's « Copy Image » for an image the page does not place. */
  translateImage?(at: { x: number; y: number }, copyImage: () => void): void
  /** « Traduire… » of a selection, in the small window; `field`: the selection is in a field, and can be replaced by the translation. */
  translateInWindow?(text: string, field: boolean): void
  /** "Copy as Markdown" chosen in the page context menu, on a text selection. Only wired where the page has such a menu entry to show. */
  copyAsMarkdown?(): void
  /** "Effacer les données du site" chosen in the page context menu (the extension's right-click entry). Only wired for a tab of a normal or private window. */
  clearSiteData?(): void
  /** "Résumer la page": opens the summary panel of the page on screen. */
  summarize?(length: SummaryLength): void
  /** "Remplir avec de fausses données" on an editable field at (x, y) of the page. */
  fakeFill?(x: number, y: number): void
  /** « Remplir avec mes coordonnées » on a field, offered only while `canFillContact` says so (the setting on, the vault open). */
  contactFill?(pageUrl: string): void
  canFillContact?(): boolean
  /** « Traduire en <langue> » (or « Afficher l'original » on a translated page) on the page itself: done at once, without the panel. */
  translatePage?(): void
  /** « Traduire la sélection »: the text selected and the window point (DIP) the menu was asked at. */
  translateSelection?(text: string, at: { x: number; y: number }): void
  /** The language the page's own language is compared to (the target of the translation): only a page in another one publishes its language. */
  translateTarget?(): string
  /** "Créer un raccourci pour ce site": opens the sheet that makes a direct shortcut for the page's site. */
  createShortcut?(): void
  /**
   * A server (401) or a proxy (407) asks for a login: resolves with the credentials, or null when the user gave up. Without it the
   * request is refused, as Electron does by default. Never called with a credential: the answer is the only place they pass.
   */
  authenticate?(challenge: AuthChallenge): Promise<Credentials | null>
  /**
   * The main frame of the page called `alert()`, `confirm()` or `prompt()` (`request.kind`): shows the box and resolves with what the user answered.
   * `signal` aborts when the page can no longer be answered (it is closing, going elsewhere, or its renderer died): the box must go. Only wired for
   * the pages of tabs; any other page (a preview, a panel of an extension, a mini window) leaves it out: its prompt() answers null, and its alert()
   * and confirm() show Electron's own sheet.
   */
  promptDialog?(request: PromptRequest, signal: AbortSignal): Promise<PromptAnswer>
  /**
   * The page on screen refused to be left (its `beforeunload` handler) while the shell was starting a navigation: resolves true when the user chose to
   * leave, false when they chose to stay. The sheet blocks nothing; `site` is the page's own host. Only wired for the pages of tabs: without it the
   * system box asks (engine/unload-guard.ts).
   */
  askLeave?(site: string): Promise<boolean>
  /**
   * The page asked to share a screen or a window (getDisplayMedia) and the engine listed the sources: shows the picker of Lucium over the window of the page and
   * resolves with what the user answered, or null when they gave up. Only wired for the pages of tabs: without it the engine shows its menu (engine/display-media.ts).
   */
  askShare?(ask: SharePageAsk): Promise<ShareAnswer | null>
  /** The tabs this page may be offered to share, and the name of their space (`shareableTabs`). */
  shareableTabs?(): { space: string; tabs: ShareTab[] }
  /** The person picked a tab to share with this page: that tab is marked while it is captured. */
  tabShared?(tabId: string, site: string): void
  /**
   * The user submitted a form with a password in the main frame of this page (the page bridge, only loaded while the password manager is on).
   * `frameUrl` is the address the browser holds for the frame: the page does not name its origin. Only wired for the pages of tabs.
   */
  passwordSubmitted?(frameUrl: string, submission: Submission): void
  /** The page tried to open a window that no click of the user explains (a script on its own, a click used up already): nothing was opened. `site` is the page's host, as the interface names it. Called once per document. */
  popupBlocked?(site: string, url: string): void
  /** The page tried to show a document it made itself (`blob:`) in its tab or in a new window, which no tab holds: nothing was opened. Called once per document. */
  blobRefused?(site: string): void
  /** A `mailto:` or `tel:` link the user clicked, or a link to another application the user said yes to, could not be handed to the system. Only the scheme is reported, never the address. */
  externalLinkFailed?(scheme: string): void
  /** A server asks this page for a client certificate: the sheet of the window of the page. Only wired for the pages of tabs; null when it has nowhere to be shown. */
  askClientCertificate?(site: string, certificates: OfferedCertificate[], withdrawn?: AbortSignal): Promise<CertificateVerdict> | null
  /** A server asked this page for a client certificate, and none was presented: `site` is the host of that server, for the notice in the window of the page. */
  clientCertificateRefused?(site: string): void
  /** The page asked to share the screen and the system does not let the application see it (macOS: Enregistrement de l'écran): `notice` tells the user where to change that. */
  screenShareBlocked?(notice: string, openSettings?: boolean): void
  /** A tool running in the page reported something (a gesture drawn, the page scrolled): already checked against the page's secret and the allowed shapes. */
  toolMessage?(message: ToolMessage): void
  /** The reader mode of the page was scrolled: how far, 0 to 1. */
  readProgress?(share: number): void
  /** The person's reading themes and the one the page's profile chose, for the reader mode (no `chosen` where nothing is kept). */
  readerThemes?(): ReaderThemeState & { chosen?: ReaderThemeRef }
  /** A reading theme was chosen, kept or deleted in the reader mode of the page. */
  readerThemeChanged?(change: ReaderThemeChange): void
  /** The site's own Picture in Picture button put a video of the page in the system's window (not a request of Lucium's): the shell may take it into Lucium's floating window instead. */
  sitePictureInPicture?(): void
  /** The user clicked a notification the page showed. Absent (a page that is no tab): nothing comes to the front. */
  notificationClicked?(): void
  /**
   * The user clicked a file field with this `accept`, taking several files or one; `fresh`: a real input of the person explains it, and had not opened a sheet yet. True: the window shows its sheet of recent files and will
   * answer with `Page.giveFiles`, `Page.openFileField` or `Page.cancelFileField`. False or absent: the system's chooser opens.
   */
  fileWanted?(accept: string, multiple: boolean, fresh: boolean): boolean
  /** The page asked for Widevine and was refused (Windows and Linux: preload/chrome-app.ts). Told once per document. */
  protectedPlaybackRefused?(): void
  /** Which web tools the page carries, asked when a new document is ready (the site of the page may be one the gestures are left out of). */
  pageTools?(): PageTools
  /** « Fenêtre flottante » in the menu of a video; `framed` floats the clicked one where only its own frame reaches it. */
  floatVideo?(framed?: () => Promise<PictureInPictureOutcome>): void
  /** Which entries the page's menu adds (see `PageMenuOptions`); absent: none. */
  menuOptions?(): PageMenuOptions
  /** Whether the interface needs to know that a page has an article (the toolbar draws « Mode lecture »). */
  readsArticle?(): boolean
  /**
   * Shows the page's menu drawn by Lucium (shell/drawn-menu.ts) and answers whether it did; absent, or false: the engine shows the system's menu
   * instead, with the same entries.
   */
  drawMenu?(menu: DrawnPageMenu): boolean
  /** Whether the language of each document is read for the translation entry (the translation is on); absent: never read. */
  readsLanguage?(): boolean
  /** Whether an address is on a site in Developer Mode (`developerHosts`): its invalid certificate is let through without a question. Absent: none is. */
  developerSite?(url: string): boolean
  /** "Code QR de ce lien" chosen in the page's menu. */
  qrCode?(url: string): void
  /** "Désactiver / Activer les gestes de souris sur ce site" chosen in the page's menu. */
  toggleGestureSite?(): void
  /** The user asked to reload a page that is the answer to a form: it is not sent a second time. `back` returns to the page before, when there is one. */
  formKept?(back: (() => void) | null): void
  /** "Inspecter l'élément" chosen in the page's menu could not open the tools: the sentence to show the user. Wired by everything that shows a page. */
  /** The developer tools did not open. `retry` opens them again, when the failure can be tried again (the element inspector can). */
  devToolsFailed?(message: string, retry?: () => void): void
  /**
   * A key was pressed while this page has the focus (keys with ⌘ or ⌃ only matter to the shell): answers true when the shell took
   * it, and then neither the page nor the menu bar sees it. Only wired when provided (mini windows have their own shortcuts).
   */
  shortcut?(input: KeyInput): boolean
}
