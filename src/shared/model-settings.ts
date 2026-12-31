// The settings of the user: every key of `Settings`, with the types and the bounds of their values. The default of each one is in
// model-defaults.ts. Moved out of model.ts as it was; model.ts still exports all of it.

import type { GpuChoice } from './gpu-choice'
import type { ReaderTheme, ReaderThemeRef } from './reader-theme'
import type { Rect } from './window-layout'
import type { Density, Shape } from './density'
import type { ToolbarLayout } from './toolbar-layout'
import type { TabCardActionId } from './tab-card'
import type { CookieChoice } from './cookie-choice'
import type { AccentId } from './accent'
import type { Look } from './appearance'
import type { PdfMargins } from './pdf-source'
import type { AutoplayMode } from './autoplay'
import type { ReadableDefault, ReadableMode } from './readable-mode'
import type { SpellCheckChoice } from './spell-check'
import type { Container, ContainerRule } from './containers'
import type { CustomFilterList } from './custom-filter-lists'
import type { LanguageSetting } from './i18n'
import type { KeyBindings } from './keybindings'
import type { ProfileOverrides } from './profiles'
import type { SiteDataType } from './site-data'
import type { SiteDataAnimation } from './site-data-overlay'
import type { DohMode } from './dns'
import type { ProxySetting } from './proxy'
import type { OllamaConfig } from './ollama'
import type { BarPosition } from './annotate-bar-position'
import type { PanelSizes } from './panel-scale'

/** Search *inside* a site from the command bar: `yt lofi` or `yt` + Tab. `%s` is the URL-encoded query. */
export interface SiteSearch {
  keyword: string
  name: string
  url: string
}

export type PermissionDecision = 'allow' | 'deny'

/** How a tab is put to sleep: its web view is dropped, or kept in memory but frozen. */
export type SleepMode = 'discard' | 'freeze'

/** Which of the two feeds built into a build the updates come from: the stable one, or the one that carries the test versions first (main/shell/update-source.ts). */
export type UpdateChannel = 'stable' | 'test'

/**
 * What the ad and tracker blocker does with a request that goes to the site of the document making it. Standard
 * leaves it alone unless a list rule names the first party; Strict applies the lists to it too.
 */
export type BlockMode = 'standard' | 'strict'

/** When the extensions installed from the Chrome Web Store look for a newer version: only when asked, once a day, or once a week. */
export type FirstRunStep = 'choices' | 'guide' | 'done'
export type WebStoreUpdates = 'manual' | 'daily' | 'weekly'
export const WEB_STORE_UPDATES: readonly WebStoreUpdates[] = ['manual', 'daily', 'weekly']

/** Links opened from other apps whose host matches go to this space. */
export interface LinkRoute {
  host: string
  spaceId: string
}

/** What the import of a Tweak does with its script (see `Settings.boostScriptImport`). */
export type BoostScriptImport = 'ask' | 'never'

/** The protection a profile began with: see `Settings.protectionBaseline`. */
export type ProtectionBaseline = 'standard' | 'renforcee'

