// The rules of the small chrome.* APIs Lucium answers itself: chrome.search, chrome.readingList, chrome.tts, chrome.fontSettings.getFontList,
// chrome.cookies.getPartitionKey, and the "newtab" entry of `chrome_url_overrides`. Pure: what an extension sends is checked here, and what it
// is told is built here. The error texts are the ones of the extension platform (Chromium 156), which extensions match on.

import type { ReadLaterItem } from './model'
import { siteOf } from './party'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

// ---- chrome.search ----

export type SearchDisposition = 'CURRENT_TAB' | 'NEW_TAB' | 'NEW_WINDOW'
/** A query longer than this is no search: the address it would make is past what a tab holds. */
export const SEARCH_TEXT_MAX = 2000

export function parseSearchQuery(raw: unknown): { text: string; disposition: SearchDisposition; tabId?: number } {
  const bad = new Error('Error in invocation of search.query(search.QueryInfo queryInfo, optional function callback): No matching signature.')
  if (!isRecord(raw) || typeof raw['text'] !== 'string') throw bad
  const { text, disposition, tabId } = raw
  if (disposition !== undefined && disposition !== null && disposition !== 'CURRENT_TAB' && disposition !== 'NEW_TAB' && disposition !== 'NEW_WINDOW') throw bad
  if (tabId !== undefined && tabId !== null && !Number.isInteger(tabId)) throw bad
  if (text === '') throw new Error('Empty text parameter.')
  const hasTab = typeof tabId === 'number'
  if (hasTab && disposition) throw new Error("Cannot set both 'disposition' and 'tabId'.")
  if (text.length > SEARCH_TEXT_MAX) throw new Error('The text parameter is too long.')
  return { text, disposition: (disposition as SearchDisposition | null | undefined) ?? 'CURRENT_TAB', ...(hasTab ? { tabId: tabId as number } : {}) }
}

/** The address of a search with the engine of the person: always a search, even when the text looks like an address. */
export const searchAddress = (template: string, text: string): string => template.replace('%s', () => encodeURIComponent(new TextDecoder().decode(new TextEncoder().encode(text))))

// ---- chrome.readingList (Lucium's "Lire plus tard") ----

export const READING_LIST_ERRORS = {
  invalidUrl: 'URL is not valid.',
  unsupportedUrl: 'URL is not supported.',
  duplicate: 'Duplicate URL.',
  notFound: 'URL not found.',
  noUpdate: 'At least one of `title` or `hasBeenRead` must be provided.',
  full: 'The reading list is full.'
} as const

export interface ReadingListEntry {
  url: string
  title: string
  hasBeenRead: boolean
  creationTime: number
  lastUpdateTime: number
}

export const readingListEntry = (item: ReadLaterItem): ReadingListEntry => ({ url: item.url, title: item.title, hasBeenRead: item.read === true, creationTime: item.savedAt, lastUpdateTime: item.updatedAt ?? item.savedAt })

/**
 * The saved pages an extension of `profileId` may see. The list of Lucium is one for all spaces, so each page remembers the profile it was saved
 * from. A page saved before it did is shown only where there is no other profile it could come from.
 */
export function readingListOf(list: readonly ReadLaterItem[], profileId: string, profiles: readonly string[]): ReadLaterItem[] {
  const alone = profiles.every((id) => id === profileId)
  return list.filter((item) => item.profileId === profileId || (item.profileId === undefined && alone))
}

/** The address as the platform keeps it (`https://a.example` and `https://a.example/` are one entry). */
export function readingListUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !URL.canParse(raw)) throw new Error(READING_LIST_ERRORS.invalidUrl)
  const url = new URL(raw)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(READING_LIST_ERRORS.unsupportedUrl)
  return url.href
}

export const sameAddress = (a: string, b: string): boolean => a === b || (URL.canParse(a) && URL.canParse(b) && new URL(a).href === new URL(b).href)

export function readingListArgs(method: string, raw: unknown): Record<string, unknown> {
  const bad = new Error(`Error in invocation of readingList.${method}: No matching signature.`)
  if (!isRecord(raw)) throw bad
  const { url, title, hasBeenRead } = raw
  if (url !== undefined && typeof url !== 'string') throw bad
  if (title !== undefined && typeof title !== 'string') throw bad
  if (hasBeenRead !== undefined && typeof hasBeenRead !== 'boolean') throw bad
  if (method === 'addEntry' && (url === undefined || title === undefined || hasBeenRead === undefined)) throw bad
  if ((method === 'removeEntry' || method === 'updateEntry') && url === undefined) throw bad
  return raw
}

// ---- chrome.tts ----

export const TTS_TEXT_MAX = 32768
export const TTS_EVENT_TYPES = ['start', 'end', 'word', 'sentence', 'interrupted', 'cancelled', 'error', 'pause', 'resume'] as const
export const isFinalTtsEvent = (type: string): boolean => type === 'end' || type === 'interrupted' || type === 'cancelled' || type === 'error'

export interface SpeakRequest {
  text: string
  voiceName?: string
  lang?: string
  rate?: number
  pitch?: number
  volume?: number
  enqueue: boolean
  requiredEventTypes: string[]
  desiredEventTypes: string[]
}

