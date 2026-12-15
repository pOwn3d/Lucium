// The media player of the sidebar foot (the "mini player"): a navy bar that shows up when a tab that makes
// sound is left for another one, with the controls of that tab. The pure parts live here: which tabs have a player, the numbers of its
// layout, the texts, the volume slider, and the messages the shell and the pages exchange. Electron and React only draw and carry them.

import type { TabRuntime } from './model'
import { getLanguage, t } from './i18n'

/** The measures of the media player. Lengths in px, durations in ms. */
export const MEDIA_PLAYER = {
  /** The row of the bar (SPEC § 18.4): the thumbnail, the title and the site, previous, play or pause, next. A folded bar is this row alone. */
  row: 40,
  /** The rows that unfold under it (speed, picture in picture, volume, close; then the volume slider). */
  extraRow: 32,
  /** Under the bar (between the bar and the foot of the sidebar, and between two bars). */
  gap: 6,
  /** The bar is inset by this much from both edges of the sidebar. */
  inset: 8,
  radius: 8,
  /** The thumbnail of the site, its corners. */
  thumbnail: 24,
  thumbnailRadius: 4,
  /** Below this much room for the list of tabs (three rows of 32 px and their gaps, about 100 px) the bar is a button of the second row of the foot, which opens it. To be checked in use (§ 18.4). */
  minListHeight: 100,
  /** The button that stands for the bar in a small window, and the width of the popover it opens. */
  foldedButton: 26,
  popoverWidth: 280,
  /** The buttons are squares in the middle of the row's height; their hover fill has rounded corners of `buttonRadius`. */
  button: 24,
  buttonRadius: 6,
  /** The slider: a 6 px track, a 20 x 16 thumb, 8 px from the edges of the bar. */
  track: 6,
  thumbWidth: 20,
  thumbHeight: 16,
  sliderInset: 8,
  /** Players that can be stacked at once. */
  maxPlayers: 3,
  /** The bar unfolds (title row) and folds back in this long, decelerating; from the slider row it takes a little longer. */
  unfoldMs: 200,
  foldFromSliderMs: 240,
  /** With the slider open, the bar waits this long after the pointer left before it folds (measured once: 1.8 s). */
  sliderGraceMs: 1800,
  /** The info-bubbles of the bar show after this long on a button (the toolbar's are quicker). */
  tooltipDelayMs: 1500
} as const

/**
 * Whether the bars fold into the button of the foot: the list of tabs, with the bars on screen, would have less than `minListHeight` left. `freeHeight` is the
 * height of the list WITHOUT any bar (what it measures plus the room the bars take now), so that folding does not give the room back and bring them back the
 * next moment.
 */
export function playersFoldToButton(freeHeight: number, players: number): boolean {
  if (players <= 0) return false
  return freeHeight - players * (MEDIA_PLAYER.row + MEDIA_PLAYER.gap) < MEDIA_PLAYER.minListHeight
}

/** The bubble of a button of the bar: its top left corner is the pointer + (5, 6), and it has 9 px of margin on each side of its label (the toolbar's: 9 and 10). */
export const MEDIA_BUBBLE = { offsetX: 5, padding: 9 } as const

/** What the bar says, in the voice of the rest of the application. */
export const MEDIA_TEXT = {
  get back() { return t('media-player.retour-a-l-onglet') },
  get previous() { return t('media-player.piste-precedente') },
  get next() { return t('media-player.piste-suivante') },
  get volume() { return t('media-player.regler-le-volume-de-l-onglet') },
  get pip() { return t('media-player.ouvrir-l-image-dans-l-image') },
  get close() { return t('media-player.fermer-le-mini-lecteur') },
  get play() { return t('media-player.lecture') },
  get pause() { return t('media-player.pause') },
  /** What a button that cannot act says, instead of doing nothing. */
  get noPrevious() { return t('media-player.ce-site-ne-propose-pas-de-piste-precedente') },
  get noNext() { return t('media-player.ce-site-ne-propose-pas-de-piste-suivante') },
  get noVideo() { return t('media-player.aucune-video-a-afficher-en-image-dans-l-image') }
} as const

