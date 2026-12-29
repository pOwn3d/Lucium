// The call mini window (docs/maquettes/mini-fenetre-appel/): the whole page of a tab in a call, lent to a small window that stays above the others,
// under a band that moves the window, brings the tab back or closes (shell/call-window.ts). What may go there, how the menus offer it, where the
// window and the page go, and what its band may ask, as functions of what they read.

import { cleanHostEntries } from './host-entry'
import { t } from './i18n'
import { isSiteExcluded, normalizeSleepHost, SLEEP_HOSTS_MAX } from './sleep'
import type { Rect } from './window-layout'
import { acceleratorMatches, effectiveAccelerator, secondAccelerator, type KeyBindings, type KeyLayout } from './keybindings'
import type { PlatformId } from './platform'

/** The window opens at this size the first time; afterwards, the size it was given last (in this session). */
export const CALL_WINDOW_SIZE = { width: 480, height: 360 } as const
export const CALL_WINDOW_MIN = { width: 360, height: 270 } as const
/** The window keeps this far from the edges of the screen's work area. */
export const CALL_WINDOW_EDGE = 16
/** The band above the page (call-window.css says the same two numbers). */
export const CALL_BAND_HEIGHT = 36
/** The warning about a screen share, under the band: room for its sentence on two lines at the smallest width. */
export const CALL_WARNING_HEIGHT = 44
/** A page that is not in a call: its own sizes (board L04), a taller band (title and site) and, once, the question under the page. */
export const PAGE_WINDOW_SIZE = { width: 420, height: 276 } as const
export const PAGE_WINDOW_MIN = { width: 320, height: 220 } as const
export const PAGE_WINDOW_MAX_WIDTH = 640
export const PAGE_BAND_HEIGHT = 40
export const PAGE_ASK_HEIGHT = 44

export interface CallFacts {
  /** The page was given the camera, the microphone or the screen since its last navigation (`Page.usesCapture`). */
  capturing: boolean
  privateWindow: boolean
  privateTab: boolean
  /** Lucium, or the space of the tab, is locked. */
  locked: boolean
}

/** Whether a tab is offered as a call: never one of a private window or a private tab, never one a lock hides. */
export function offersCall(facts: CallFacts): boolean {
  return facts.capturing && !facts.privateWindow && !facts.privateTab && !facts.locked
}

/**
 * Whether the page of a tab may be put in the mini window by hand or by the list of sites, call or not: a web page, never one of a private window or
 * a private tab, never one a lock hides. Apart from `offersCall`, which stays the rule of the calls (File, « Image dans l'image »).
 */
export function mayGoToMiniWindow(facts: Omit<CallFacts, 'capturing'> & { url: string }): boolean {
  return /^https?:\/\//i.test(facts.url) && !facts.privateWindow && !facts.privateTab && !facts.locked
}

const LOCAL_HOST = /^127\.|^0\.0\.0\.0$|\.(local|localhost)$/

/**
 * The site a typed domain or pasted address stands for in the list of the floating window, or null when the list refuses it: a space, a word without
 * a dot (localhost, an IPv6 address), this machine or a local name, anything that is not a web address (a page of Lucium itself).
 */
export function floatingSiteOf(input: unknown): string | null {
  if (typeof input !== 'string' || /\s/.test(input.trim())) return null
  const host = normalizeSleepHost(input)
  return host !== null && host.includes('.') && !LOCAL_HOST.test(host) ? host : null
}

/** A list of sites of the floating window as it is read again: accepted sites only, each once, the newest kept when it is too long. */
export const cleanMiniWindowSites = (value: unknown): string[] => cleanHostEntries(Array.isArray(value) ? value.slice(-SLEEP_HOSTS_MAX) : value, floatingSiteOf, SLEEP_HOSTS_MAX)

/** What the field of the list does with what was typed: the site to add, or the sentence that says why not. */
export function checkFloatingSite(input: string, sites: readonly string[]): { site: string } | { error: string } {
  const site = floatingSiteOf(input)
  if (!site) return { error: t('floating-site.invalide') }
  if (sites.includes(site)) return { error: t('floating-site.doublon', { site }) }
  const parent = sites.find((entry) => site.endsWith(`.${entry}`))
  if (parent) return { error: t('sleep.ce-site-est-deja-couvert-par-parent', { parent }) }
  if (sites.length >= SLEEP_HOSTS_MAX) return { error: t('site-privacy-settings.la-liste-est-pleine') }
  return { site }
}

/** Whether leaving a tab on this address opens the floating window: the site or one of its subdomains is listed. */
export function leavesToMiniWindow(url: string, sites: readonly string[]): boolean {
  return isSiteExcluded(url, sites)
}

