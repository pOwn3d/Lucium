import type { PrintSheetRequest } from './print-preview'
import type { SettledConflict } from './sync-conflicts'
import type { RoundedRoom } from './rounded-window'
import type { SelectionFailure } from './translate-local'
import type { ClientCertRequest } from './client-certificate'
import type { FileOfferRow } from './file-offer'
import type { TabCardCommand } from './tab-card'
import type { SpaceTheme } from './theme'
import type { TabCloseAction } from './tab-close'
import type { DownloadInfo, FindState, PeekState, SidePanelState, WebPanelState, PermissionRequest, RuntimeState, SidebarState } from './model'
import type { BlockingStatus } from './filter-lists'
import type { PlusAnchor } from './plus-menu'
import type { AuthRequest } from './http-auth'
import type { DialogRequest } from './page-dialog'
import type { LeaveRequest } from './leave-sheet'
import type { AskSheetRequest } from './ask-sheet'
import type { SharePickerRequest } from './display-media'
import type { ArcImported } from './arc-guide'
import type { WhatsNewSheet } from './whats-new'
import type { PhraseConfirmationProblem } from './phrase-confirmation'
import type { NoticeEntry } from './notice-log'
import type { ExtensionReviewRequest } from './extension-review'
import type { NamedWindow } from './window-names'
import type { WindowSidebar } from './window-sidebar'
import type { LockView } from './lock'
import type { DropHost } from './split-drop'
import type { WindowTab } from './dnd'
import type { CycleCard } from './tab-cycle'
import type { DeadTabEntry } from './dead-tabs'
import type { ReloadRunView } from './reload-all'
import type { ExtensionsTarget } from './extension-page'
import type { MemoryGauge } from './resources'
import type { VideoPauseReason } from './video-load-pause'

// Moved to modules of their own, still importable from here.
export { Channel, InternalChannel } from './ipc-channels'
export { LITTLE_HEADER_HEIGHT, LITTLE_STRIP_HEIGHT, WEB_APP_HEADER_HEIGHT, PAGE_MARGIN, FLOAT_LEAVE_MS, TRAFFIC_LIGHTS, FLOATING_INSET, TOOLBAR_BAR_HEIGHT, MENU_BAR_HEIGHT, PANE_BAR_HEIGHT, TOOLBAR_HEIGHT, SIDE_PANEL_HEADER_HEIGHT, WEB_PANEL_HEADER_HEIGHT, PEEK_HEADER_HEIGHT, FIND_PANEL, FIND_PANEL_WIDE, FIND_REPLACE_PANEL, FIND_HIGHLIGHT_CSS, REGEX_HIGHLIGHT_CSS, TOOLTIP } from './ipc-layout'
export { type InternalPageApi, type LuciumApi, type PageSummaryReply } from './ipc-api'

/** Query parameter that marks the UI surfaces of a private window: the preload and the renderer read it. */
export const PRIVATE_QUERY = 'private'
export const isPrivateSurface = (search: string): boolean => new URLSearchParams(search).has(PRIVATE_QUERY)
/** The surfaces of a guest window carry this next to PRIVATE_QUERY (a guest window is private underneath): the renderer then skips the private window's look. */
export const GUEST_QUERY = 'guest'
export const isGuestSurface = (search: string): boolean => new URLSearchParams(search).has(GUEST_QUERY) && isPrivateSurface(search)

/** `profile` opens on a new profile to name, `profiles` on the choice among the profiles. What "Personnaliser l'espace" puts the cursor on when it opens (the context menu has an entry for the name and one for the new profile; the icon and the colours are sections of the panel). */
export const SPACE_EDITOR_FOCUS = ['name', 'icon', 'profile', 'profiles', 'color'] as const
export type SpaceEditorFocus = (typeof SPACE_EDITOR_FOCUS)[number]

/**
 * The pages of the Settings window, in the order of its sidebar: « Pour commencer », the 8 categories named by what one wants to do, then « Fonctions en
 * option » and « À propos et mises à jour ». The 16 categories of an earlier layout are gone as identifiers: `windows` and `sleep` (now in `tabs`),
 * `search`, `commandbar` and `links` (now in `navigation`), `history`, `lock` and `network` (now in `protection`). `privacy` and the other old addresses
 * are still led to their page by `resolveSettingsTarget` (settings-catalog.ts), with the group they name when there is one.
 */
export const SETTINGS_PAGES = ['home', 'appearance', 'tabs', 'navigation', 'protection', 'files', 'tools', 'keyboard', 'profiles', 'features', 'about'] as const
export type SettingsPage = (typeof SETTINGS_PAGES)[number]

/**
 * The names a request may give a place of the Settings: a page, or `general`, the category of the previous layout, kept so that its addresses and the
 * questions of the guide that name it still lead somewhere (« Pour commencer », or « À propos » for its anchors).
 */
export const SETTINGS_PANES = ['general', ...SETTINGS_PAGES] as const
export type SettingsPane = (typeof SETTINGS_PANES)[number]

/**
 * The places inside a category that a link can scroll to (a group of its rows, `<section id="…">`): "#privacy/permissions". One per old category
 * that became a group of a larger one (the icon, "À propos", the search engine, the mini window, the shortcuts, the lock, the extensions), and the
 * two groups the panels have always linked to (the permissions, the downloads). `status` is « État de Lucium », in the fold of « À propos et mises à
 * jour » (Aide › Dépannage › État de Lucium…, the notice of an internal error). `guide` is no group: it opens the complete configuration
 * (« Régler en quelques questions » for every category, shared/settings-guide.ts), so that the menu and the sheets reach it the way they reach a group.
 */
export const SETTINGS_ANCHORS = ['icon', 'about', 'status', 'engine', 'links', 'shortcuts', 'permissions', 'sitedata', 'lock', 'downloads', 'extensions', 'guide', 'panelsize', 'autoarchive', 'backups', 'pageindex', 'tabcard', 'luciumappearance', 'siteappearance'] as const

/**
 * The subpages of the Settings (shared/settings-subpages.ts): a list or an editor on a page of its own, opened by a row of its category that says its
 * state, with a way back. Each name is an anchor too: "#protection/filterlists" opens it. `shortcuts` and `permissions`, the anchors of two groups, now
 * open the subpage that holds the group.
 */