export interface MediaFacts {
  /** The page is making sound now. */
  audible: boolean
  muted: boolean
  playing: boolean
  /** What the page offers: a MediaSession handler for the previous / next track, a video that can float. */
  previous: boolean
  next: boolean
  video: boolean
}

export interface MediaLabels {
  back: string
  previous: string
  next: string
  toggle: string
  volume: string
  pip: string
  close: string
}

/**
 * The tooltips and the accessible names of the buttons. They are the same text, and say what the button does *now*: the previous
 * button is named as going back and the next one as going forward, never the other way round.
 */
export function mediaLabels(facts: Pick<MediaFacts, 'playing' | 'previous' | 'next' | 'video'>): MediaLabels {
  return {
    back: MEDIA_TEXT.back,
    previous: facts.previous ? MEDIA_TEXT.previous : MEDIA_TEXT.noPrevious,
    next: facts.next ? MEDIA_TEXT.next : MEDIA_TEXT.noNext,
    toggle: facts.playing ? MEDIA_TEXT.pause : MEDIA_TEXT.play,
    volume: MEDIA_TEXT.volume,
    pip: facts.video ? MEDIA_TEXT.pip : MEDIA_TEXT.noVideo,
    close: MEDIA_TEXT.close
  }
}

/** Playing is what the page's media says; before the first answer, a tab that makes sound is taken to be playing. */
export function isPlaying(info: Pick<TabRuntime, 'audible' | 'playing'> | undefined): boolean {
  return info?.playing ?? info?.audible ?? false
}

/** The volume of the tab, 1 (the page's own level) until the user moves the slider. */
export function tabVolume(info: Pick<TabRuntime, 'volume'> | undefined): number {
  return info?.volume ?? 1
}

// ---- which tabs have a player ----

/**
 * Whether leaving this tab opens a player for it: it makes sound the user can hear. A tab already muted when it is left has none (the
 * row of the tab keeps its crossed speaker); one muted afterwards keeps its player.
 */
export function opensPlayer(info: Pick<TabRuntime, 'audible' | 'muted'> | undefined): boolean {
  return !!info && info.audible && !info.muted
}

/** The players after one more: the newest last, and no more than the ceiling (the oldest go first). */
export function addPlayer(players: readonly string[], tabId: string, max: number = MEDIA_PLAYER.maxPlayers): string[] {
  return [...players.filter((id) => id !== tabId), tabId].slice(-max)
}

export interface PlayerFacts {
  exists(tabId: string): boolean
  /** On screen now (the active tab, or a pane of its split view): its own controls are there, so no player. */
  visible(tabId: string): boolean
  info(tabId: string): Pick<TabRuntime, 'awake' | 'media'> | undefined
}

/** The players that still make sense: the tab exists, is not on screen, has a live page, and that page still has media. The same array when nothing changes. */
export function prunePlayers(players: readonly string[], facts: PlayerFacts): readonly string[] {
  const kept = players.filter((id) => {
    if (!facts.exists(id) || facts.visible(id)) return false
    const info = facts.info(id)
    return !!info && info.awake && info.media !== false
  })
  return kept.length === players.length ? players : kept
}

// ---- the volume slider ----

/** A volume is a number from 0 to 1 in hundredths; anything else is refused (null). */
export function parseVolume(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > 1) return null
  return Math.round(raw * 100) / 100
}

/** The volume under the pointer: the centre of the thumb follows it, so the thumb travels `trackWidth - thumbWidth`. */
export function volumeAt(offsetX: number, trackWidth: number, thumbWidth: number = MEDIA_PLAYER.thumbWidth): number {
  const travel = trackWidth - thumbWidth
  if (!(travel > 0) || !Number.isFinite(offsetX)) return 1
  return Math.round(Math.min(1, Math.max(0, (offsetX - thumbWidth / 2) / travel)) * 100) / 100
}

/** The left edge of the thumb for a volume. */
export function thumbLeft(volume: number, trackWidth: number, thumbWidth: number = MEDIA_PLAYER.thumbWidth): number {
  return Math.min(1, Math.max(0, volume)) * Math.max(0, trackWidth - thumbWidth)
}

// ---- the playback speed ----

/** The speeds the button of the bar goes through; 1 is the page's own, where Lucium stops holding the speed. */
export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const