/** The site to ask « Toujours pour ce site ? » about after a page was floated by hand; null when it is listed, was asked already, or cannot be listed. */
export function siteToOffer(url: string, sites: readonly string[], asked: readonly string[]): string | null {
  const site = floatingSiteOf(url)
  return site === null || asked.includes(site) || leavesToMiniWindow(url, sites) ? null : site
}

export interface CallChoice {
  tabId: string
  /** « title — site ». */
  label: string
  /** This call is in the mini window now. */
  out: boolean
}

const LABEL_TITLE_MAX = 60

/** The name of a call in a menu: the title of its tab, cut, and its site; the one that is there when the other is empty. */
export function callLabel(title: string, site: string): string {
  const clean = title.replace(/\s+/g, ' ').trim()
  const short = clean.length > LABEL_TITLE_MAX ? `${clean.slice(0, LABEL_TITLE_MAX - 1)}…` : clean
  return short && site ? `${short} — ${site}` : short || site
}

/** How File offers the calls: nothing without one, an entry that opens it for one, a list by name for several. */
export type CallMenu = { kind: 'none' } | { kind: 'direct'; call: CallChoice } | { kind: 'list'; calls: CallChoice[] }

export function callMenu(calls: readonly CallChoice[]): CallMenu {
  const [first] = calls
  if (!first) return { kind: 'none' }
  return calls.length === 1 ? { kind: 'direct', call: first } : { kind: 'list', calls: [...calls] }
}

const inside = (value: number, start: number, room: number): number => Math.min(Math.max(value, start), start + Math.max(0, room))

/** `area` is where the window goes the first time, at its bottom; `left`: at its left rather than its right. Then where it was last. */
function placed(workArea: Rect, remembered: Rect | null, size: { width: number; height: number }, min: { width: number; height: number }, maxWidth: number, area: Rect, left: boolean): Rect {
  const width = Math.min(Math.max(remembered?.width ?? size.width, min.width), maxWidth, workArea.width)
  const height = Math.min(Math.max(remembered?.height ?? size.height, min.height), workArea.height)
  const corner = left ? area.x + CALL_WINDOW_EDGE : area.x + area.width - width - CALL_WINDOW_EDGE
  return {
    x: inside(remembered?.x ?? corner, workArea.x, workArea.width - width),
    y: inside(remembered?.y ?? area.y + area.height - height - CALL_WINDOW_EDGE, workArea.y, workArea.height - height),
    width,
    height
  }
}

/** Where the window of a call opens: the bottom right of the work area the first time, then where it was last, brought back inside the screen it opens on. */
export function callWindowBounds(workArea: Rect, remembered: Rect | null): Rect {
  return placed(workArea, remembered, CALL_WINDOW_SIZE, CALL_WINDOW_MIN, Number.POSITIVE_INFINITY, workArea, false)
}

/** Where the window of a page opens the first time: a bottom corner of the window of its tab, on the side away from the sidebar (never over it). */
export function pageWindowBounds(workArea: Rect, remembered: Rect | null, window: Rect | null, sidebarRight: boolean): Rect {
  return placed(workArea, remembered, PAGE_WINDOW_SIZE, PAGE_WINDOW_MIN, PAGE_WINDOW_MAX_WIDTH, window ?? workArea, window !== null && sidebarRight)
}

/** The place of the page: under the band, and under the warning while it is shown; above the row under it. Nothing is ever laid over the page. */
export function callPageBounds(width: number, height: number, warning: boolean, controls = false, page = false, ask = false): Rect {
  const top = (page ? PAGE_BAND_HEIGHT : CALL_BAND_HEIGHT) + (warning ? CALL_WARNING_HEIGHT : 0)
  const bottom = (controls ? CALL_CONTROLS_HEIGHT : 0) + (ask ? PAGE_ASK_HEIGHT : 0)
  return { x: 0, y: top, width, height: Math.max(0, height - top - bottom) }
}

/** « Micro », « Caméra », « Raccrocher »: the gestures of a call a site may hand to the browser (Media Session). Sharing the screen has none. */
export type CallControlKind = 'mic' | 'camera' | 'hangup'
export const CALL_ACTION_OF: Readonly<Record<CallControlKind, string>> = { mic: 'togglemicrophone', camera: 'togglecamera', hangup: 'hangup' }

export interface CallControl {
  kind: CallControlKind
  /** The site said the microphone or the camera is cut (`setMicrophoneActive(false)`). */
  on?: boolean
}

/** A call a page is in: its own script holds a live microphone or camera. */
export interface CallSession {
  /** Only the gestures the site registered a handler for. */
  commands: CallControl[]
}

/**
 * The call of a page, read from what its media bridge reports: the names of the handlers it registered, with `live` while a microphone or a camera
 * track is running and `mic:off` / `camera:off` for what the site said is cut. Null without a live track, or when it is not a list of names.
 */