export const SETTINGS_SUBPAGES = [
  'contrast', 'awake', 'containers', 'sitesearches', 'linkroutes', 'exceptions', 'clearonclose', 'permissions', 'passwords', 'lockoptions', 'filterlists', 'network',
  'extensionfolders', 'translatelists', 'userscripts', 'pagewatches', 'focus', 'shortcuts', 'gestureshapes', 'siteexclusions', 'sync', 'securitycheck'
] as const
export type SettingsSubpage = (typeof SETTINGS_SUBPAGES)[number]

/** What an address may name after the page: a group of `SETTINGS_ANCHORS`, or a subpage. */
export type SettingsAnchor = (typeof SETTINGS_ANCHORS)[number] | SettingsSubpage

/** Whether a value is a name an address of the Settings may give after the page (what the main process accepts from a request). */
export const isSettingsAnchor = (value: unknown): value is SettingsAnchor => (SETTINGS_ANCHORS as readonly unknown[]).includes(value) || (SETTINGS_SUBPAGES as readonly unknown[]).includes(value)

/** What a mini window shows in its header. */
export interface LittleState {
  id: string
  url: string
  title: string
  canGoBack: boolean
  canGoForward: boolean
  spaces: Array<{ id: string; name: string; emoji: string }>
  /** « Fenêtre à taille arrondie »: the page's place in this window and the rounded page inside it, when there are bands to draw. */
  rounded?: RoundedRoom
  /** True while the window only holds the command bar (the first state, 490 x 329): no page yet, no header. */
  bar: boolean
  /** Set for a site opened as an application (setting `webAppWindows`): the header shows this name and icon instead of the address. */
  app?: { name: string; icon?: string }
  /** An application window whose page is on another site than the application's: that host, which the header shows. */
  outside?: string
  /** An application window shows its read-only address bar (⌘L). */
  addressBar?: true
  /** When the address was last copied (by the shortcut, from the window itself): the header shows its tick for a moment. */
  copiedAt?: number
  /** A message the header shows for a moment, in place of the title (this window has no toast): what became of « Copy Text from Image ». */
  notice?: { text: string; copied?: true }
  /** The files this window's page downloaded, newest first: the tray at the bottom of the window lists them. */
  downloads: DownloadInfo[]
  /** The id of the finished download the action bubble above the tray is about (Settings › Navigation › Plus de réglages; absent when no bubble is up). */
  bubble?: string
  /** The icon the page declares, for the header (absent: the initial of its address). */
  faviconUrl?: string
  /** The extensions this window offers (Settings › Extensions): their partition, the number of its tab as extensions know it, and the icons drawn in the header. Absent when none is offered. */
  extensions?: { partition: string; tab: number; pinned: string[]; offered: string[] }
  /** Sent to the popover of the extensions only: its rows. */
  extensionMenu?: { id: string; name: string; active: boolean; iconUrl?: string }[]
  /** The pin "Garder ouvert" is on: the window is left out of the archiving of the forgotten ones. Absent is off (an application window has no pin). */
  kept?: boolean
}

/**
 * `move-menu` opens the space picker over the window, `picker-close` puts it away, and `open-in:<space id>` (see
 * shared/little-picker.ts) promotes the page into that space.
 */
export type LittleCommand =
  | 'back'
  | 'forward'
  | 'reload'
  | 'copy-url'
  /** A view of the window (its header, its tray) listens now: the window sends its state again, which may have come before it listened. */
  | 'ready'
  | 'open-in-main'
  /** From the bar of the first state (⌘↩): the typed page or address opens in the main window. */
  | `main:${string}`
  | 'close'
  /** Application window: the menu ⋯, and its read-only address bar, opened and put away. */
  | 'app-menu'
  | 'address'
  | 'address-close'
  | 'move-menu'
  /** The button of the extensions of this window: a popover of those it offers, and what that popover asks. */
  | 'extensions-menu'
  | 'extensions-ready'
  | 'extensions-close'
  | 'extensions-manage'
  | `extension-open:${string}`
  | 'picker-close'
  | 'bubble-close'
  | 'bubble-hold'
  | 'bubble-release'
  /** The pin of the header: the window is kept, or is left to the archiving of the forgotten ones again. */
  | 'keep:on'
  | 'keep:off'
  /** The link of the banner: opens Settings › Liens, where the delay is. */
  | 'archive-delay'
  /** The × of the banner: this window no longer shows it, and its page takes the room. */
  | 'strip-hide'
  | `open-in:${string}`
  | `go:${string}`
  /** A row "Onglets ouverts" of the bar: the main window goes to that tab and this window closes. */
  | `goto-tab:${string}`
  | `dismiss-download:${string}`

export type NavCommand = 'back' | 'forward' | 'reload' | 'stop' | 'purge' | 'reader' | 'float'

/**
 * A tooltip the UI asks the shell to show: a navy capsule, drawn in a small window of its own so that it can overlap the page
 * (the page is a native view above the UI). `x` and `y` are the pointer in window coordinates; `keys` are the shortcut's keycaps.
 */
export interface TooltipRequest {
  text: string
  keys?: string[]
  /** A second line under the text, in the quiet ink. */
  detail?: string
  x: number
  y: number
  /** `media`: the bubble of the media player (its own colours, a longer wait on the UI side, and it opens nearer the pointer). */
  variant?: 'media'
  /**
   * Where it opens from the point. `under`: centred under it (the point is the middle of the bottom edge of the control). `left` and `right`: beside it,
   * centred on its height (a tile of the collapsed sidebar: the point is the middle of the edge that faces the page). `above`: centred over it (the foot of the sidebar: the point
   * is the middle of its top edge). None: beside the pointer.
   */
  side?: 'left' | 'right' | 'under' | 'above'
  /** `under` only: the top edge of the control, above which the capsule opens when there is no room for it under the window. */
  top?: number
}

/**
 * What the Glance header can ask for: close, promote the page to a tab or to a split view beside the current tab, drive the previewed page, or
 * copy its address (`copy-address`: the main process writes the clipboard, so the address is cleaned like every other copied address).
 */