/** A speed is one of `PLAYBACK_RATES`; anything else is refused (null). */
export function parsePlaybackRate(raw: unknown): number | null {
  return (PLAYBACK_RATES as readonly unknown[]).includes(raw) ? (raw as number) : null
}

/** The speed one press of the button goes to: the next one up, and the slowest after the fastest. */
export function nextPlaybackRate(rate: number): number {
  return PLAYBACK_RATES.find((step) => step > rate) ?? PLAYBACK_RATES[0]
}

/** The speed of the tab, 1 until the user picks another one in the bar. */
export function tabRate(info: Pick<TabRuntime, 'rate'> | undefined): number {
  return info?.rate ?? 1
}

/** A speed as the interface writes it: "1,25×" in French, "1.25×" in English. */
export function rateText(rate: number): string {
  return `${rate.toLocaleString(getLanguage())}×`
}

// ---- what the UI asks of the shell ----

export const MEDIA_COMMANDS = ['toggle', 'previous', 'next', 'pip', 'close', 'back'] as const
export type MediaCommand = (typeof MEDIA_COMMANDS)[number]

export type MediaRequest = { tabId: string; command: MediaCommand } | { tabId: string; command: 'volume'; volume: number } | { tabId: string; command: 'rate'; rate: number }

/** Reads a request from the sidebar; the shell does not trust it, so anything but a known command on a tab id (or a volume from 0 to 1, or a listed speed) is refused. */
export function parseMediaRequest(raw: unknown): MediaRequest | null {
  const r = raw as { tabId?: unknown; command?: unknown; volume?: unknown; rate?: unknown } | null
  if (!r || typeof r.tabId !== 'string' || r.tabId.length === 0 || r.tabId.length > 200) return null
  if (r.command === 'volume') {
    const volume = parseVolume(r.volume)
    return volume === null ? null : { tabId: r.tabId, command: 'volume', volume }
  }
  if (r.command === 'rate') {
    const rate = parsePlaybackRate(r.rate)
    return rate === null ? null : { tabId: r.tabId, command: 'rate', rate }
  }
  return (MEDIA_COMMANDS as readonly unknown[]).includes(r.command) ? { tabId: r.tabId, command: r.command as MediaCommand } : null
}

// ---- what the shell and the pages exchange (the bridge loaded into every page: src/preload/media-bridge.ts) ----

export const MEDIA_BRIDGE = {
  /** A page that has just started asks for the volume and the speed of its tab (invoke). */
  hello: 'lucium-media-hello',
  /** The main frame tells which MediaSession actions the site registered (send). */
  actions: 'lucium-media-actions',
  /** The shell asks the main frame of a page to set the volume or the speed, or to run a MediaSession action (send). */
  command: 'lucium-media-command',
  /** A video of the main frame entered the system's Picture in Picture, by the page's own button or script (send, no payload). */
  pip: 'lucium-media-pip'
} as const

/** The MediaSession actions the shell can run in a page. */
export const SESSION_ACTIONS = ['previoustrack', 'nexttrack'] as const

/** Which of the previous / next track actions a site registered, from the list of handler names its page reported. Null when it is not a list of names. */
export function parseSessionActions(raw: unknown): { previous: boolean; next: boolean } | null {
  if (!Array.isArray(raw) || raw.length > 40 || raw.some((name) => typeof name !== 'string' || name.length > 40)) return null
  return { previous: raw.includes('previoustrack'), next: raw.includes('nexttrack') }
}

/** What the shell reads from the media of a page, all frames together. */
export interface MediaProbe {
  /** A media element is playing (not paused, not ended). */
  playing: boolean
  /** The page has a media element at all. */
  media: boolean
  /** A video that can float (not audio only, not forbidden to). */
  video: boolean
}

/** The probes of the frames of one page, as one: any frame that plays, has media, or has a video makes it so. */
export function mergeProbes(probes: readonly (Partial<MediaProbe> | null | undefined)[]): MediaProbe {
  const merged: MediaProbe = { playing: false, media: false, video: false }
  for (const probe of probes) {
    if (!probe) continue
    merged.playing ||= probe.playing === true
    merged.media ||= probe.media === true
    merged.video ||= probe.video === true
  }
  return merged
}
