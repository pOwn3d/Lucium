// Sharing the screen or a window in a video call (`navigator.mediaDevices.getDisplayMedia`), as pure rules. The engine applies them
// (main/engine/display-media.ts). The picker is Lucium's own on every system: the picker of the operating system (macOS 15 and later) is
// never asked for, it crashes the application in Electron 45. These are its rules: who may ask, and what the answer carries.

import { t } from './i18n'

/** What can be shared: one tab of Lucium, one window, or a whole display. In this order: the one that shows the least comes first. */
export const SHARE_KINDS = ['tab', 'window', 'screen'] as const
export type ShareKind = (typeof SHARE_KINDS)[number]

/** A source as `desktopCapturer` names it: `screen:<n>:0` or `window:<n>:<n>`. The name is the window's title, written by another application. `displayId` is the display of a screen (`Display.id`, as text), '' when the system gives none. */
export interface ShareSource {
  id: string
  name: string
  displayId?: string
}

/** A display of the machine, as `screen.getAllDisplays()` names it: its name and its size in points. */
export interface ShareDisplay {
  id: string
  label: string
  width: number
  height: number
}

/** A line of the picker: what the user reads, and the source it stands for. `detail`: the size of a display, the site of a tab. `own`: the window of the page that asks. */
export interface ShareChoice {
  id: string
  kind: ShareKind
  label: string
  detail?: string
  own?: boolean
  /** The icon of the site, for a tab. */
  icon?: string
}

/** A tab of the space of the asking page that can be shared: its page is loaded. `own`: the tab of the page that asks. */
export interface ShareTab {
  id: string
  title: string
  /** The host of its page. */
  site?: string
  icon?: string
  own?: boolean
}

/** What of a tab decides whether it can be offered. */
export interface ShareableTab {
  id: string
  spaceId: string
  url: string
  title: string
  customTitle?: string
  faviconUrl?: string
  private?: boolean
  lastActiveAt?: number
}

/** The most tabs offered: the most recently used ones. */
export const SHARE_TABS_MAX = 30

/**
 * The tabs a page may be offered: the web pages of its own space that are loaded (a sleeping tab has nothing to capture), the most recently used
 * first, the tab of the page last and marked. None for a private tab or for a page that is not a tab: private pages are never shared.
 */