export const PEEK_ACTIONS = ['open-in-tab', 'open-in-split', 'close', 'back', 'forward', 'reload', 'stop', 'copy-address'] as const
export type PeekAction = (typeof PEEK_ACTIONS)[number]
/**
 * Where the command bar's result goes: a new tab, the current tab, a mini window, or a new tab beside the current one (split view).
 * `tabs` (⌘⇧A, setting `tabSearch`) is not a place to go to but a search among the open tabs of every space: it opens none.
 */
export const COMMAND_BAR_MODES = ['new', 'current', 'little', 'split', 'tabs'] as const
export type CommandBarMode = (typeof COMMAND_BAR_MODES)[number]

/** What the single overlay surface should display. Modal panels cover the window, small ones do not. */
type OverlayPanelRequest =
  /** `page`: what the page card leaves of the window at each side, in CSS pixels, set by the main process so that the card is centred on the page (`pageInsets`). */
  | { panel: 'commandbar'; mode: CommandBarMode; initial: string; page?: { left: number; right: number; top?: number } }
  /** The sheet of the shortcuts by context (⌘/, setting `shortcutHelp`); with `essentials`, the six to start with (Help menu), whatever that setting. */
  | { panel: 'shortcuts'; essentials?: true }
  | { panel: 'find' }
  /** Find and Replace: the find field of `find` with a second field and the buttons that rewrite the page's text fields. */
  | { panel: 'findreplace' }
  /** "Import from Another Browser…": which browser, which profile, what to bring along. */
  | { panel: 'import' }
  /** First-launch guide: three-step setup for fresh profiles. */
  | { panel: 'firstlaunch' }
  | { panel: 'downloads' }
  /** A page asks for a file: the last downloads and captures it accepts. Main-only; the sheet answers with `fileOfferAnswer`. */
  | { panel: 'fileoffer'; id: string; host: string; multiple: boolean; rows: FileOfferRow[] }
  | { panel: 'settings'; pane?: SettingsPane; anchor?: SettingsAnchor }
  /** The Extensions page (`chrome://extensions`): a window of its own, like Settings. `target` is the list, the page of one extension or the shortcuts. */
  | { panel: 'extensions'; target?: ExtensionsTarget }
  | { panel: 'archive' }
  /** `clearRange`: the panel opens with the menu of « Effacer une période… » already open (the right click on the history button). */
  | { panel: 'history'; clearRange?: true; /** Opens on « Texte des pages » with these words (« Tout l’historique » of the command bar). */ find?: string }
  /** `remove`: the panel opens with this space already taken away, as its own « Supprimer » does: eight seconds to undo, then it is deleted. */
  | { panel: 'spaces'; remove?: string }
  /** « Conflit réglé » in the demonstration of the captures (`--demo-state=sync-conflict:settled`): made-up lines of the journal. Main-only: a surface of ours cannot ask for it. */
  | { panel: 'syncconflict'; entries: SettledConflict[]; now: number }
  | { panel: 'capture'; translate?: true }
  /** The sheet that follows a capture when "Annoter les captures" is on: `id` names the picture the main process holds (width and height are its size in pixels). Main-only: a page or the interface cannot ask for it. */
  | { panel: 'annotate'; id: string; width: number; height: number; private?: true; /** The picture of an annotated page: the sheet « Partager la fenêtre annotée ». */ drawn?: true }
  /**
   * `anchor` is the strip of a pane of a split view. `shield` is the middle of the shield of the address (CSS pixels of the interface), the main process's to
   * give; `moved` marks the same panel told again because the shield moved, which the layer follows without drawing the panel anew.
   */
  | { panel: 'site'; anchor?: PlusAnchor; shield?: number; moved?: true }
  /** With `anchor` (the icon at the head of the sidebar) and `focus: 'icon'`, the picker alone hangs under it. */
  | { panel: 'space'; spaceId: string; focus?: SpaceEditorFocus; anchor?: PlusAnchor }
  /** The name of a favourite (its menu's Renommer…). `anchor` (the favourite's tile) hangs the sheet from it as a bubble; without it the sheet is centred. */
  | { panel: 'favorite'; favoriteId: string; anchor?: PlusAnchor }
  /**
   * The sheet of a work view (setting `workViewsEnabled`): with `splitId`, « Enregistrer comme vue de travail… » of that split view (a name and an icon; the
   * sites and the layout are the ones on screen); with `viewId`, « Modifier… » of that view; with neither, « Nouvelle vue de travail… » from nothing.
   * `full` opens the whole sheet (sites, order, layout, proportions, where it opens) rather than the name and the icon. `anchor` hangs it from the tile.
   */
  /** The list of the work views of the space on screen (planche A12). */
  | { panel: 'workviews' }
  | { panel: 'workview'; splitId?: string; viewId?: string; full?: true; anchor?: PlusAnchor }
  /** The sheet that creates a space in one go: name, icon, profile and theme colour. */
  | { panel: 'spacecreate' }
  /** The popover of the + at the foot of the sidebar (new space, folder, Tweak, split, tab); `anchor` is that button, in window coordinates. */
  | { panel: 'plus'; anchor: PlusAnchor }
  /** The menu of a space, hung from its header in the sidebar (rename, customise, new folder, empty Today, hide the header, manage the spaces); `anchor` is the header button. */
  | { panel: 'spacemenu'; spaceId: string; anchor: PlusAnchor }
  /** The list of the spaces, hung from the name of the space in the foot of the sidebar (or from its counter, or its tile in the icons-only bar); `anchor` is that button. */
  | { panel: 'spacelist'; anchor: PlusAnchor }
  /** The media player as a popover of 280 px, from its button in the foot of the sidebar (a window too small for its row, SPEC § 18.4) or in the icons-only bar; `anchor` is that button. */
  | { panel: 'mediaplayer'; anchor: PlusAnchor }
  /** The popover of the mark of an extension's proxy (ProxyPilotMark.tsx), for the profile of the space of the window. */
  | { panel: 'proxy'; anchor: PlusAnchor; profileId: string }
  /** The popover of the « Extensions » button of the toolbar (or of its » button): a row for each extension of the profile, its pin, « Gérer les extensions… »; `anchor` is that button. Never in a private window (it has no extension). */
  | { panel: 'extmenu'; anchor: PlusAnchor }
  /** The popover of proportions of a split view of two (SPEC § 18.5), hung from its divider: 50/50 · 60/40 · 70/30 · 1/3 and « Inverser les côtés ». */
  | { panel: 'splitratios'; splitId: string; anchor: PlusAnchor }
  /** "Ranger les onglets…" (the button of the Today header): the folders proposed for the Today tabs of a space, to validate before anything moves (tab-grouping.ts). */
  | { panel: 'tidy'; spaceId: string }
  /** The tabs whose site no longer answers, after « Actualiser tous les onglets » or the load of every tab at launch (shared/dead-tabs.ts): opened by the main process only. */
  | { panel: 'deadtabs'; entries: DeadTabEntry[] }
  /** "Clear this site's data": cache, cookies, storage and history of one site, by type. */
  | { panel: 'sitedata' }
  /** "Cookies par site": the cookies of the profile of the space on screen, by site (names and sizes only), the sites to keep, and the clean-up. */
  | { panel: 'cookies' }
  /**
   * The saved sessions of tabs (File › Sessions…). `focus: 'save'` (File › Enregistrer la session…) starts the name field with the
   * automatic name, selected; `tabIds` is a multiple selection to save instead of the whole space.
   */
  | { panel: 'sessions'; focus?: 'save'; tabIds?: string[] }
  /** The list of pages kept to be read later (Historique › Liste de lecture…). */
  | { panel: 'readlater' }
  /** The file library: the downloads, captures and exports, read-only (shared/file-library.ts). Never in a private window. */
  | { panel: 'filelibrary'; kind?: 'capture' }
  /** The bookmark library (Page › Outils › Signets…, setting `bookmarkManager`): the list, search, tags, editing, import and export. */
  | { panel: 'bookmarks' }
  /** The sheet of a live folder (setting `liveFolders`): the source of a new one, or, with `folderId`, the source and name of one that exists. */
  | { panel: 'livefolder'; folderId?: string }
  /** « Icône… » of a folder's menu: the emoji of the folder, chosen in the picker of the spaces (emoji only). Centred; never in a private window. */
  | { panel: 'foldericon'; folderId: string }
  /** The name and icon of a tab. `anchor` (the tab's row) hangs the sheet from it as a bubble; without it the sheet is centred. */
  | { panel: 'tab'; tabId: string; focus?: 'name' | 'icon'; anchor?: PlusAnchor }
  /** Fenêtre › Nommer la fenêtre…: the name of the window the panel is in. Centred unless given an `anchor`. */
  | { panel: 'windowname'; anchor?: PlusAnchor }
  /** "Recharger automatiquement ▸ Personnalisé…": the interval of one tab's automatic reload, typed in. `anchor`: the tab's row, else centred. */
  | { panel: 'autoreload'; tabId: string; anchor?: PlusAnchor }
  // « Personnaliser la barre d'outils… » (ToolbarSheet.tsx); nothing in the request.
  | { panel: 'toolbarlayout' }
  /** The theme panel of a space. `from: 'space'` when "Personnaliser l'espace" opened it: the panel then offers the way back. */
  | { panel: 'theme'; spaceId: string; from?: 'space' }
  /** `zap`: the user is picking elements of the page; the layer shrinks to the editor panel and the page below can be clicked. */
  | { panel: 'boost'; host: string; id?: string; zap?: boolean }
  | { panel: 'shortcut'; url: string; title: string }
  /** `rect` is the Glance card (header included); `stage` is the page card it floats over and dims (window coordinates). */
  | { panel: 'peek'; rect: { x: number; y: number; width: number; height: number }; stage?: { x: number; y: number; width: number; height: number } }
  | { panel: 'permission'; request: PermissionRequest }
  /** « Les panneaux vous semblent trop petits ? » (SPEC § 19.5): a notice at the bottom centre of the page area, asked by the main process only (screen-notice.ts); the page stays usable around it. */
  /** A server (or a proxy) asks for a login: the panel answers with `answerAuth`, and closing it without answering cancels the request. */
  | { panel: 'auth'; request: AuthRequest }
  /** A server asks for a client certificate: the sheet answers with `answerClientCertificate`, and closing it without answering presents none. */
  | { panel: 'clientcert'; request: ClientCertRequest }
  /** A page called `alert()`, `confirm()` or `prompt()` (`request.kind`): the panel answers with `answerDialog`, and closing it without answering cancels the box. */
  | { panel: 'dialog'; request: DialogRequest }
  /** "Quitter ce site ?": a page on screen holds the navigation the shell started (`beforeunload`). Main-only; the panel answers with `answerLeave`, and closing it without answering is staying. */
  | { panel: 'leave'; request: LeaveRequest }
  /** A question of Lucium itself (⌘Q, « Tout effacer »). Main-only; the panel answers with `answerAsk`, and closing it without answering is cancelling. */
  | { panel: 'ask'; request: AskSheetRequest }
  /** « Aperçu avant impression » (⌘P). Main-only; the sheet answers with `printAct`, and closing it prints nothing. */
  | { panel: 'print'; request: PrintSheetRequest }
  /** « Partager avec … »: what to share, asked by a page that calls getDisplayMedia (shared/display-media.ts). Main-only; the panel answers with `answerShare`, and closing it without answering refuses the share. */
  | { panel: 'share'; request: SharePickerRequest }
  /** The sheet of the first launch guide: three-step flow (data detection, appearance, protection summary). Opened on fresh profile or via Aide › Premier lancement…. */
  | { panel: 'firstlaunch' }
  /** « La fenêtre en 4 repères »: what the parts of the window are, from the end of the first launch guide or Aide › Prise en main. */
  | { panel: 'landmarks' }
  /** The two questions of a new profile, asked before any connection they command. Main-only (the launch, main/shell/launch-sheets.ts). */
  | { panel: 'launchchoices' }
  /** What changed in this version, read from the changelog shipped with the application. Main-only (an update, Aide › Nouveautés). */
  | { panel: 'whatsnew'; sheet: WhatsNewSheet }
  /** « Vous venez d’Arc ? »: where the things known from Arc are in Lucium. Main-only (the end of an import from Arc, Aide › Prise en main › Vous venez d’Arc ?); `imported` is what that import brought. */
  | { panel: 'arcguide'; imported?: ArcImported }
  /** « Découvrir Lucium » (Aide, the command bar, the welcome sheets): what Lucium can do by task, with where to find it, its shortcut and a button that tries it (shared/discover.ts). The interface may ask for it. */
  | { panel: 'discover' }
  /** « Reprendre où vous en étiez ? »: the tabs kept after an abnormal exit, to untick the ones that should not come back. Main-only (the launch that follows the exit, shell/launch-sheets.ts). */
  | { panel: 'restore' }
  /** « Signaler un problème » (Aide): the report in plain text, read before anything leaves the Mac. Main-only (the menu); the sheet asks `problemReport` for the text. */
  | { panel: 'problemreport' }
  /** « Notifications récentes »: the interface asks with no list; the main process fills it (browser-overlay.ts). */
  | { panel: 'notices'; items?: NoticeEntry[] }
  /** The sheet that lists what an extension asks for before it is installed (or updated): `answerExtensionReview`; closing it is a refusal. */
  | { panel: 'extreview'; request: ExtensionReviewRequest }
  /**
   * « Ces données viennent de Lucium {version} » (§ 14): this version read the state of a more recent one, and a copy was made before anything was written. Main-only (the
   * start-up notice, shell/announce-persistence.ts). It carries the two versions and no path: « Afficher la copie » is `revealNewerDataCopy`, which the main process answers with the copy it made.
   */
  | { panel: 'newerdata'; writer: string; running: string }
  /**
   * « Lucium {version} est disponible » (§ 14): the check found a newer version Squirrel can install. Main-only (Aide › Rechercher les mises à jour…, shell/app-update.ts). The
   * answer is `answerUpdateOffer` (« Télécharger et installer », « Plus tard », « Toutes les nouveautés »); closing the sheet is « Plus tard ». `size` is already written for the person.
   */
  | { panel: 'updateoffer'; version: string; current: string; size?: string; points: string[] }
  /** The main process asks for a passphrase (the encrypted export being restored): the panel answers with `answerPassphrase`; closing it without answering gives up. */
  | { panel: 'passphrase'; request: PassphraseRequest }
  /** The QR code of an address (Page › Code QR de cette page, a link's menu); `text` is what the code holds. */
  | { panel: 'qr'; text: string }
  /** Page › Outils › Formateur JSON… (only while the function is on): validates, indents or minifies a pasted text on this computer. The text never crosses a channel. */
  | { panel: 'json' }
  /** « Certificat » of the site panel: the certificate of the page on screen, read by the main process (`pageCertificate`). Carries nothing: the interface names no address. */
  | { panel: 'certificate' }
  /** Page › Traduire cette page… (only while the function is on): translates the text of the page on screen on this computer. */
  | { panel: 'translate' }
  /** « Traduire le texte de l'image » and « Traduire une zone… »: the panel of what was read and its translation, kept by the main process (only while the function is on). */
  | { panel: 'translateimage'; step: number }
  /** « Traduire la sélection » (page menu): the bubble at the place of the click. Main-only: it carries the translated text; no `text` and no `error`: under way. */
  | { panel: 'translateselection'; anchor: PlusAnchor; text?: string; error?: string; cause?: SelectionFailure; from?: string; to?: string }
  /**
   * The popover of the toolbar button « Traduction de la page » (only while the function is on), hung from the button (`anchor`, window coordinates): translate
   * the page on screen or show its original, « Toujours traduire… », « Ne jamais traduire ce site », another language, the full panel.
   */
  | { panel: 'translatepop'; anchor: PlusAnchor }
  /** The key of the address field: the login on offer, to save or never to save (PasswordOffer.tsx). */
  | { panel: 'passwordoffer'; anchor: PlusAnchor }
  /** Page › Outils › Mots de passe… (only while the password manager is on, never in a private window): the vault, the logins, the import and the export. No password is ever in it. */
  | { panel: 'passwords' }
  /**
   * A tab dragged from the sidebar is over the page (main only): the veil that shows where a split view would put it. It covers the page card
   * (`size`, in px) and draws `snapshot` (a picture of the page, or null) reduced beside the empty box; the real page is put away meanwhile.
   * `split`: the page on screen is a split view, which the tab would join (a picture of each pane, its pages put away) or which is full (its pages stay).
   */
  | { panel: 'splitdrop'; tabId: string; size: { width: number; height: number }; snapshot: string | null; sidebarRight: boolean; split?: DropHost }
  /**
   * The overview of the open tabs (setting `tabGrid`, ⇧⌘O, the Tabs menu, the command bar): a grid of cards with a picture of each page. The interface asks with no
   * pictures; the main process fills them in from the ones it already took (`gridPictures`: none for a private tab, a private window or a locked space), so a surface of ours
   * cannot hand the panel a picture.
   */
  | { panel: 'tabgrid'; pictures?: Record<string, string> }
  /** ⌃Tab (main only): the panel of pictures, kept while ⌃ is held. `index` is the entry the selection is on; it then moves through `Channel.cycleIndex`. */
  | { panel: 'tabcycle'; cards: CycleCard[]; index: number }
  /**
   * Page › Outils › Notes… (setting `notes`, never in a private window): the notes of the page on screen, of the space, then all the others. Opened by the main
   * process (the menu, its shortcut, the command bar's `notes({ kind: 'open' })`). `compose` (Page › Outils › Nouvelle note, its shortcut, the command bar): the
   * panel opens on a new note tied to the page on screen, the cursor in it. `scope` (the toolbar's « Toutes les notes »): the list opens on « Toutes »
   * even when the page on screen has notes; absent, the panel picks its own choice (`defaultNotesScope`).
   */
  | { panel: 'notes'; compose?: true; scope?: 'all' }