export interface Settings {
  /** `%s` is replaced by the URL-encoded query. */
  searchUrlTemplate: string
  /** The search engine of private and guest windows: an address with `%s`, or '' to use `searchUrlTemplate` like the other windows (shared/profiles.ts, `profileSearch`). */
  privateSearchUrlTemplate: string
  siteSearches: SiteSearch[]
  linkRoutes: LinkRoute[]
  /** `mailto:` links open in the web mail service of `mailtoWebHandlerUrl` instead of the system's mail application; off by default (shared/mail-handler.ts). */
  mailtoWebHandler: boolean
  /** The address of that service, an https address with `%s` for the link; '' until the user gives one. */
  mailtoWebHandlerUrl: string
  sidebarVisible: boolean
  sidebarWidth: number
  /** Width of the panel docked beside the page: an extension's side panel, or a web panel. */
  sidePanelWidth: number
  /**
   * The appearance of Lucium itself (the sidebar, the panels, the Settings, every window of the interface): the Mac's, or forced light or dark. The only setting that
   * moves `nativeTheme.themeSource` (shell/appearance.ts). A space whose theme is set to Light or Dark keeps its own in the sidebar.
   */
  interfaceAppearance: 'auto' | 'light' | 'dark'
  /** The accent of the interface (buttons, focus, selection), one of six (shared/accent.ts). « indigo », the default, changes nothing. */
  accentColor: AccentId
  /** The look kept by « Garder mon apparence » (shared/appearance.ts): one, or none. */
  savedLook: Look | null
  /**
   * The appearance asked of the websites: what a page reads of `prefers-color-scheme`, light or dark; automatic leaves the pages with the appearance of Lucium.
   * Only the pages: it never changes the interface (engine/color-scheme.ts). Before this setting had a name of its own it was both appearances at once.
   */
  websiteAppearance: 'auto' | 'light' | 'dark'
  /** Shift-click on a link opens a preview (Glance) rather than a new tab. */
  peekWithShift: boolean
  /** Hours after which an open mini window is closed and archived. 0 never. */
  littleArcArchiveHours: number
  /** The toolbar shows the whole address instead of the site name. */
  fullUrlInToolbar: boolean
  /** « Personnaliser la barre d'outils… »: which buttons of the bar above the page are drawn, and in what order (toolbar-layout.ts). */
  toolbarLayout: ToolbarLayout
  /** The toolbar has a button after Reload that reloads the tabs of every space (also in the View menu and the command bar). Off by default. */
  showReloadAllButton: boolean
  /** "Actualiser tous les onglets" also wakes the tabs that sleep and loads them afresh (off: it offers to, in the notice). */
  reloadAllWakes: boolean
  /** The window can be dragged by the toolbar. */
  dragWindowFromToolbar: boolean
  /** Linux: the bar of menus stays in the window. Off by default: the menus are under the button ☰ and Alt shows the system's bar. */
  showMenuBar: boolean
  /** Windows: the bar of menus stays in the window, centred on its first row. On by default; off, the menus are under the button ☰. */
  windowsMenuBar: boolean
  /** The note under the command bar about suggestions being asked of the search engine was read and closed. */
  suggestionsNoticeSeen: boolean
  /**
   * The welcome sheet was shown on first launch; true marks it as shown so it doesn't reappear. False by default, which a file written before the flag
   * existed also reads as: the sheet opens only on a new profile (no state file at the launch, main/shell/launch-sheets.ts), never on such a file.
   */
  welcomeDone: boolean
  /**
   * The first-launch guide was opened by itself once (main/shell/launch-sheets.ts). It opens only on a new profile, one whose state file did not
   * exist at the launch (store.ts `fresh`): a file that lacks this flag is an existing profile and never sees the guide by itself.
   */
  firstLaunchDone: boolean
  /**
   * What a new profile still has to be asked or shown (main/shell/launch-sheets.ts): 'choices', the two questions that come before any connection they
   * command (protected videos, updates of the extensions); 'guide', the first-launch guide, after a restart the answer asked for. 'done' everywhere else.
   */
  firstRunStep: FirstRunStep
  /**
   * The guide « Vous venez d’Arc ? » (shared/arc-guide.ts) was shown once: it opens by itself when the sheet of an import from Arc is left, until it has been
   * seen (by itself or from Aide › Vous venez d’Arc ?). A memory, not a function: it gates nothing.
   */
  arcGuideSeen: boolean
  /** After an update, a sheet lists what changed, read from the changelog shipped with the application, once per version. Off: nothing is compared or read. */
  whatsNewSheet: boolean
  /**
   * Before Lucium installs an update (not a .deb, installed by the package manager), the data of the profile is copied to a dated folder beside it (shared/profile-copy.ts, main/profile-copy.ts), so
   * that a broken update can be undone. Local, bounded, the newest two kept. Off: nothing is copied.
   */
  profileCopyBeforeUpdate: boolean
  /** The version of the application the last launch ran; '' for a state that has not recorded one yet. */
  lastSeenVersion: string
  /** "Increase contrast" always, whatever the system asks: sets `data-contrast="more"` on every document of the interface. Off: the system decides. */
  forceHighContrast: boolean
  /** "Reduce motion" always: the animations and transitions of the interface stop. Off: the system decides. */
  forceReduceMotion: boolean
  /** "Reduce transparency" always: the floating surfaces are opaque. Off: the system decides. */
  forceReduceTransparency: boolean
  /** A card with the full title and address appears when the pointer rests on a tab. */
  hoverCards: boolean
  /** The card that comes to a pointer resting on a tab (its name and its actions). */
  tabCard: boolean
  /** The picture of the page on that card, when the preview is on. */
  tabCardImage: boolean
  /** The actions of that card, in order (shared/tab-card.ts); « Fermer » is always there and is not listed. */
  tabCardActions: TabCardActionId[]
  /** Sites may ask to share the screen or a window in a call (getDisplayMedia); off, every such request is refused with no question. */
  allowScreenShare: boolean
  /** The card of a tab also gives the memory and processor its page uses (off by default). */
  showTabMemory: boolean
  /** The icon of Lucium shows that pages say they have something unread: how many on macOS and Linux, a dot on Windows (off by default; shared/dock-badge.ts). */
  dockUnreadBadge: boolean
  /** A tab row says what its page is doing: a ring while it loads, "zz" asleep, a snowflake frozen, a speaker button, a red dot on a failed load. Off, the rows keep their plain look. */
  tabStateBadges: boolean
  /** The foot of the sidebar shows a downloading file: a ring with the count, a bubble at the end, "Reprendre / Ignorer" on a failure. Off, the footer holds the plain count. */
  downloadStatusChip: boolean
  /** A favourite shows its name under its icon (tiles 70 x 58). Off by default: the tile holds the icon only and the name is a bubble. */
  favoriteNames: boolean
  /** The foot of the sidebar has a ring of the memory the browser holds; a click opens the heaviest tabs, to put to sleep or close (shared/resources.ts). */
  resourceGauge: boolean
  /** The video behind a space stops by itself while a page holds the camera, the microphone or the screen (a call), or while the Mac is loaded, and plays again when that is over (shared/video-load-pause.ts). On by default. */
  pauseVideoOnLoad: boolean
  /** The bar above the page with back, forward, reload, the address and the extension icons. */
  showToolbar: boolean
  /** The sidebar is at the right of the window and the whole window is mirrored. Off (left) by default. */
  sidebarRight: boolean
  /**
   * No longer asked by anything: the picker offers the picture of a space whatever this says. Kept so that a saved state and the Settings lists that still
   * name it read as before; it gates nothing.
   * @deprecated
   */
  spaceImages: boolean
  /** Sites kept per space and opened beside the page ("Volets web"). Off by default, and nothing about it shows anywhere. */
  webPanels: boolean
  /** Which application icon the Dock shows (see icons.ts). */
  appIcon: string
  /** Ask before ⌘Q. */
  warnBeforeQuitting: boolean
  /** Look for a newer version at launch and once a day when an update feed is configured. macOS and Linux read it; Windows reads `windowsAutoUpdate` instead (shared/platform.ts, `autoUpdateOn`). */
  autoUpdate: boolean
  /**
   * The same look, for Windows alone, and OFF by default for everyone: the first Windows version that reads the signed feed makes no request nobody asked for
   * (AGENTS.md §5). It is a setting of its own, not `autoUpdate`, because every profile of the 1.1.5 carries `autoUpdate: true` without having chosen it: the old
   * switch must not turn the look on. A profile that has `autoUpdate: true` and no such field gets false (the defaults fill it).
   */
  windowsAutoUpdate: boolean
  /**
   * Download the version the look found and install it when Lucium quits, with no click (macOS, Windows, AppImage). Off by default: it downloads by itself
   * (AGENTS.md §5). Means nothing while the look of this system is off (`autoInstallOn`).
   */
  autoInstallUpdates: boolean
  /**
   * The channel the updates come from: `stable` (the default) or `test`, which gets the versions before the stable one does. It only chooses between the two
   * addresses sealed into a build, and means something only for a build that carries a test one: it can never name an address.
   */
  updateChannel: UpdateChannel
  /** Also look for native messaging hosts in the folders Chrome uses (off: only Lucium's own folder). A host found there is started by Lucium. */
  chromeNativeHosts: boolean
  /** The shortcut of the new mini window also works while another application is in front. */
  littleArcShortcut: boolean
  /** Off pauses every Tweak on every site without deleting any (the global switch of the Tweaks). */
  boostsEnabled: boolean
  /**
   * What happens to the script of a Tweak imported from a file or a link: `ask` keeps it, switched off, after a preview that shows it;
   * `never` drops it at import. Either way an imported script does not run until its owner switches it on.
   */
  boostScriptImport: BoostScriptImport
  /**
   * Sharing Tweaks and themes as files and links (Tweak editor menu, command bar, space menu, Settings › Extensions et outils › Plus de réglages). Off hides every entry, makes the shell
   * and the reducer refuse the requests, and leaves nothing running: the feature only acts when a person asks.
   */
  boostSharing: boolean
  /** Pinned tabs show a short title (the site's name) instead of the page title. */
  tidyPinnedTitles: boolean
  /** Where the folders that "Ranger les onglets…" makes stand: above the loose Today tabs (the default) or under them. Remembered from the panel's choice. */
  tidyFoldersPosition: 'top' | 'bottom'
  /** Downloaded files get a cleaner name. */
  tidyDownloads: boolean
  /** Cancel requests to known advertising and tracking networks (third parties only). */
  blockAds: boolean
  /** Alias of `blockAds` that the blocker also reads (an older state file may carry it alone). No row of its own: the switch of `blockAds` writes both. */
  blockTrackers?: boolean
  /** Remove cookie-consent banners: block the consent platforms and hide the banners left in the page. */
  blockCookieBanners: boolean
  /** With `blockCookieBanners`: click the refusal button of a known consent platform for the user; off, the banner is only hidden (shared/cookie-choice.ts). */
  refuseCookieBanners: boolean
  /** The choice for the banners of some sites (host and subdomains), which replaces the general one: set from the site panel, kept per site. */
  cookieBannerSites: Record<string, CookieChoice>
  /** The notice that says a banner was refused for the user was shown: it is shown once. */
  cookieRefusalNoticeSeen: boolean
  /** What « modified » and « Rétablir » compare `refuseCookieBanners` with: « hide » for a profile made before the refusal. Never written by the interface. */
  cookieBannerBaseline: 'refuse' | 'hide'
  /** Hide the elements the filter lists name (ad slots, banners), on top of cancelling their requests. */
  blockCosmetic: boolean
  /** Filter lists the user switched off (ids from filter-lists.ts); the others of a switched-on category are in use. */
  disabledFilterLists: string[]
  /** Days between two checks for newer filter lists. */
  filterUpdateDays: number
  /** Sites (host and subdomains) where nothing is blocked. */
  blockExceptions: string[]
  /** Sites (host and subdomains) whose windows open without a click of the user: the blocked-window notice's « Toujours autoriser sur ce site ». */
  popupExceptions: string[]
  /** How the ad blocker treats the requests a site makes to itself (see BlockMode). */
  blockMode: BlockMode
  /** The mode of some sites (host and subdomains), which replaces `blockMode` for their pages: set from the site panel, kept per site. */
  blockModeSites: Record<string, BlockMode>
  /**
   * The extended rules of the filter lists are applied (needs the ad or cookie blocking on): scriptlets of Lucium's own library, stand-in resources
   * for `$redirect`, `$removeparam` and `$csp`. Off: those rules do nothing, and no script is put into a page for the blocker.
   */
  blockScriptlets: boolean
  /** Fingerprinting protection: noise on what a page reads back from a canvas, WebGL or audio, narrowed `navigator` and WebRTC figures (see fingerprint.ts). */
  reduceFingerprint: boolean
  /** …with the stricter figures (rounded screen, generic graphics card, no list of local fonts). Means nothing while `reduceFingerprint` is off. */
  fingerprintStrict: boolean
  /** The page takes the room of the nearest rounded size under its own, the rest is bands (shared/rounded-window.ts). Off by default, not turned on by the strict mode. */
  roundedWindow: boolean
  /** The same over a page in full screen; only read while `roundedWindow` is on. */
  roundedWindowFullscreen: boolean
  /**
   * …and, with the strict mode, the generic time zone (UTC) and language (en-US), asked of Chromium for each protected document (see
   * engine/generic-locale.ts). Off by default: the sites then show times in UTC and may answer in English. Means nothing while the strict mode is off.
   */
  fingerprintGenericLocale: boolean
  /** Sites (host and subdomains) where the fingerprint protection is left off, because it broke them. */
  fingerprintExceptions: string[]
  /** Third-party cookies are neither sent nor kept (see third-party-cookies.ts). On for a new profile, off for one made before; some sign-ins and embedded services need them, and their site is then excepted. */
  blockThirdPartyCookies: boolean
  /** What « modified » and « Rétablir » compare `blockThirdPartyCookies` with: « accept » for a profile made before it was on by default. Never written by the interface. */
  thirdPartyCookieBaseline: 'block' | 'accept'
  /** Sites (host and subdomains) where third-party cookies are let through, because blocking them broke the site. */
  thirdPartyCookieExceptions: string[]
  /** A link through a tracking redirector (l.facebook.com, google.com/url…) or an AMP viewer opens the address it leads to, locally (see redirect-bypass.ts). Off by default: it changes where a click goes. */
  unwrapRedirects: boolean
  /** Sites (host and subdomains) whose links are left as they are, at either end of the link, because unwrapping them broke the site. */
  unwrapExceptions: string[]
  /** Safe browsing (safe-browsing.ts): a page whose host is on a local list of phishing or malware hosts shows a warning first. On for a new profile, off for one made before; no connection. */
  safeBrowsing: boolean
  /** What « modified » and « Rétablir » compare `safeBrowsing` with: « off » for a profile made before it was on by default. Never written by the interface. */
  safeBrowsingBaseline: 'on' | 'off'
  /** Sites (host and subdomains) where the warning of safe browsing is never shown. */
  safeBrowsingExceptions: string[]
  /** Pings to another site (the `ping=` of a link, `sendBeacon`) are cancelled and counted by the blocker (see ping-block.ts). Off by default. Sites left off: `blockExceptions`. */
  blockPings: boolean
  /** A request to another site carries only the origin of the page as `Referer`, never its path or its query (see privacy.ts). Off by default: some sites check the full address. */
  trimReferer: boolean
  /** « HTTPS seul »: an `http://` page is never opened without a click on « Continuer en HTTP », and there is no fall back by itself (see https-only.ts). Off by default. */
  httpsOnly: boolean
  /** Sites (host and subdomains) that may be opened over `http://` with no warning, because they have no HTTPS. */
  httpsOnlyExceptions: string[]
  /** A typed address one keystroke from a site of the person's history, bookmarks, favourites or pinned tabs stops on a warning page with « Continuer » (see typo-guard.ts). Local only. On by default. */
  typoGuard: boolean
  /** A form with a password about to go to a public `http:` address asks first, and is not sent unless the user says so (see insecure-form.ts). Local only. On by default. */
  warnInsecureForm: boolean
  /** Names shown for profiles, by profile id. The id stays the storage key, so renaming never loses data. */
  profileNames: Record<string, string>
  /** The reading themes the person made for the reader mode (twelve at most; see reader-theme.ts). */
  readerThemes: ReaderTheme[]
  /** The reading theme each profile chose, by profile id (absent: `auto`, light or dark as the system). */
  readerThemeByProfile: Record<string, ReaderThemeRef>
  /** Expose the space theme to web pages as `--arc-palette-*` CSS variables (a page can read it, so it is opt-in). */
  allowThemeToSites: boolean
  /** Shortcut overrides by command id (see keybindings.ts). */
  keyBindings: KeyBindings
  /** Links opened from other apps open in a mini window unless a routing rule picks a space. */
  externalLinksInLittleArc: boolean
  /** Shift-click (or a link to another site, when enabled) opens a preview panel instead of a tab. */
  /** Ask the search engine for suggestions while typing in the command bar. */
  searchSuggestions: boolean
  peekOnExternalLinks: boolean
  /** Leaving a tab that plays a video moves the video to a floating Picture in Picture window. */
  autoPictureInPicture: boolean
  /** Leaving the tab of a call in progress takes its page into the floating window; nothing when `autoPictureInPicture` is off. */
  autoPictureInPictureCalls: boolean
  /**
   * The Picture in Picture button of a site (Twitch, YouTube…) opens Lucium's floating window instead of the system's, whose design is not ours:
   * a live stream there has its own « EN DIRECT », no progress line, no ±10 s. Off: the system's window, as the site asks. On by default.
   */
  sitePictureInPictureInLucium: boolean
  /**
   * The player at the foot of the sidebar for a tab that makes sound while it is not on screen (buttons, track, volume). It needs a script in
   * the main frame of every page; off, no page gets it, no player opens and the tab's volume is the page's own. On by default.
   */
  mediaPlayer: boolean
  /** Hours of inactivity before a Today tab is archived. 0 disables auto-archive. */
  autoArchiveHours: number
  /** Per-profile overrides of the search engine, suggestions, auto-archive delay and download folder (see profiles.ts). */
  profiles: ProfileOverrides
  /** Minutes before a background tab's web view is destroyed to free memory. 0 disables sleeping. */
  sleepAfterMinutes: number
  /**
   * At most this many tabs awake in the background, over every window: beyond it, the sweep puts to sleep the tab left the longest ago before its
   * delay. Protected tabs (sound, download, text not sent, Picture in Picture, "never put to sleep") and one tab per site never put to sleep do not count. 0: no cap.
   */
  sleepAwakeMax: number
  /** Minutes after which a background tab's page is frozen (it runs nothing), before it is freed at the delay. 0: no freezing first. */
  sleepFreezeAfterMinutes: number
  /** What the delay does to a tab: drop its web view (memory freed, the page reloads) or freeze it (memory kept, no CPU, back at once). */
  sleepMode: SleepMode
  /** Sites (host and subdomains) whose tabs the delay never puts to sleep. */
  sleepExcludedHosts: string[]
  /** Every tab of those sites stays awake; off (the default), only the one shown last of each site does, and the others follow the delay. */
  sleepExcludedKeepAll: boolean
  /** Sites whose tab goes to the mini window when it is left (a site covers its subdomains). */
  miniWindowSites: string[]
  /** Sites « Toujours pour ce site ? » was already asked about: it is asked once. */
  miniWindowAsked: string[]
  /** A tab that plays sound is left awake. */
  sleepSkipAudible: boolean
  /** A pinned tab is left awake (off: pinned tabs sleep like the others). */
  sleepSkipPinned: boolean
  /** A notice with a "Réveiller" button each time the delay puts a tab to sleep. */
  sleepNotify: boolean
  /**
   * The launch gives a page to every tab of every space at once (one page, and its memory, per tab). Off (the default), a launch loads
   * the tab each window shows and the tabs the user keeps awake (see `wakesAtLaunch`); every other tab sleeps, with its title and icon, until it is shown.
   */
  loadAllTabsAtLaunch: boolean
  /** Unpacked extensions (folders containing manifest.json), loaded at every launch. */
  extensionPaths: string[]
  /** A page of the Chrome Web Store may install an extension (the install button of the page), after a sheet that lists what it asks for. Nothing reaches Google until the user acts. */
  webStoreInstall: boolean
  /** When the extensions of the store look for newer versions. `manual` (the default) never asks Google by itself. */
  webStoreUpdates: WebStoreUpdates
  /** "Clear this site's data": the types ticked last time (see site-data.ts). */
  siteDataTypes: SiteDataType[]
  /** …whether the subdomains were included. */
  siteDataSubdomains: boolean
  /** …and whether the tab went back to the root of the site afterwards. */
  siteDataReload: boolean
  /** …whether « Inclure HTTP » was ticked by hand: the http origins go too, whatever the page (a page served over http includes them anyway). */
  siteDataHttp: boolean
  /** Réglages › Vie privée et sécurité: whether the panel asks again before it erases (the extension's "ask for confirmation"). */
  siteDataConfirm: boolean
  /** …whether the panel closes at once and the run ends in the background (« Fermeture auto », on by default as in the extension). */
  siteDataAutoClose: boolean
  /** Réglages › Vie privée et sécurité: whether a system notice tells how a run nobody watched went (shortcut, menu, panel closed at once). */
  siteDataNotify: boolean
  /** Réglages › Vie privée et sécurité: the animation drawn on the page while its data is erased (site-data-overlay.ts); none while motion is reduced. */
  siteDataAnimation: SiteDataAnimation
  /** …whether the panel remembers the sites erased last. Off in a new profile: a list of the sites one erased says where one went. Switched off, it empties the list. */
  siteDataKeepRecents: boolean
  /** The sites erased last, newest first, offered for one-click reuse. Never written from a private window (see site-data.ts). */
  siteDataRecents: string[]
  /** Sites (host and subdomains) in Developer Mode (⌃D): their pages reload without the HTTP cache (see developer-mode.ts). */
  developerHosts: string[]
  /** The strip under the page of a local site (shared/local-site.ts): its address and four buttons. */
  localSiteStrip: boolean
  /** Open again at launch the extra windows that were open when the application quit. */
  restoreWindows: boolean
  /** Profiles that have had a page: their storage is expected on disk, so one that is gone is a missing profile (see profile-recovery.ts). */
  usedProfiles: string[]
  /** Ids of deleted profiles whose folders may still be on disk: no new profile takes them, and the next launch removes the folders (profile-retire.ts). */
  retiredProfileIds: string[]
  /** The visited pages are not recorded (what is already in the history stays). A profile can say otherwise: see profiles.ts. */
  historyOff: boolean
  /** Days of history kept: a page last visited longer ago is forgotten, at launch and once a day. 0 (the default) keeps everything, and nothing runs. */
  historyKeepDays: number
  /** Encrypted DNS is set by the user (off: nothing is configured, Chromium's own behaviour stands). */
  dohCustom: boolean
  /** With `dohCustom`: Automatic (encrypted when the provider supports it), Secure (encrypted only; needs a server), or Off. */
  dohMode: DohMode
  /** With `dohCustom`: a provider of the fixed list of dns.ts, `custom` (see `dohCustomUrl`), or `system` (the network's own). */
  dohProvider: string
  /** With the `custom` provider: an `https://` address of a DNS-over-HTTPS server (RFC 8484 template). */
  dohCustomUrl: string
  /** The proxy is set by the user (off: the system's proxy is used and nothing is configured). */
  proxyEnabled: boolean
  /** With `proxyEnabled`: the proxy of every profile that has none of its own. Never holds a login: a proxy that asks for one gets a prompt. */
  proxy: ProxySetting
  /** The "Cookies par site" view and its list of sites to keep (off: no entry in the menus). */
  cookieManager: boolean
  /** Sites (host and subdomains) whose cookies the clean-up of that view never removes. */
  cookieKeepHosts: string[]
  /** Private tabs in a normal window (File › Nouvel onglet privé) are available (off: the action is refused and the entries are not shown). */
  privateTabs: boolean
  /**
   * Tab containers: a tab can be opened in an identity of its own (cookies, storage and permissions apart from the profile's). Off by default,
   * and nothing about it shows anywhere. Turning it off keeps the containers and the tabs in them; it only stops new ones.
   */
  tabContainers: boolean
  /** The containers (see containers.ts). Changed only through the `container/*` actions: the interface may not patch them (ipc-policy.ts). */
  containers: Container[]
  /** The sites that always open in a container. */
  containerRules: ContainerRule[]
  /**
   * Windows with tabs of their own: a window opened after the first shows the pinned tabs and the tabs it opens itself, not the Today tabs of
   * the others (see window-tabs.ts). Off by default, and every window shows the same tabs.
   */
  independentWindows: boolean
  /** Address of the feed "Check for Updates…" reads (a GitHub "latest release" answer); empty until a release page exists. */
  updateFeedUrl: string
  /**
   * A memory of the notice of an update (shared/auto-update.ts): the last version it offered, and how many times it was shown without « Installer ».
   * At UPDATE_NOTICE_MAX_TIMES that version is no longer offered by itself; the menu still finds it. `dropped`: a downloaded update dropped at the
   * quit because the feed had withdrawn it, told at the next launch.
   */
  updateNotices: { version: string; shown: number; dropped?: string; read?: number; waiting?: string }
  /** HTTPS first: a main-frame `http://` navigation is tried over `https://` first, and falls back with a notice (see privacy.ts). On for a new profile; a saved file keeps its own value. */
  httpsUpgrade: boolean
  /** « Ne plus me le dire » on the notice that Lucium draws without the graphics card (main/shell/software-rendering.ts). */
  softwareNoticeMuted: boolean
  /** « Dessiner sans la carte graphique » (main/engine/software-drawing.ts): taken at the next launch. Off; this machine's own, never synchronized. */
  softwareDrawing: boolean
  /** « Vidéos protégées » (main/engine/protected-videos.ts): the Widevine module of the DRM build, taken at the next launch. On; this machine's own, never synchronized. */
  protectedVideos: boolean
  /** « Carte graphique » (shared/gpu-choice.ts): taken at the next launch. « Automatique » asks for nothing; this machine's own, never synchronized. */
  gpuChoice: GpuChoice
  /** Send `Sec-GPC: 1` with every request (Global Privacy Control). */
  sendGpc: boolean
  /** Remove the known tracking parameters (`utm_*`, `fbclid`, `gclid`…) from the addresses a navigation goes to. */
  stripTrackingParams: boolean
  /** Remove those same parameters (the fixed list of privacy.ts) from the addresses copied to the clipboard: Copy URL, the menus, "Copier le lien". Off: the address is copied as it is. */
  stripCopiedLinks: boolean
  /**
   * The protection the profile began with, which the Settings compare the five settings of « Renforcée » with (the « modified » mark, « Rétablir », « Tout
   * rétablir »): « standard » for a profile that existed before « Renforcée » became the default (it keeps the default it had, so nothing marks its
   * protection as changed), « renforcee » for a profile made since. A file that does not name it is an earlier profile's. It is set when the profile is made or
   * its file first read, and never changes after that: not by the interface (ipc-policy.ts), nor by a reset (settings-catalog.ts `KEPT_ON_RESET`).
   */
  protectionBaseline: ProtectionBaseline
  /** Fetch the icon of the favourites and tabs that have none, from the site itself, once, with no cookie (see favicon.ts). On by default. */
  resolveFavicons: boolean
  /** Page zoom kept per site: host name (without "www.") → factor (1.1 = 110 %). A site at 100 % has no entry (see site-zoom.ts). */
  siteZoom: Record<string, number>
  /** Autoplay for the whole browser: `block` is Chromium's policy (sound only after a gesture), `allow` is Electron's own default. Applies to pages made afterwards (see autoplay.ts). */
  autoplayPolicy: AutoplayMode
  /** Edit › Spelling and Grammar › Check Spelling While Typing: `auto` follows the system (on for macOS, off elsewhere), `on` and `off` are the user's choice and last across launches (see spell-check.ts). */
  spellCheck: SpellCheckChoice
  /** Autoplay for one site (host without "www.", its subdomains too): a site not listed follows `autoplayPolicy`. */
  siteAutoplay: Record<string, AutoplayMode>
  /** The language announced to a site (`Accept-Language`), by host (shared/site-language.ts); '' on a subdomain that keeps Lucium's. Empty by default. */
  siteLanguage: Record<string, string>
  /** Sites whose tabs show no unread count and no mark (host without "www.", its subdomains too); the other sites keep them. Kept per site, no global switch (see unread-sites.ts). */
  siteUnreadOff: string[]
  /** The sites whose tabs are muted, as hosts; their subdomains follow (muted-sites.ts). */
  siteMuted: string[]
  /**
   * Deprecated, read by nothing: it was « Un réglage pour chaque site », a switch that turned off the per-site choices of autoplay and their row in the
   * site panel. The choices of the sites always apply now; the key stays so that an older state file loads and keeps it.
   */
  autoplayPerSite: boolean
  /** "Effacer à la fermeture" is on: the data of the listed sites is erased when their last tab closes (and at quit, with `siteDataClearOnQuit`). Off by default; the tab menu and the site panel switch it on with the first site. */
  siteDataClearOnCloseEnabled: boolean
  /** Sites (exact host) whose data is erased when the last tab on them closes (see site-clear.ts). Never written from a private window. */
  siteDataClearOnClose: string[]
  /** …and when the application quits. */
  siteDataClearOnQuit: boolean
  /** With `siteDataClearOnQuit`: at quit, every site goes (cookies and storage of each profile), but the sites of `clearAllKeepHosts`, not only the listed ones. Off by default. */
  siteDataClearOnQuitAll: boolean
  /** Sites (host, subdomains included) that « Tout effacer » and « Nouvelle identité » spare: their cookies and storage stay (see clear-all.ts). Empty by default: everything goes. */
  clearAllKeepHosts: string[]
  /** Sites (exact host) whose pages load without running any script: the JavaScript row of the site panel (see site-javascript.ts). Empty by default, and then nothing runs for it. */
  siteJavascriptOff: string[]
  /** Sites (exact hosts) where the page can no longer cancel copy, paste and the right click (copy-unblock.ts). */
  siteCopyUnblock: string[]
  /** The user's own filter lists can be added and are compiled with the blocker's. Off, none is compiled (their rules stay on disk). */
  customFilterListsEnabled: boolean
  /** The user's own filter lists (a file, or pasted rules); their rules live in the filters folder (see custom-filter-lists.ts). */
  customFilterLists: CustomFilterList[]
  /** Keep a few dated copies of the spaces and tabs in the data folder, to go back to one (see session-backups.ts). Never from a private window. */
  autoBackup: boolean
  /** How many copies are kept; the oldest goes when a new one is made. */
  autoBackupKeep: number
  /** Minutes between two copies (a copy is only made when something changed since the last one). */
  autoBackupMinutes: number
  /** The lock is on (Réglages › Vie privée et sécurité › Verrouillage): the next three settings mean something, and only while a phrase exists (see lock.ts). Off: it costs nothing. */
  lockEnabled: boolean
  /** The whole application asks to be unlocked when it starts and when the Mac wakes up or locks its screen. */
  lockApp: boolean
  /** Ids of the spaces that ask to be unlocked: their tabs are hidden and their pages asleep until then. */
  lockedSpaces: string[]
  /** Touch ID is offered to unlock, where this Mac has it; the phrase stays the way in when it fails. */
  lockTouchId: boolean
  /** A private window left alone for this many minutes (1, 5, 15 or 30; 0 = never) covers itself with the lock screen and asks for the phrase or Touch ID (see private-lock.ts). Needs the lock. */
  lockPrivateIdle: number
  /** A tab that is archived keeps its last pages (up to 20 web addresses) so that reopening it brings its Back list back (see closed-history.ts). Costs memory in the archive: off. */
  reopenHistory: boolean
  // ---- Interface language (see i18n.ts). Off: the interface is French, whatever the system says. ----
  /** The interface is translated: menus, sidebar, toolbar, command bar and settings are shown in `language`. Off by default: the French texts are the originals. */
  interfaceTranslated: boolean
  /** "auto" follows the system's language (French for French, English otherwise); effective only while `interfaceTranslated` is on. */
  language: LanguageSetting
  // ---- Local page translation (see translate-local.ts). Off by default; nothing is fetched except on a click. ----
  /** Page › Traduire cette page…: the text of a page is translated on this computer, with models the user placed or chose to download. */
  translateLocal: boolean
  /** The system's own translation is tried first (macOS); off, the panel goes straight to Bergamot then the glossary. */
  translateSystemEngine: boolean
  /** The language pages are translated into: "auto" is the language of the interface. Otherwise a language code ("fr", "de"). */
  translateTarget: string
  /** The folder the translation models are kept in; empty is Lucium's own folder. Set only through the system's folder box. */
  translateModelsDir: string
  /**
   * « Toujours traduire <langue> » (the toolbar button's popover): the languages whose pages are translated by themselves when they load, into the target
   * language. Language codes, each once (shared/translate-quick.ts `cleanTranslateLanguages`). Never written from a private window or a private tab.
   */
  translateAlways: string[]
  /** « Ne jamais traduire ce site »: the sites never translated by themselves, which wins over `translateAlways`. Host names, as the other lists of sites keep them. */
  translateNeverSites: string[]
  /** A memory: the one-time notice of macOS's translation (Apple may count its use, never the text) was given, the first time macOS translated a page. */
  translateSystemNoticeSeen: boolean
  /** The extension icons that do not fit the toolbar, and the ones unpinned, go to a « menu (see extension-overflow.ts). Off: every icon stays in the bar. */
  extensionOverflow: boolean
  /** Ids of the extensions the user took out of the toolbar (shown in the « menu only). Every other extension is pinned. */
  unpinnedExtensions: string[]
  /** The mini windows and web application windows that offer the button of each extension (shared/extension-places.ts); none until ticked. */
  extensionPlaces: import('./extension-places').ExtensionPlaces
  /** Extensions that declared the permission may read the history and the favourites and erase the data of sites (chrome.history, bookmarks, browsingData). */
  extensionDataApis: boolean
  /**
   * Extensions that declared tabCapture may capture the sound of a tab (never its picture) when the person allowed each one in its details (shared/tab-capture.ts).
   * On by default: an extension is off until the person allows it, so this switch only takes the whole function away.
   */
  extensionTabCapture: boolean
  /** The user-script manager (Settings › Fonctions en option, its scripts on « Scripts importés ») runs the scripts the user turned on, in the pages they match. Off by default: it runs code in pages. */
  userScripts: boolean
  // ---- Keyboard and extensions (see key-ext-settings.ts) ----
  /** Vim-style keys in the pages: scroll, link hints, back and forward, tab changes (see vim-keys.ts). Off by default. */
  vimKeys: boolean
  /** Sites (host and subdomains) where the Vim-style keys are off. */
  vimKeysExcludedHosts: string[]
  /** The tab groups that extensions make (chrome.tabGroups) are shown as folders in the sidebar while they live (see group-folders.ts). Off by default. */
  tabGroupFolders: boolean
  /** The keyword of an extension (chrome.omnibox) typed in the command bar, then a space and some text, runs that extension on Enter (see omnibox.ts). Off by default. */
  omniboxKeywords: boolean
  /** The password manager (see passwords.ts): a local vault, filled on request, offered on a submitted sign-in form. Off by default: it puts a script in the pages and keeps secrets. The vault is a file of its own, never part of this state. */
  passwordManager: boolean
  /** Filling a login asks for a fingerprint first (the keychain's, never `promptTouchID`: shell/password-service.ts). Off by default; it needs Touch ID to be on for the vault. */
  passwordTouchIdOnFill: boolean
  /** Sites (host and subdomains) where Lucium never offers to save a login. A list of sites, empty by default; a login already in the vault still fills. */
  passwordNeverSaveHosts: string[]
  /** The contact details of the vault (shared/contact.ts) may be kept and written into a form on request. Off by default; the details are in the vault, never in this state. */
  passwordContactFill: boolean
  // ---- Web tools (see web-tools.ts): every one is off by default and costs nothing while off ----
  /** Page › Code QR de cette page, and "Code QR de ce lien" in the menu of a link. The code is drawn here, never by a service. */
  qrCode: boolean
  /** Page › Outils › Formateur JSON… : a panel that validates, indents or minifies a pasted JSON text on this computer (see json-format.ts). Nothing is kept or sent. Off by default. */
  jsonFormatter: boolean
  /** A page that is a JSON document (an answer of an API, a `.json` file) is shown as a tree that can be folded, searched and copied (see json-view-engine.ts), laid in the page itself: the address, the history and the raw text stay. Off by default. */
  jsonViewer: boolean
  /** A page that asks for a file is answered with a sheet of the last downloads and captures (main/shell/file-offer.ts). Off by default. */
  offerRecentFiles: boolean
  /** A click of the middle button on a page (not on a link or a field) starts autoscroll. */
  autoScroll: boolean
  /** The split view's menu offers to scroll its panes together. */
  scrollSync: boolean
  /** A tab comes back to where its page was scrolled after a relaunch or a sleep (see scroll-memory.ts): one number per tab, kept in a small file, never the page. Off by default. */
  rememberScroll: boolean
  /**
   * Work views (work-views.ts): their tiles after the favourites, their entries in the menus and the command bar, the actions `view/*`. Off, all of
   * that is gone and every `view/*` action changes nothing; the views saved stay in the file.
   */
  workViewsEnabled: boolean
  /**
   * Focus mode (focus-mode.ts): the sites of `focusSites` (host and subdomains) stay closed, in the main frame of a page, while a timer runs
   * (`focusUntil`) or the weekly slot is on (`focusScheduleOn`, `focusDays`, `focusFrom`, `focusTo`). Off, nothing is filtered.
   */
  focusMode: boolean
  focusSites: string[]
  /** The weekly slot is on. */
  focusScheduleOn: boolean
  /** Days of the slot, 0 (Sunday) to 6. */
  focusDays: number[]
  /** The slot starts and ends at these minutes since midnight (local time); an end before the start runs over midnight. */
  focusFrom: number
  focusTo: number
  /** The length of the timer « Démarrer » starts, in minutes. */
  focusMinutes: number
  /** When the timer ends (ms since the epoch); 0: no timer runs. Written by the Settings and by the block page only. */
  focusUntil: number
  /** Until when the user paused focus from the block page (ms since the epoch); 0: not paused. */
  focusSnoozeUntil: number
  /** Hold the right button and move to go back, forward, open or reload (see gestures.ts). */
  mouseGestures: boolean
  /** Sites (host and subdomains) where the gestures are off. */
  mouseGestureExcludedHosts: string[]
  /** The pill « Fenêtre flottante » over a video under the pointer (shared/video-pill.ts). */
  videoPill: boolean
  /** The sites where the person hid it. */
  videoPillHiddenSites: string[]
  /** A movable cursor in the text of the pages, steered with the keyboard (F7). Chromium's caret browsing; applies at once. */
  caretBrowsing: boolean
  /** The shortest stroke of a gesture, in pixels (see `cleanGestureStep`). */
  mouseGestureStep: number
  /** The shapes bound to something else than their action of origin (see gestures.ts). */
  mouseGestureActions: Record<string, import('./gestures').GestureChoice>
  /** Full-text search in the pages visited: the text of each page read is kept in a local index, per profile (see page-index.ts). Off by default; off, the index is erased. */
  pageContentIndex: boolean
  /** Sites whose pages the full-text index never keeps (hosts; their subdomains with them). Empty at first. */
  pageIndexExcludedHosts: string[]
  /** Spaces (ids) whose pages the full-text index never keeps. */
  pageIndexOffSpaces: string[]
  /** Page › Surveiller cette page: the pages are fetched again now and then, and a system notice tells of a change (see page-watch.ts). */
  pageWatch: boolean
  /** The pages being watched, at most `PAGE_WATCH_MAX`. Never written from a private window. */
  pageWatches: PageWatch[]
  /** The reader's "Lire à voix haute" buttons and the "Lire la sélection" entry of the page menu (the system's voices). */
  readAloud: boolean
  /** Less activity in the background when the battery is low, or when asked (see battery-saver.ts). */
  batterySaver: boolean
  /** While the battery saver is on, the video behind a space gives way to its still picture. Off, the video keeps playing. */
  saverStillVideo: boolean
  /** The downloads popover gets a pause / resume button, and an interrupted download that can go on has a resume one. */
  downloadPause: boolean
  /**
   * A download in progress can go on after Lucium is restarted: its address (often with a token) and the path of its partial file are
   * written to a private file of the data folder (see download-resume.ts). Never for a private window or tab.
   */
  downloadResume: boolean
  /** Ask where each file is saved (the system's save box), instead of putting it in the downloads folder at once. */
  downloadAskWhere: boolean
  /** Ask before a file that can run (a program, a script, a disk image…) is saved, and save nothing when the user says no (see download-warning.ts). On by default. */
  warnExecutableDownload: boolean
  /** "Ouvrir avec…" on a downloaded file: the application chosen is remembered for that type of file and used by "Ouvrir" (see open-with.ts). */
  openWithMemory: boolean
  /** The applications remembered by type of file (extension → path of an `.app`). Only the main process adds to it; the interface can take from it. */
  openWithApps: Record<string, string>
  /** Links get "Ouvrir sans l’enregistrer": the file goes to a temporary folder of the application, is opened, and is removed when the application quits. */
  openUnsaved: boolean
  /** Page › "Enregistrer en PDF avec l’adresse…": a PDF of the page with its address and the date in the footer of every page. */
  pdfWithSource: boolean
  /** The margins and the page backgrounds of that PDF (shared/pdf-source.ts). */
  pdfMargins: PdfMargins
  pdfBackground: boolean
  /** The read-later list can be arranged in named folders. Off: the list is flat as before (pages keep their folder, which is just not shown). */
  useReadLaterFolders: boolean
  /** « Lire plus tard » also keeps the text of the page on this computer, to read it without a network (shared/offline-copy.ts). */
  readLaterOfflineCopy: boolean
  /** The readable mode of every site that has no choice of its own: Original (nothing happens, the default), Dark, Light, or Auto (Dark while the interface is dark, Original otherwise). See readable-mode.ts. */
  readableMode: ReadableDefault
  /** The readable mode of a site (host and subdomains), over the default; the nearest domain wins. A file from before holds the forced dark mode's switch, option and exceptions instead: `migrateSettings` (sidebar-state.ts) carries them over. */
  siteReadableMode: Record<string, ReadableMode>
  /** The toolbar's button « Contraste de la page », before the site control center: the mode of the site on screen, and a menu to change it. On by default. Only for a web page that is not a PDF, never in a private tab or window. */
  readableToolbarButton: boolean
  /** Material of the window behind the interface (macOS vibrancy). 'none' is an opaque window. */
  windowVibrancy: WindowVibrancy
  /** How opaque the window background (the space colours) is, in percent; below 100 only shows with a vibrancy material behind it. */
  sidebarOpacity: number
  /** Thickness in px of the border of the window around the page (10 by default). 0 puts the page against the window's edge. */
  windowBorder: number
  /** A hairline around the page card, in the border of the window. Off by default. */
  cardOutline: boolean
  /** Back on the first page of a tab opened from a link closes it and returns to the tab it came from. Off: no origin is remembered. */
  backClosesOpenedTab: boolean
  /** ⌃Tab goes through the tabs in the order they were used, with a panel of pictures while ⌃ is held. Off: ⌃Tab is left to the page. */
  tabCycleRecent: boolean
  /** Two fingers across the list of tabs (a horizontal swipe of the trackpad) go to the space before or after, one per gesture (see space-swipe.ts). Off: the wheel only scrolls the list. */
  spaceSwipe: boolean
  /** macOS: a page in full screen goes to a window of its own in a Space of its own, the browser window stays (shared/video-space.ts). Absent or off: as before. */
  fullscreenOwnSpace: boolean
  /** A tab dragged from the sidebar onto the page shows where the split view would put it. Off: dragging over the page does nothing. */
  dragToSplit: boolean
  /** Ask before closing a window that shows several tabs (never the last window: closing it already is quitting). Off by default. */
  /** macOS: a click on the Dock icon or switching to Lucium (⌘⇥) brings every window of Lucium forward (main.ts followDockClicks). On by default; off, only the last used window comes back. */
  raiseAllWindows: boolean
  warnBeforeClosingWindow: boolean
  /** ⌘-click and middle-click on a link open its tab in the background. Off: the new tab comes to the front. */
  modifiedClickBackground: boolean
  /** A link that opens a tab by itself (`target="_blank"`) opens it in the background. Off by default: the tab comes to the front. */
  blankLinkBackground: boolean
  /**
   * Mode compact: one command (View menu, command bar, a shortcut to choose) hides the sidebar and the toolbar together; the sidebar comes back
   * when the pointer touches the window's edge, and then shows the page's address in place of the tab on screen. Off: none of that exists and
   * the sidebar and the toolbar keep their usual place. This is the switch of the function; whether the window is compact is read from the two settings it hides (see compact.ts).
   */
  compactMode: boolean
  /**
   * Tab tree: a tab opened from a link hangs under the tab it came from, indented, and a branch folds away. Off by default: the sidebar is flat.
   * Turning it off flattens the tree (the order of the rows stays as it is).
   */
  tabTree: boolean
  /** A small "125 %" mark in the toolbar while the page is not at 100 %; a click puts it back. Nothing is drawn at 100 %. */
  showZoomIndicator: boolean
  /** Windows can be given a name (Window menu, command bar). Off by default: no entry, no name shown, the Window menu is the system's own. */
  nameWindows: boolean
  /** Size of the interface (sidebar, toolbar, panels) in percent, 100 to 200; the page keeps its own zoom. 100 is the default size and does nothing. */
  uiScale: number
  /** Density and shape of the interface (shared/density.ts). The defaults change nothing. */
  density: Density
  shape: Shape
  /**
   * The smallest size, in CSS pixels, the text of a page is drawn at (Chromium's `minimumFontSize`); 0 is off and changes nothing. A web preference is fixed
   * when a page is made: a new value reaches the tabs opened after it (shared/min-font-size.ts).
   */
  minimumFontSize: number
  /** The system font imposed on every page (shared/page-font.ts, an id of the grid of the Tweaks); '' is off. */
  pageFont: string
  /** The sites that keep their own fonts while `pageFont` is set. */
  pageFontExceptions: string[]
  /**
   * The size of the panels that open over a window and of the windows of their own (Settings › Apparence › Taille des fenêtres et des panneaux), by screen
   * (shared/panel-scale.ts: a screen is known by its name, size and density, not by the id the system gives it). A screen with no entry is « Automatique »:
   * its size is worked out from the size of the screen. `{}` by default; the choices of the screens that are not connected stay until they are removed.
   */
  panelSizes: PanelSizes
  /**
   * Deprecated: the level of the Settings window (« Essentiel » / « Tous les réglages »), which is gone: every page shows its main rows and folds the
   * rest in one « Plus de réglages » that names what it holds (shared/settings-placement.ts). Nothing reads it any more; the key stays so that a state
   * file that holds it loads, and keeps what it says.
   */
  showAdvancedSettings: boolean
  // ---- Search (the command bar and the find bar): see suggestions in shared/command-bar.ts, bangs.ts, opensearch.ts, regex-find.ts, calc.ts ----
  /** The sources of the command bar's proposals (all on by default): pages of the history, open tabs, the archive, pages kept to be read later. The engine's own suggestions are `searchSuggestions`. */
  suggestHistory: boolean
  suggestTabs: boolean
  suggestArchive: boolean
  suggestReadLater: boolean
  /**
   * The command bar opened for a new tab (⌘T) goes to the open tab that answers what was typed, instead of opening a new
   * tab with it. Off: Enter opens a new tab with what was typed, and the open tabs stay in the list below (arrows or click). The bar that edits the
   * current tab's address (⌘L) always offers the switch first.
   */
  goToOpenTab: boolean
  /** "!w foo" (or "foo !w") searches the site of a keyword: the user's site searches first, then the fixed list of shared/bangs.ts. */
  searchBangs: boolean
  /** A page that declares an OpenSearch engine in its own document is offered once, as a notice with a button; nothing is added without that click. Off by default. */
  searchDiscovery: boolean
  /** The sites that were offered their search already (host names, newest last, at most `SEARCH_DISCOVERY_SEEN_MAX`): one notice per site. */
  searchDiscoverySeen: string[]
  /** A typed calculation gives its answer at the top of the command bar (Enter copies it). */
  commandBarCalc: boolean
  /** How large the command bar's card is: its width, the height of its list and the column of the preview all follow (`s` smaller, `m` as it always was, `l` and `xl` larger; never beyond the window). */
  commandBarSize: CommandBarSize
  /** The shape of that card at that size: `balanced` as it always was, `wide` (wider, a shorter list) or `tall` (a little narrower, a longer list). */
  commandBarShape: CommandBarShape
  /** The width of the command bar's card as a share of the window (`COMMAND_BAR_WIDTH_PERCENT_MIN` to `_MAX`, in steps of `_STEP`); text and rows follow it. `0` (never chosen: the file has none) leaves the size above in charge; a share takes over from it. */
  commandBarWidthPercent: number
  /** ⌘⇧A: the command bar in "Onglets" mode, over the tabs of every space, with filters and the closing of duplicates. */
  tabSearch: boolean
  /** The overview of the open tabs as a grid of thumbnails, with a search, the closing and the moving of a tab (⌘⇧O). Off by default; the side column is not changed. */
  tabGrid: boolean
  /** ⌘/: the sheet that lists the shortcuts by context, with a search and the ones the user changed marked. */
  shortcutHelp: boolean
  /** The find bar gets a ".*" button that reads the text as a regular expression. Off by default. */
  findRegex: boolean
  /** ⌥⌘-clic on a link opens it in a mini window (Settings › Navigation › Plus de réglages; shared/little-modifier.ts). Off by default. */
  littleArcModifier: boolean
  /**
   * A plain click on a link that would open a new tab on another site (`target="_blank"`) opens it in a mini window instead
   * (shared/little-modifier.ts `newTabLinkOpensLittle`). On by default; off brings back the tab, with ⌥⌘-clic (`littleArcModifier`) for a mini window.
   */
  littleArcNewTabLinks: boolean
  /** A finished download of a mini window raises a bubble with its actions above the tray for a few seconds. Off by default. */
  littleDownloadBubble: boolean
  /** File › Nouvelle fenêtre invité: a window with a session in memory, no history, no extension and none of the other profiles' content. Off by default. */
  guestProfile: boolean
  // ---- Web hardware (shared/web-hardware.ts, main/engine/web-hardware.ts) ----
  /** WebHID, WebUSB and Web Serial: a site may ask, after a click, to use a device the user picks in a list that names the site. Off: every request is refused and nothing is installed. */
  webHardware: boolean
  // ---- Capture and automation: see shared/annotate.ts, shared/automation-url.ts ----
  /** A capture opens a sheet to draw on (line, arrow, rectangle, text, mosaic) before it is copied, saved or shared. Off by default: a capture is saved and copied at once, as before. */
  annotateCapture: boolean
  /**
   * ⌥⌘M starts and stops the annotation of the page from any application, as a system-wide shortcut (main/shell/page-annotate.ts). Off by
   * default: ⌥⌘M is then the shortcut of Page › Annoter cette page, heard only while Lucium is in front, and no other
   * application loses it.
   */
  annotateGlobalShortcut: boolean
  /**
   * ⌥⌘P switches between drawing and passing the clicks while a window is shared, from any application (main/shell/window-share.ts). On by default, as
   * before the setting; held only during a share. The switch of the share's command window writes the same setting.
   */
  shareModeShortcut: boolean
  /**
   * Where the command bar of the page annotation stands: against an edge of the window (the left one by default), or floating where it was dropped, its
   * coordinates counted from the corner of the window. The grip of the bar drags it and its menu « Position de la barre » sets it; it is remembered across
   * uses and restarts. Not a feature: the annotation is on whatever this says. Cleaned on load (shared/annotate-bar-position.ts).
   */
  annotateBar: BarPosition
  /**
   * The first-use hint of the annotation bar (« Astuce : glissez la poignée pour placer la barre où vous voulez ») was dismissed: it is shown the first time the bar
   * opens, once. A memory, not a function: it gates nothing.
   */
  annotateBarHintSeen: boolean
  /** The first hiding of the sidebar from its key said how to bring it back (⌘S saves the page everywhere else). */
  sidebarKeyNoticeSeen: boolean
  /** The empty strip that says what a favourite is was closed: it does not come back. */
  favoritesHintSeen: boolean
  /** The first pass of the automatic archive said where the tabs went (shell/browser-sleep.ts): shown once. */
  archiveNoticeSeen: boolean
  /**
   * The place and the size the floating video window had last, written at the end of a move or of a resize and read after a restart; null before the
   * first one. A memory, not a function. Cleaned on load (shared/floating-video-place.ts).
   */
  floatingVideoPlace: Rect | null
  /**
   * The tip of the day of « Découvrir Lucium » (shared/discover-tips.ts): one function to discover, the next one each day. On by default for someone who is
   * discovering Lucium; the card has a one-click « Ne plus afficher » and the page a box that turns it back on. Off: no tip is drawn. Nothing is counted or sent.
   */
  discoverTip: boolean
  /** The day (`YYYY-MM-DD`, local) the tip was put away by « Compris » or « Essayer »: it is not drawn again the same day. '' before the first time. */
  discoverTipDay: string
  /** The ticked steps of the path « Parcours de découverte » (ids of `DISCOVER_PATH_STEPS`, in the order of the path). « Recommencer » empties it. */
  discoverPath: string[]
  /** The marks of « Découvrir Lucium » and its discovery notebook (shared/discover-marks.ts). Off by default: nothing is noted and nothing is shown. */
  discoverMarks: boolean
  /** The cards tried (`id`) or known (`id:known`), each once, in the order of the catalogue. Never a date; never synced. « Oublier mes repères » empties it. */
  discoverSeen: string[]
  /**
   * The marks of an annotated page fade out and are cleared after `annotateAutoClearSeconds` without activity on it (a mark drawn, a press on the
   * layer, a tool, a colour, an undo…), as « Page » clears them: ⌘Z brings them back. Off by default; the timer button of the annotation bar and the
   * Settings change it (shared/annotate-auto-clear.ts). The clock runs in the layer of each page, only while it has marks.
   */
  annotateAutoClear: boolean
  /** The delay of the automatic clearing, in seconds: one of 3, 5, 10, 20, 30 (cleaned on load). Kept while the clearing is off. */
  annotateAutoClearSeconds: number
  /**
   * The keys of one letter of the page annotation (a tool: P, H, R, D, O, A, L, K, Q, in French P, H, R, L, O, F, T, K, Q; E clears the page, X clears every page) act while the annotation is in
   * draw mode. On by default, as they always did; off, the bar names none and the page keeps the letters (⌘Z, ⌥⌘⌫, ⇧⌥⌘⌫ and Escape stay, and every button).
   */
  annotateLetterKeys: boolean
  /** The system may hand the application `lucium://` (or `lucium://`) `open`, `new-tab` and `search` addresses (AppleScript, Shortcuts, Terminal). Off by default: any application or script could send them. */
  urlAutomation: boolean
  /** Sites not visited for this many days lose the answers remembered for them (camera, position, notifications…); 0, the default, forgets nothing (unused-permissions.ts). */
  forgetUnusedPermissionsDays: number
  /** "Me le rappeler…": a tab leaves its column and comes back at a chosen time, with a local notification. Costs one timer while a reminder is pending. */
  tabReminders: boolean
  // ---- The library (shared/bookmarks.ts, live-folders.ts, web-apps.ts): each is off by default and costs nothing while off ----
  /** The bookmark library: a panel with search and tags, "Ajouter aux signets", import and export of a bookmarks file. The favourites and the pinned tabs are not touched. */
  bookmarkManager: boolean
  /** Tabs and bookmarks can be found from Spotlight (macOS; shared/spotlight.ts says what is indexed). Off: the index is empty. */
  spotlightIndex: boolean
  /** With `spotlightIndex`, the visit history is indexed too. */
  spotlightHistory: boolean
  /** Live folders: a folder of the sidebar that fills itself with the latest items of a feed (RSS, Atom) or of a public GitHub repository. Reaches the network only for the folders the user made. */
  liveFolders: boolean
  /** "Ouvrir comme application": a site in a window of its own, without the sidebar, with the icon and the name of the site and the session of the space it came from. */
  webAppWindows: boolean
  /**
   * The window of document Picture-in-Picture (`documentPictureInPicture.requestWindow()`, the floating window of a call), which the engine does not
   * show by itself: the engine takes it over (main/engine/document-pip-windows.ts). Off by default.
   */
  documentPictureInPicture: boolean
  /** Quick notes: short texts kept on this Mac in notes.json (main/notes-store.ts), tied to a space or a page, never in a private window. On by default; off, the file is not read. */
  notes: boolean
  /** The toolbar's button « Toutes les notes », the one button of the notes there (a new note is made from the panel, Page › Outils › Nouvelle note, ⌥⌘E): the panel on « Toutes », in one click (Page › Outils › Notes, ⇧⌘E, opens it on the page's notes when it has some). An option of `notes` (no button while they are off, nor in a private window). On by default. */
  notesListButton: boolean
  /** A notice when a page of a site that has notes opens (notes tied to the site, never in a private window). An option of `notes`. On by default. */
  notesSiteReminder: boolean
  /** The local model of the page summary: Ollama, at an address of this Mac only (shared/ollama.ts). */
  ollamaConfig: OllamaConfig
  /**
   * The page summary is offered at all: a switch of its own. Off by default, and even on, the menus offer it only once
   * Ollama is on at an address of this Mac (shared/ollama.ts `summaryAvailable`).
   */
  aiSummary: boolean
}