export function parseCallSession(raw: unknown): CallSession | null {
  if (!Array.isArray(raw) || raw.length > 40 || raw.some((name) => typeof name !== 'string' || name.length > 40) || !raw.includes('live')) return null
  const kinds = (Object.keys(CALL_ACTION_OF) as CallControlKind[]).filter((kind) => raw.includes(CALL_ACTION_OF[kind]))
  return { commands: kinds.map((kind) => (kind === 'hangup' ? { kind } : { kind, on: raw.includes(`${kind}:off`) })) }
}

/** The room of the row of the call's commands, under the page. */
export const CALL_CONTROLS_HEIGHT = 60

/** What the band is sent. */
export interface CallWindowState {
  /** The site of the tab (its host). */
  site: string
  /** Lucium granted a screen share and « Compris » was not clicked: this window may be seen in it. */
  warning: boolean
  /** The appearance the space of the tab forces on the band; absent when it follows the application. */
  scheme?: 'light' | 'dark'
  /** When the call of the page started (ms since the epoch); absent when the page holds no live microphone or camera. */
  since?: number
  /** The gestures the site offers. */
  commands?: CallControl[]
  /** The page is not in a call: the band names a page, not a call. */
  page?: true
  /** For a page: the title of its tab, and its sound (the button is there while it plays or is cut). */
  title?: string
  audible?: boolean
  muted?: boolean
  /** For a page: « Toujours pour ce site ? » is asked about this site. */
  ask?: string
}

/** `ready`: the band listens, and asks for the state it shows. */
export type CallWindowCommand =
  | { kind: 'back' }
  | { kind: 'close' }
  | { kind: 'dismiss-warning' }
  | { kind: 'ready' }
  | { kind: 'mute' }
  | { kind: 'always' }
  | { kind: 'no-thanks' }
  | { kind: 'control'; control: CallControlKind }

const COMMANDS: ReadonlySet<unknown> = new Set<Exclude<CallWindowCommand['kind'], 'control'>>(['back', 'close', 'dismiss-warning', 'ready', 'mute', 'always', 'no-thanks'])

/** A message of the band, as the window may act on it, or null: what crosses the channel is checked like anything a renderer sends. */
export function parseCallCommand(raw: unknown): CallWindowCommand | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { kind, control } = raw as { kind?: unknown; control?: unknown }
  if (kind === 'control') return typeof control === 'string' && Object.hasOwn(CALL_ACTION_OF, control) ? { kind, control: control as CallControlKind } : null
  return COMMANDS.has(kind) ? { kind: kind as Exclude<CallWindowCommand['kind'], 'control'> } : null
}

export interface CallKey {
  type: string
  key: string
  code?: string
  meta: boolean
  control: boolean
  shift: boolean
  alt: boolean
}

/**
 * What the shortcut of each command of the menus does when it is pressed in the mini window, the tab of the call being the one selected behind it.
 *  - `close`: the mini window closes. The command closes something: left to the menus, ⌘W would archive the tab and hang up.
 *  - `swallow`: kept from the menus, nothing happens. The command unloads, closes or moves the tab (or every tab, or its data).
 *  - `pass`: left to the menus, the call goes on. `closeWindow` closes the window in front, which is the mini window itself. `lockNow` is there although
 *    the lock ends the call: a shortcut that locks is never held back.
 * Every command is listed, one by one: call-window.test.ts fails on a new one until it is put in a list.
 */