/**
 * What the layer is asked to show. `page` (set by the main process, never by the caller): what the page card leaves of the window at each side, in CSS pixels
 * of the interface, so that a sheet or a dialog is centred on the page area and not on the window (`pageInsets`, `PAGE_CENTRED_PANELS`).
 */
export type OverlayRequest = OverlayPanelRequest & { page?: { left: number; right: number; top?: number } }

/** The longest passphrase any field takes (the main process refuses a longer one). */
export const PASSPHRASE_MAX_LENGTH = 1024

/** What the passphrase panel shows. `id` ties the answer to the question; `problem` is the sentence about the last wrong passphrase. */
export interface PassphraseRequest {
  id: string
  title: string
  message: string
  problem?: string
  /**
   * The one sheet of « Exporter cet espace… » (design handoff § 12.3): « Chiffré » or « Sans chiffrement », and the phrase twice when sealed. The answer is the
   * phrase, an empty text for the file without encryption, or null to give up.
   */
  seal?: boolean
  /** The phrase is being chosen: the fewest characters it takes. It is counted under the field, and the answer stays off below it. */
  minimum?: number
}

/**
 * What "Exporter les données" is asked to do: a passphrase seals the file (an empty or absent one writes the plain JSON). A passphrase comes with its
 * `confirmation` (the same text typed a second time): the main process refuses a sealed export when it is absent or different.
 */