/** A page watched for changes: which page, how often, and what was seen last. */
export interface PageWatch {
  id: string
  /** The address, http or https. */
  url: string
  title: string
  /** The profile whose session loads the page (its logins carry over). */
  profileId: string
  /** CSS selector of the zone to watch; absent = the visible text of the whole page. */
  selector?: string
  /** Minutes between two looks, 5 or more. */
  minutes: number
  /** Fingerprint of the text seen at the last look. */
  hash?: string
  checkedAt?: number
  changedAt?: number
  /** What went wrong at the last look (the list says so); absent when it went well. */
  failure?: string
}

/** Materials of the window's background (a subset of Electron's `vibrancy` values that make sense behind a sidebar). */
export type WindowVibrancy = 'none' | 'sidebar' | 'under-window' | 'hud'
export const WINDOW_VIBRANCIES: readonly WindowVibrancy[] = ['none', 'sidebar', 'under-window', 'hud']
/** Handoff § 18.2: below 85 % the text contrast depends too much on the desktop behind the window. */
export const SIDEBAR_OPACITY_MIN = 85
export const SIDEBAR_OPACITY_DEFAULT = 100
export const WINDOW_BORDER_MAX = 20
/** The border around the page card: the page is inset 10 px from the window's edges. */
export const WINDOW_BORDER_DEFAULT = 10