export const CALL_COMMANDS: Readonly<Record<'close' | 'swallow' | 'pass', readonly string[]>> = {
  close: ['closeTab'],
  swallow: [
    'reload', 'hardReload', 'clearSiteCache', 'reloadAll', 'back', 'forward',
    'closeSplitPane', 'resetPinned', 'clearToday', 'readLater', 'asideSpace', 'moveTabNextSpace', 'moveTabPreviousSpace',
    'clearCookies', 'clearCache', 'clearSiteData', 'clearSiteDataNow', 'clearEverything', 'newIdentity'
  ],
  pass: [
    'lockNow', 'closeWindow',
    'newTab', 'newWindow', 'reopenWindow', 'blankWindow', 'privateWindow', 'newPrivateTab', 'guestWindow', 'newLittleArc', 'restoreClosed', 'openLocation', 'openFile',
    'newProfile', 'importData', 'sessions', 'saveSession',
    'savePage', 'savePdfSource', 'saveMarkdown', 'exportMarkdown', 'print', 'captureRegion', 'captureVisible', 'captureFull', 'capturePortrait', 'share',
    'qrCode', 'jsonFormatter', 'watchPage', 'translatePage', 'translateText', 'readLaterList', 'passwords', 'fillPassword', 'favorite', 'bookmarkAdd', 'bookmarkList', 'openAsApp', 'notes', 'newNote',
    'copyUrl', 'copyUrlMarkdown', 'copyUrlQuote', 'find', 'findNext', 'findPrevious', 'findReplace', 'caretBrowsing', 'useSelectionToFind', 'jumpToSelection',
    'toggleSidebar', 'dockSidebar', 'toggleToolbar', 'toggleCompact', 'stop', 'zoomReset', 'zoomIn', 'zoomOut', 'readerMode', 'collapsePinned',
    'addSplit', 'separateSplit', 'expandSplit', 'scrollSync', 'batterySaver',
    'viewSource', 'devTools', 'inspectElement', 'jsConsole', 'networkInspector', 'developerMode', 'fullscreen',
    'nextSpace', 'previousSpace', 'newSpace', 'editTheme', 'renameSpace', 'manageSpaces', ...Array.from({ length: 9 }, (_, i) => `space${i + 1}`),
    'pin', 'tabSearch', 'tabGrid', 'nextTab', 'previousTab', 'recentTab', 'recentTabBack', 'newFolder', 'newLiveFolder', 'revealTab',
    'duplicateTab', 'muteTab', 'toggleFolder', 'toggleTabBranch', 'detachTab', 'moveTabUp', 'moveTabDown', ...Array.from({ length: 9 }, (_, i) => `item${i + 1}`),
    'history', 'archive', 'clearArchive', 'clearHistory',
    'settings', 'downloads', 'nameWindow', 'taskManager', 'shortcutHelp', 'addExtension', 'manageExtensions', 'siteInfo', 'boost', 'cookieManager'
  ]
}

/**
 * The keys the window keeps for itself, on the band and on the page alike. `close`: ⌘W (Ctrl+W elsewhere) and the shortcuts in force of the commands
 * that close. `swallow`: those of the commands that would hang up (`CALL_COMMANDS`). `switch`: F6, from the band to the page and back. Everything
 * else, Escape included, stays the page's.
 */
export function callKey(input: CallKey, platform: string, bindings?: KeyBindings, layout?: KeyLayout): 'close' | 'swallow' | 'switch' | null {
  if (input.type !== 'keyDown') return null
  const command = platform === 'darwin' ? input.meta && !input.control : input.control && !input.meta
  if (command && !input.alt && !input.shift && input.key.toLowerCase() === 'w') return 'close'
  const system = platform as PlatformId
  const press = { code: input.code ?? '', key: input.key, metaKey: input.meta, ctrlKey: input.control, altKey: input.alt, shiftKey: input.shift }
  const runs = (id: string): boolean => [effectiveAccelerator(id, bindings, system), secondAccelerator(id, bindings, system)].some((accelerator) => acceleratorMatches(accelerator, press, layout, system))
  if (CALL_COMMANDS.close.some(runs)) return 'close'
  if (CALL_COMMANDS.swallow.some(runs)) return 'swallow'
  if (layout === undefined && mayHangUp(input, bindings, system)) return 'swallow'
  return input.key === 'F6' && !input.meta && !input.control && !input.alt && !input.shift ? 'switch' : null
}

/**
 * While no window has sent the layout of the keyboard: Shift or Option hides the character of a punctuation or digit key, and its place says another
 * one on a French or German keyboard (« - » is where a US keyboard has « = »), while the menus pair the character. In doubt the press is kept: it holds
 * the modifiers of a command that would hang up, whose shortcut is on such a key.
 */
function mayHangUp(input: CallKey, bindings: KeyBindings | undefined, system: PlatformId): boolean {
  const hidden = (input.shift || input.alt) && (input.key === 'Dead' || (input.key.length === 1 && !/^[a-z]$/i.test(input.key)))
  if (!hidden) return false
  // The same modifiers with any letter in place of the key: what is compared is the modifiers alone.
  const modifiers = { code: 'KeyQ', key: 'q', metaKey: input.meta, ctrlKey: input.control, altKey: input.alt, shiftKey: input.shift }
  return [...CALL_COMMANDS.close, ...CALL_COMMANDS.swallow].some((id) => {
    const parts = effectiveAccelerator(id, bindings, system)?.split('+')
    return parts !== undefined && /^[^a-z]$/i.test(parts.at(-1)!) && acceleratorMatches([...parts.slice(0, -1), 'Q'].join('+'), modifiers, undefined, system)
  })
}

/** Whether the system holds a window above the others: not under Wayland (Electron's `setAlwaysOnTop` does nothing there). */
export function onTopHolds(platform: string, sessionType: string | undefined): boolean {
  return !(platform === 'linux' && sessionType === 'wayland')
}