export interface ExportRequest {
  passphrase?: string
  confirmation?: string
}

/** How an export went: `null` is a cancelled dialog. */
export type ExportReply = { ok: true; path: string; encrypted: boolean } | { ok: false; message: string; reason?: PhraseConfirmationProblem } | null

/** The parts of the sidebar with a menu of their own: the header of Today, the row of the new tab, and the five buttons of the foot. */
export const SIDEBAR_PARTS = ['today', 'newtab', 'places', 'library', 'downloads', 'newspace'] as const
export type SidebarPart = (typeof SIDEBAR_PARTS)[number]

export type MenuTarget =
  /**
   * `selection`: the tabs of a multiple selection the click landed in (two or more): the menu then acts on all of them.
   * `anchor` is the row that was clicked, in window coordinates: the sheets the menu opens (Renommer…, Recharger automatiquement ▸ Personnalisé…) hang from it.
   */
  | { kind: 'tab'; id: string; selection?: string[]; anchor?: PlusAnchor }
  /** `sidebar`: the right click was on the sidebar itself (or its docked column), not on a space's icon: the menu starts with « Barre de cette fenêtre ». */
  | { kind: 'space'; id: string; sidebar?: true }
  | { kind: 'folder'; id: string }
  | { kind: 'download'; id: string }
  /** `anchor`: the favourite's tile, in window coordinates, where the sheet of its name hangs from. */
  | { kind: 'favorite'; id: string; anchor?: PlusAnchor }
  /** The tile of a work view (`id`: the view's); `anchor`: the tile, where the sheet « Modifier… » hangs from. */
  | { kind: 'workview'; id: string; anchor?: PlusAnchor }
  /** The button « Plus d'actions » of the bar of a split pane; `id` is the pane's tab, `anchor` the button, where the popover of the translation hangs from. */
  | { kind: 'split'; id: string; anchor?: PlusAnchor }
  /** Long press on back or forward: the page history of the current tab. */
  | { kind: 'nav'; id: 'back' | 'forward' }
  /** The « button of the toolbar: `hidden` are the extensions it holds (the ones that did not fit, and the ones unpinned). */
  /** The button « Plus d'actions » (…) of the toolbar: the capture and the QR code of the page. */
  /**
   * The menu « ⋯ » of the toolbar; `anchor`: the button, in the CSS pixels of the interface, which the menu hangs under. `capture` is the submenu « Capturer »
   * alone, opened at the pointer by the tile of the site panel, or under its button of the toolbar (`anchor`).
   */
  | { kind: 'toolbar'; id: 'more'; anchor?: PlusAnchor }
  | { kind: 'toolbar'; id: 'capture'; anchor?: PlusAnchor }
  /** A right click on a part of the sidebar that had no menu (MENUS.md § 1.9 to 1.11): the header « Aujourd'hui », the row « Nouvel onglet », a button of the foot. */
  // `anchor`: the button of the foot the menu stands above (CSS pixels of the window); without it the menu opens at the pointer.
  | { kind: 'part'; id: SidebarPart; anchor?: PlusAnchor }