export function parseSpeak(text: unknown, raw: unknown): SpeakRequest {
  const bad = new Error('Error in invocation of tts.speak(string utterance, optional object options, optional function callback): No matching signature.')
  if (typeof text !== 'string') throw bad
  if (text.length > TTS_TEXT_MAX) throw new Error('Utterance length is too long.')
  const options = raw === undefined || raw === null ? {} : raw
  if (!isRecord(options)) throw bad
  const request: SpeakRequest = { text, enqueue: false, requiredEventTypes: [], desiredEventTypes: [] }
  for (const key of ['voiceName', 'lang'] as const) {
    const value = options[key]
    if (value === undefined) continue
    if (typeof value !== 'string' || value.length > 200) throw bad
    request[key] = value
  }
  if (request.lang && !/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(request.lang)) throw new Error('Invalid lang.')
  for (const [key, min, max, message] of [['rate', 0.1, 10, 'Invalid rate.'], ['pitch', 0, 2, 'Invalid pitch.'], ['volume', 0, 1, 'Invalid volume.']] as const) {
    const value = options[key]
    if (value === undefined) continue
    if (typeof value !== 'number') throw bad
    if (!(value >= min && value <= max)) throw new Error(message)
    request[key] = value
  }
  if (options['enqueue'] !== undefined) {
    if (typeof options['enqueue'] !== 'boolean') throw bad
    request.enqueue = options['enqueue']
  }
  for (const key of ['requiredEventTypes', 'desiredEventTypes'] as const) {
    const value = options[key]
    if (value === undefined) continue
    if (!Array.isArray(value) || value.length > 50 || !value.every((item) => typeof item === 'string')) throw bad
    request[key] = value as string[]
  }
  return request
}

export interface SystemVoice {
  name: string
  lang: string
  localService: boolean
}

/** Only the voices of the computer: a voice that speaks through a server would send the text there, which Lucium does not do. */
export const ttsVoices = (voices: readonly SystemVoice[]): Array<{ voiceName: string; lang: string; remote: false; eventTypes: string[] }> =>
  voices.filter((voice) => voice.localService === true).map((voice) => ({ voiceName: voice.name, lang: voice.lang, remote: false, eventTypes: [...TTS_EVENT_TYPES] }))

// ---- chrome.fontSettings.getFontList ----

/** One entry per family installed, from the faces `queryLocalFonts` lists. */
export function fontList(families: unknown): Array<{ fontId: string; displayName: string }> {
  if (!Array.isArray(families)) return []
  const names = new Set(families.filter((name): name is string => typeof name === 'string' && name !== ''))
  return [...names].sort((a, b) => a.localeCompare(b)).map((name) => ({ fontId: name, displayName: name }))
}

// ---- chrome.cookies.getPartitionKey ----

export interface FrameDetails {
  tabId?: number
  frameId?: number
}

export function parseFrameDetails(raw: unknown): FrameDetails {
  if (!isRecord(raw)) throw new Error('Error in invocation of cookies.getPartitionKey(cookies.FrameDetails details, optional function callback): No matching signature.')
  const { tabId, frameId, documentId } = raw
  // The engine gives extensions no document identifier: none can name a frame here.
  if (documentId !== undefined) throw new Error('Invalid `documentId`.')
  if (tabId !== undefined && !Number.isInteger(tabId)) throw new Error('Invalid `tabId`.')
  if (frameId !== undefined && (!Number.isInteger(frameId) || (frameId as number) < 0)) throw new Error('Invalid `frameId`.')
  if (tabId === undefined) {
    if (frameId === undefined) throw new Error('Either `documentId` or `tabId` must be specified.')
    if (frameId === 0) throw new Error('`frameId` may not be 0 if no `tabId` is present.')
  }
  return { ...(tabId !== undefined ? { tabId: tabId as number } : {}), ...(frameId !== undefined ? { frameId: frameId as number } : {}) }
}

/** The site of an address with its scheme (`https://example.co.uk`), as a partition key names it; null for what has none. */
function schemefulSite(address: string): string | null {
  const site = siteOf(address)
  if (site === null) return null
  const scheme = new URL(address).protocol.replace(/^ws/, 'http')
  return `${scheme}//${site}`
}

/**
 * The partition of the cookies of a frame. `chain` is the origin of the frame, of each of its parents, and of the top document, in that order.
 * A frame with no origin of its own (sandboxed) is of another site than any.
 */
export function partitionKeyOf(chain: readonly string[]): { topLevelSite: string; hasCrossSiteAncestor: boolean } {
  const top = schemefulSite(chain[chain.length - 1] ?? '')
  if (top === null) throw new Error('PartitionKey requested is not serializable.')
  return { topLevelSite: top, hasCrossSiteAncestor: chain.some((origin) => schemefulSite(origin) !== top) }
}

// ---- chrome_url_overrides ----

/** The page of the extension its manifest offers as the new tab page, as a path inside the extension; null when there is none or it leads elsewhere. */
export function newTabOverride(manifest: unknown): string | null {
  const overrides = isRecord(manifest) ? manifest['chrome_url_overrides'] : undefined
  const path = isRecord(overrides) ? overrides['newtab'] : undefined
  if (typeof path !== 'string' || path === '' || path.length > 512) return null
  // A path of the extension's own: no scheme, no host, no backslash, nothing that climbs out.
  if (/^[a-z][a-z0-9+.-]*:|^\/\/|\\|\p{Cc}/iu.test(path) || path.split(/[?#]/)[0]!.split('/').includes('..')) return null
  return path.replace(/^(?:\.?\/)+/, '') || null
}