export function shareableTabs(tabs: readonly ShareableTab[], askingId: string, live: (id: string) => boolean): ShareTab[] {
  const asking = tabs.find((tab) => tab.id === askingId)
  if (!asking || asking.private === true) return []
  const offered = tabs
    .filter((tab) => tab.spaceId === asking.spaceId && tab.private !== true && /^https?:\/\//i.test(tab.url) && live(tab.id))
    .sort((a, b) => (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0))
  const own = offered.find((tab) => tab.id === askingId)
  const others = offered.filter((tab) => tab.id !== askingId).slice(0, SHARE_TABS_MAX)
  return [...others, ...(own ? [own] : [])].map((tab) => ({
    id: tab.id,
    title: tab.customTitle || tab.title || tab.url,
    site: shareSiteOf(tab.url),
    ...(tab.faviconUrl ? { icon: tab.faviconUrl } : {}),
    ...(tab.id === askingId ? { own: true } : {})
  }))
}

/** What the picker leaves out or puts apart. `excluded`: the native numbers of the windows that are never offered (the private windows of Lucium). `ownId`: the source id of the window of the page that asks. */
export interface ShareContext {
  displays?: readonly ShareDisplay[]
  excluded?: ReadonlySet<string>
  ownId?: string | null
  /** The tabs that can be shared (`shareableTabs`), and the name of their space. */
  tabs?: readonly ShareTab[]
  space?: string
}

/** Only the windows in front are listed: a desktop can hold hundreds, and a menu is not a list one scrolls. */
export const SHARE_WINDOWS_MAX = 30
/** A window title can be as long as a document name. */
export const SHARE_LABEL_MAX = 70

const SOURCE_ID = /^(screen|window):\d{1,10}:\d{1,10}$/
const CONTROL = /\p{Cc}/gu

const DISPLAY_LABEL_MAX = 60

/** A title or a name written by another application: control characters become spaces, a long one is cut. */
function cleanLabel(raw: unknown, max: number): string {
  const text = String(raw ?? '').replace(CONTROL, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** The native number of a window in a source id (`window:<n>:<n>`), null for a screen or a shape the system does not make. */
function windowNumber(id: string): string | null {
  return /^window:(\d{1,10}):\d{1,10}$/.exec(id)?.[1] ?? null
}

/**
 * The lines of the picker: the displays first (named as the system names them, "Écran entier" when there is only one and it has no name), then the
 * windows in the order the system gives them (front first), without the ones that have no title (the system gives none for a window it will not name),
 * without the private windows of Lucium, and with long titles cut. The window of the page that asks comes last, marked, even when it is not among
 * the first ones: sharing it is allowed, it is only not what is offered first. A source whose id is not one of the two shapes is not offered:
 * what the user picks is what the page gets.
 */
export function shareChoices(sources: readonly ShareSource[], context: ShareContext = {}): ShareChoice[] {
  const kindOf = (id: unknown): ShareKind | null => (typeof id === 'string' ? ((SOURCE_ID.exec(id)?.[1] as ShareKind | undefined) ?? null) : null)
  const screens = sources.filter((s) => kindOf(s.id) === 'screen')
  const choices: ShareChoice[] = screens.map((s, i) => {
    const display = s.displayId ? context.displays?.find((d) => d.id === s.displayId) : undefined
    const named = display ? cleanLabel(display.label, DISPLAY_LABEL_MAX) : ''
    const label = named !== '' ? named : screens.length === 1 ? t('display-media.ecran-entier') : t('display-media.ecran-n', { n: i + 1 })
    const choice: ShareChoice = { id: s.id, kind: 'screen', label }
    if (display && Number.isFinite(display.width) && Number.isFinite(display.height) && display.width > 0 && display.height > 0) choice.detail = `${Math.round(display.width)} × ${Math.round(display.height)}`
    return choice
  })
  let windows = 0
  let own: ShareChoice | null = null
  for (const source of sources) {
    if (kindOf(source.id) !== 'window') continue
    const number = windowNumber(source.id)
    if (number !== null && context.excluded?.has(number)) continue
    const title = cleanLabel(source.name, SHARE_LABEL_MAX)
    if (context.ownId && source.id === context.ownId) {
      own = { id: source.id, kind: 'window', label: title !== '' ? title : t('share-picker.cette-fenetre'), own: true }
      continue
    }
    if (windows >= SHARE_WINDOWS_MAX) continue
    if (title === '') continue
    windows++
    choices.push({ id: source.id, kind: 'window', label: title })
  }
  if (own) choices.push(own)
  const tabs: ShareChoice[] = (context.tabs ?? []).map((tab) => ({
    id: `tab:${tab.id}`,
    kind: 'tab',
    label: cleanLabel(tab.title, SHARE_LABEL_MAX) || t('share-picker.onglet-sans-titre'),
    ...(tab.site ? { detail: tab.site } : {}),
    ...(tab.icon ? { icon: tab.icon } : {}),
    ...(tab.own ? { own: true } : {})
  }))
  // The tab of the page that asks comes last: it is not what is offered first.
  tabs.sort((a, b) => Number(a.own === true) - Number(b.own === true))
  return [...tabs, ...choices]
}

/** Letters without accents or case, for a search that finds « Écran » when the user types « ecran ». */
const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** The choices whose name holds every word of the query (accents and case ignored); all of them for an empty query. */
export function searchChoices(choices: readonly ShareChoice[], query: string): ShareChoice[] {
  const words = fold(query).split(/\s+/).filter((w) => w !== '')
  if (words.length === 0) return [...choices]
  return choices.filter((choice) => {
    const name = fold(choice.label)
    return words.every((w) => name.includes(w))
  })
}

/** The kind the sheet opens on: the one that shows the least among those that can be shared. */
export function initialKind(choices: readonly ShareChoice[]): ShareKind {
  return SHARE_KINDS.find((kind) => choices.some((c) => c.kind === kind)) ?? 'tab'
}

/**
 * What is selected on a kind (the one the sheet opens on unless given): the choice the user made last in this session if it is of that kind and still
 * listed, else the first one that is not the page's own, else the first; null when there is none. A screen chosen before is never selected for the
 * person when the sheet opens. The last choice is remembered only while the application runs: nothing is written down.
 */
export function initialChoice(choices: readonly ShareChoice[], lastId: string | null, kind: ShareKind = initialKind(choices)): string | null {
  const within = choices.filter((c) => c.kind === kind)
  if (lastId !== null && within.some((c) => c.id === lastId)) return lastId
  return (within.find((c) => c.own !== true) ?? within[0])?.id ?? null
}

/**
 * Whether sound can go with a choice, when the page asked for it: the sound of a tab on every system; the sound of the computer only for a whole
 * display and where Electron captures it (Windows); never for a window.
 */
export function canShareAudio(kind: ShareKind, audioRequested: boolean, platform: string): boolean {
  if (!audioRequested) return false
  return kind === 'tab' || (kind === 'screen' && platform === 'win32')
}

/**
 * What shows the choices: the sheet of Lucium, or the menu. Linux under Wayland keeps the portal of the system (the sources are one stream there and the
 * list holds a single entry), and the menu is what it has always had; every other system gets the sheet.
 */
export function sharePickerKind(platform: string, sessionType: string | undefined): 'sheet' | 'menu' {
  return platform === 'linux' && sessionType === 'wayland' ? 'menu' : 'sheet'
}

/**
 * Linux under Wayland: `globalShortcut.register` can answer yes while the keys never reach the application (the portal refuses or is missing, with no
 * error), so a system-wide shortcut that is held is still not a promise. A caution, not a measure: nothing detects the delivery.
 */
export function globalShortcutUncertain(platform: string, sessionType: string | undefined): boolean {
  return platform === 'linux' && sessionType === 'wayland'
}

/** The host of a page for the title of the picker: never a path or a query, bounded (a host name is at most 253 characters). */
export function shareSiteOf(url: string): string {
  if (!URL.canParse(url)) return ''
  const host = new URL(url).host
  return host.length > 253 ? `${host.slice(0, 252)}…` : host
}

/** What the picker sheet shows. The thumbnails are not in it: they come after, by `shareThumbnails`, so that the list shows at once. */
export interface SharePickerRequest {
  id: string
  site: string
  choices: ShareChoice[]
  /** The choice selected when the sheet opens. */
  initialId: string | null
  /** The choice made last in this session, marked on the sheet. */
  lastId: string | null
  /** The kinds the sound can go with (`canShareAudio`): the sheet shows the box for those. */
  audioKinds: ShareKind[]
  /** The name of the space of the tabs offered. */
  space?: string
  /** macOS does not let the application record the screen: only the tabs can be shared, and the sheet says why. */
  screenBlocked?: true
}

/** The most windows that get a picture: the displays and the first windows, as the others are far from the front and the capture has a cost. */
export const SHARE_THUMBNAILS_MAX = 12
/** The sources the sheet asks pictures for: every display, the first windows (`SHARE_THUMBNAILS_MAX`) and the window of the page that asks. */
export function thumbnailIds(choices: readonly ShareChoice[]): string[] {
  let windows = 0
  // A tab is shown by the icon of its site: no picture of it is taken.
  return choices.filter((c) => c.kind !== 'tab' && (c.kind === 'screen' || c.own === true || windows++ < SHARE_THUMBNAILS_MAX)).map((c) => c.id)
}

/** The size of a picture, in pixels. */
export const SHARE_THUMBNAIL_SIZE = { width: 320, height: 180 } as const

/** Why a request to share is refused before anything is offered; null when it may go on. */
export type ShareRefusal = 'not-a-web-page' | 'no-user-gesture' | 'no-video'

export interface ShareRequest {
  /** The address of the frame that asks, '' when the frame is gone. */
  url: string
  /** Whether the page asked while handling a click or a key. */
  userGesture: boolean
  videoRequested: boolean
}

/**
 * Who may share: a web page (not a file, not a page of the interface or of an extension) that asked because the user just did
 * something, and that asked for a picture: a call needs the picture, and a page that asks only for sound is not sharing a screen.
 */
export function shareRefusal(request: ShareRequest): ShareRefusal | null {
  if (!URL.canParse(request.url) || !['http:', 'https:'].includes(new URL(request.url).protocol)) return 'not-a-web-page'
  if (!request.userGesture) return 'no-user-gesture'
  if (!request.videoRequested) return 'no-video'
  return null
}

/** What the page gets: the picture of the source and, in one case only, sound. */
export interface ShareStreams {
  video: { id: string; name: string }
  audio?: 'loopback'
}

/**
 * The answer for a chosen source. The sound of the system is offered only when the page asked for it, for a whole display, and where
 * Electron can capture it (Windows: `loopback`), and the user left the box ticked (`audioWanted`); on macOS and Linux the page gets the picture
 * alone, and it is told nothing of sound.
 */
export function shareStreams(choice: ShareChoice, audioRequested: boolean, platform: string, audioWanted = true): ShareStreams {
  const streams: ShareStreams = { video: { id: choice.id, name: choice.label } }
  if (audioWanted && canShareAudio(choice.kind, audioRequested, platform)) streams.audio = 'loopback'
  return streams
}

/** The notice when the system will not let the application see the screen (macOS: Enregistrement de l'écran). */
export const screenAccessNotice = (): string => t('display-media.autorisez-lucium-a-enregistrer-l-ecran')

/** The button of that notice, and the pane it opens: Réglages Système › Confidentialité et sécurité › Enregistrement de l'écran. */
export const screenSettingsLabel = (): string => t('display-media.ouvrir-les-reglages')
export const SCREEN_RECORDING_SETTINGS_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'

/** The notices when the user asked to share and the picker has nothing to offer, or could not be made: the page only learns that the request was refused. */
export const nothingToShareNotice = (): string => t('display-media.rien-a-partager')
export const shareFailedNotice = (): string => t('display-media.le-partage-n-a-pas-pu-demarrer')