/** `pause` and `resume` need the setting `downloadPause`; `open-with` the setting `openWithMemory`. */
export type DownloadCommand = 'open' | 'reveal' | 'cancel' | 'clear' | 'pause' | 'resume' | 'retry' | 'open-with'

export interface FindOptions {
  forward?: boolean
  /** True when continuing the same search (Enter), false when the text changed. */
  next?: boolean
  matchCase?: boolean
  /** Read the text as a regular expression (only honoured when the `findRegex` setting is on; see shared/regex-find.ts). */
  regex?: boolean
  /** Only the matches that are not inside a longer word (letters, digits and "_" make a word). Needs the `findRegex` setting, like `regex`. */
  wholeWord?: boolean
  /** Tell "e" from "é": the search is done by Lucium's own engine, which compares the letters as they are. Needs the `findRegex` setting. */
  accents?: boolean
}

export interface EngineInfo {
  name: string
  version: string
  chromium: string
  /** `process.arch`: the row « Carte graphique » is not drawn on a Mac with Apple silicon. */
  arch?: string
}

export interface ExtensionInfo {
  id: string
  name: string
  /** `short_name` of the manifest, when it has one that differs. */
  shortName?: string
  version: string
  /** The profile this copy lives in: an extension of a folder is loaded in every profile, one from the Web Store only in the profile it was installed in. */
  profileId: string
  source: 'store' | 'unpacked'
  /** False while it is switched off in this profile: it is listed so that it can be switched on again, but it is not loaded. */
  enabled: boolean
  /** A newer version waits for the user because it asks for more than the installed one (the sheet shows the difference). */
  update?: { version: string }
  /** `side_panel.default_path` from the manifest, when declared. */
  sidePanelPath?: string
  /** The commands of the manifest with the shortcut each gets here (see `readCommands`). */
  commands?: Array<{ name: string; description: string; accelerator: string | null; label: string }>
  /** `omnibox.keyword` from the manifest, when declared and usable (see omnibox.ts). */
  omniboxKeyword?: string
  /** The sites the manifest asks for (with what was granted on request), and whether it may act on a page once its button is clicked (`activeTab`). */
  siteAccess?: { hosts: string[]; activeTab: boolean }
  /** How many permissions and sites the person granted it in this profile on its request, when there are some: the Extensions page reads them again when the number changes. */
  grantedCount?: number
}