/** The sizes of the command bar's card, from the smallest (`m` is the size the card always had) and the shapes it can take at a size (see `barBox`, shared/command-bar.ts). */
export type CommandBarSize = 's' | 'm' | 'l' | 'xl'
export const COMMAND_BAR_SIZES: readonly CommandBarSize[] = ['s', 'm', 'l', 'xl']
export type CommandBarShape = 'balanced' | 'wide' | 'tall'
export const COMMAND_BAR_SHAPES: readonly CommandBarShape[] = ['balanced', 'wide', 'tall']
/** What a profile that never chose gets, and what a damaged value gives back: the card the bar always had. */
export const COMMAND_BAR_SIZE_DEFAULT: CommandBarSize = 'm'
export const COMMAND_BAR_SHAPE_DEFAULT: CommandBarShape = 'balanced'
/** The range of the width of the card as a share of the window, and the step of its slider. */
export const COMMAND_BAR_WIDTH_PERCENT_MIN = 20
export const COMMAND_BAR_WIDTH_PERCENT_MAX = 90
export const COMMAND_BAR_WIDTH_PERCENT_STEP = 5

/** The share of the window a saved or received value stands for: a whole step of the slider (20 to 90, by 5), or `null` (nothing chosen: the size in charge). */
export function cleanBarWidthPercent(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  if (value < COMMAND_BAR_WIDTH_PERCENT_MIN || value > COMMAND_BAR_WIDTH_PERCENT_MAX) return null
  return (value - COMMAND_BAR_WIDTH_PERCENT_MIN) % COMMAND_BAR_WIDTH_PERCENT_STEP === 0 ? value : null
}

/** Sites remembered as already offered their search; the oldest are forgotten first. */
export const SEARCH_DISCOVERY_SEEN_MAX = 200