/** What the card of a tab says of the process that renders its page. */
export interface TabResources {
  /** Resident memory of the process, in megabytes. */
  memoryMb: number
  /** The share of one processor the process used since the previous measure, in percent. */
  cpu: number
  /** Another tab renders in the same process: the figures are the process's, not this tab's alone. */
  shared: boolean
}

/** One line of the task manager. */
/** What became of « Enregistrer un relevé »: the name of the file, and its folder's name when it is not Downloads. Never a path. */
export type TaskSnapshotResult =
  | { status: 'saved'; file: string; inDownloads?: true; folder?: string }
  | { status: 'failed'; reason?: string; inDownloads?: true; folder?: string }
  | { status: 'cancelled' }

export interface ProcessRow {
  pid: number
  /**
   * What the process is: a tab (named after its page), the interface of Lucium, an extension, the frames of other sites of a tab, a
   * service worker, a page that is not a tab (Glance, a web panel…), the browser, the GPU, a utility…
   */
  kind: 'tab' | 'interface' | 'extension' | 'subframe' | 'worker' | 'page' | 'browser' | 'gpu' | 'utility' | 'other'
  name: string
  /** In % of one core, as Activity Monitor counts it: the total of the processes may pass 100 %. */
  cpu: number
  /** Resident memory in megabytes. */
  memoryMb: number
  /** The space the tab of this process is in (tabs only). */
  space?: string
  /** The tab this row is for (tabs, sleeping ones included, and the frames of other sites of a single tab: "Mettre en veille" puts it to sleep). */
  tabId?: string
  /** A tab with no process: put to sleep, its memory is free. Its row has no pid of its own. */
  asleep?: boolean
  /** The one extension this process runs: the task manager reloads it or switches it off. */
  extension?: { id: string; profileId: string }
  /** What "Fermer l’onglet" does to this tab, the rule of the sidebar's cross (shared/tab-close.ts): a pinned tab is not archived. */
  closeAction?: TabCloseAction
}

export interface ToastState {
  id: number
  message: string
  action?: string
  /** A second button, after the first ("Ouvrir la liste" beside "Annuler"). */
  secondAction?: string
  /** The second action is the cross of the notice (« Ne plus me le dire » of the graphics notice, § 14): it is drawn as the cross, named by its words, and there is no other. */
  secondAsCross?: boolean
  /** It only confirms what was done: a check, nothing to press, and a shorter time. */
  done?: boolean
  /** How long the notice stays, in ms (shared/toast.ts): the time line under it runs this long, and stops while the pointer or the focus is on it. */
  durationMs: number
  /** A second line, under the message (the phase of « Actualiser tous les onglets »). */
  detail?: string
  /** A job that goes on: the bar under the notice says how far it is, in place of the time line. */
  progress?: ToastProgress
  /** The notice warns: amber, with the sign of a warning. */
  attention?: boolean
  /** Its words are never cut: they break onto as many lines as they need (the name of an extension). */
  whole?: boolean
  /** A card with others behind it: « 1 sur 2 ». */
  waiting?: { current: number; total: number }
}

/** How far the job of a notice is: `done` of `total`. */
export interface ToastProgress {
  done: number
  total: number
}

/** Everything the UI surfaces need to render, pushed on every change. */
/** A command of the card of a hovered tab, as its view draws it. */
export interface TabCardEntry {
  id: TabCardCommand
  label: string
  /** The keys of its shortcut, on the card of the tab on screen alone. */
  keys?: string[]
}

/** The card of a hovered tab (shell/tab-card-host.ts): which tab, what it offers, and whether something holds it open. */
export interface TabCardSnapshot {
  /** The tab; with `folder`, the closed folder the card is for. */
  tabId: string
  folder?: true
  entries: TabCardEntry[]
  /** The pointer is on the card, the keyboard is in it, or its menu is open: the sidebar keeps it. */
  held: boolean
  /** Where the card is from the sidebar. */
  side: 'left' | 'right'
  /** The keyboard was given to the card: its first button takes the focus. */
  keyboard: boolean
  /** Its menu is open. */
  menu: boolean
}

export interface UiSnapshot {
  /** How many times an icon refused without cookies became askable again (engine/site-icons.ts): the pictures given up on are asked again. Absent while none did. */
  iconRetries?: number
  /** How many times the proxy of an extension failed a page, by profile: the mark of the sidebar blinks at each. */
  proxyFailures?: Record<string, number>
  tabCard?: TabCardSnapshot
  /** Counts the times the card went by its own doing; `tabId`: the row the keyboard goes back to (Escape). */
  tabCardDismissed?: { count: number; tabId?: string }
  state: SidebarState
  /** A theme is being looked at (shared/theme-preview.ts): `state` shows it on that space, and this is the theme that is saved. */
  themePreview?: { spaceId: string; saved: SpaceTheme }
  runtime: RuntimeState
  engine: EngineInfo
  extensions: ExtensionInfo[]
  downloads: DownloadInfo[]
  find: FindState | null
  peek: PeekState | null
  /** The split views whose panes scroll together now (the "Défilement synchronisé" button of their bar is pressed, and a badge sits on their divider). Absent when none. */
  scrollSyncedSplits?: string[]
  /** The page annotation is on (by default; LUCIUM_ANNOTATE=0 turns it off, from the sources or in a smoke run only): the toolbar shows its button « Annoter » at all times. Absent when off. */
  annotateEnabled?: true
  /** The way Lucium draws was changed since this launch (main/engine/software-drawing.ts): Settings offers « Relancer Lucium ». Absent otherwise. */
  graphicsRestartPending?: true
  /** A build with the module of protected videos (the DRM one): Settings offers its switch, and « Relancer Lucium » once it was turned. Absent otherwise. */
  protectedVideos?: { restartPending?: true }
  /** The machine has one graphics card (main/engine/graphics-cards.ts): « Carte graphique » is not offered. Absent when it has two, or when unknown. */
  singleGraphicsCard?: true
  /** The page annotation runs in this window: the toolbar's button shows it lit. Absent otherwise. */
  annotating?: true
  /** The page on screen is drawn by the PDF viewer (its address does not always say so): the toolbar greys what does nothing there. */
  onPdf?: true
  /** The tab whose login is on offer to the password vault: its address field shows a key while the login is held in memory. Absent when none is. */
  passwordOffer?: string
  /** The battery saver is on (shared/battery-saver.ts): the video behind a space pauses meanwhile. Absent when it is off. */
  batterySaverOn?: true
  /** macOS saves energy (its low power mode, or a low battery: shared/energy.ts): the video behind a space is a still picture. Absent otherwise. */
  energySaving?: true
  /** The video behind a space is held still by itself (shared/video-load-pause.ts): a call is on, or the Mac is loaded. Absent while it plays. */
  videoLoadPause?: VideoPauseReason
  /** The system always shows the scroll bars (macOS: Réglages Système › Apparence, shared/scroll-bars.ts): the lists that hide theirs draw them. Absent otherwise. */
  scrollBarsAlways?: true
  /** The system asks to differentiate without colour (macOS: Réglages Système › Accessibilité, shared/differentiate.ts): states told by a colour gain a shape or a sign. Absent otherwise. */
  differentiate?: true
  /** This build carries a test update channel (a second address sealed into it, main/shell/update-source.ts): Settings › Général offers « Recevoir les versions de test » only then. Absent otherwise. */
  updateTestChannel?: true
  /** This copy has no update path (a Linux copy that is neither an AppImage nor a .deb: shared/platform.ts, `updatesByHand`): Settings › Général says where to download the latest version instead of showing a switch. Absent otherwise. */
  updatesByHand?: true
  /** A package of the Microsoft Store: the Store updates it (main/platform/windows-store.ts). Absent otherwise. */
  updatesByStore?: true
  /** Linux without a keyring: cookies are sealed with a key written in the engine (shared/security-check.ts). */
  cookiesWithoutKeyring?: true
  /** A .deb: the package manager installs the updates, and no copy of the profile is made before one. */
  updatesByPackage?: true
  /** The system-wide shortcut of the mini window is switched on, and another application owns its keys (main/shell/little-shortcut.ts). Absent otherwise. */
  littleShortcutTaken?: true
  /** ⌥⌘M from any application is switched on, and the system refused the keys (main/shell/page-annotate.ts). Absent otherwise. */
  annotateGlobalTaken?: true
  /** Linux under Wayland: a system-wide shortcut the system granted may still never be heard (shared/display-media.ts, `globalShortcutUncertain`). Absent otherwise. */
  globalShortcutUncertain?: true
  sidePanel: SidePanelState | null
  /** The web panel docked beside the page, when there is one (it takes the place of an extension's side panel: one at a time). Absent without one. */
  webPanel?: WebPanelState | null
  /** A short notice at the foot of the sidebar ("Onglet archivé"), with an optional action ("Annuler"). */
  toast: ToastState | null
  platform: string
  /** True in a private window: the UI surfaces of that window look the part, and nothing it shows is kept. */
  private?: boolean
  /** True in a guest window (which is `private` underneath): the interface keeps the private rules but not the private look. */
  guest?: boolean
  /** A private window: the profile whose proxy it follows, when that is not the main one (shared/proxy-mark.ts). */
  routeProfile?: string
  /**
   * The floating sidebar's own surface only: `in` while the panel slides over the page, `out` while it leaves (the surface plays
   * the animation of that phase; absent when it is not shown).
   */
  floating?: 'in' | 'out'
  /** True while the popover of the + is open: the button shows a cross instead of the plus. */
  plusOpen?: boolean
  /** The filter lists of the ad and tracker blocker: installed, updated when, failed how. Absent in a private window. */
  blocking?: BlockingStatus
  /** Safe browsing, while it is on: `unavailable` when a list is missing or damaged, so that nothing is warned about. Absent while it is off. */
  safeLists?: 'ready' | 'unavailable'
  /** The lock, when it is on and has a phrase (absent otherwise: nothing about it reaches the interface). With `appLocked` the state above is a skeleton. */
  lock?: LockView
  /** The windows the command bar can go to by name (the named ones other than this). Only present while windows can be named (a setting). */
  windows?: NamedWindow[]
  /** The name of this window, when it has one. Only present while windows can be named. */
  windowName?: string
  /**
   * The sidebar this window chose for itself (its side, docked or not; window-sidebar.ts): the interface places it with `sidebarPlacement`. Absent when it chose
   * nothing (the setting's side, the full sidebar). `state.settings.sidebarRight` stays the setting, the side of the new windows.
   */
  windowSidebar?: WindowSidebar
  /** « Fenêtre à taille arrondie »: where bands surround a page, in the window's CSS pixels. Absent: nowhere. */
  roundedRooms?: RoundedRoom[]
  /**
   * With windows of their own (`independentWindows`), the tabs each space of `state` holds in every window, which this window does not all list:
   * « Gérer les espaces » counts them (deleting a space closes them all). Absent when the window lists every tab, and while a lock hides some.
   */
  spaceTabs?: Record<string, number>
  /** Tabs another window of the application is dragging right now: this window's list takes a drop of them. Absent when there is no such drag. */
  foreignDrag?: ForeignDrag
  /** The ring at the foot of the sidebar (shared/resources.ts): absent while the function is off, in a private window, before its first reading and while the application is locked. */
  memoryGauge?: MemoryGauge
  /** The run of « Actualiser tous les onglets » under way in this window: its button turns and says how far it is. Absent otherwise. */
  reloadRun?: ReloadRunView
  /**
   * The tabs whose site no longer answers that the run under way (or the last one) found so far: the sheet « Sites qui ne répondent plus », open
   * during the run, adds them as they come. Absent when there are none.
   */
  deadTabs?: DeadTabEntry[]
  /** The tabs « Essayer » loaded again and found answering: the sheet leaves them out. Absent when there are none. */
  deadAnswered?: string[]
}

/** Tabs being dragged out of another window (see `TabDragLedger`): `token` tells one drag from the next. */
export interface ForeignDrag {
  token: number
  tabs: WindowTab[]
}
