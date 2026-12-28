// The full-text index of the pages visited (« Rechercher dans le contenu des pages »): pure logic, no Electron. The index is the text of a page,
// kept on this machine only, while the setting `pageContentIndex` is on (off by default). It is bounded three ways: a page's text, a number of
// pages, and the total size; the oldest pages go first. What may never enter it is decided here (`indexableUrl`, and the page script that skips
// password pages and input fields, `PAGE_INDEX_SCRIPT`).

import { foldAccentsAndQuotes } from './fold'
import { hostBelongsToSite } from './site-data'
import { isSiteExcluded } from './sleep'

/** Characters of text kept per page: the start of a page says what it is about; the rest is the cost. */
export const PAGE_INDEX_TEXT_MAX = 20_000
/** Pages kept in an index (one per profile): past it, the oldest is dropped. */
export const PAGE_INDEX_PAGES_MAX = 2_000
/** Characters of text kept in an index, all pages together (about this many bytes on the disk): the oldest pages are dropped past it. */
export const PAGE_INDEX_TOTAL_MAX = 20_000_000
/** The longest address and title kept. */
export const PAGE_INDEX_URL_MAX = 2_048
export const PAGE_INDEX_TITLE_MAX = 300
/** A page with less text than this says nothing worth finding (an error screen, a blank page). */
export const PAGE_INDEX_TEXT_MIN = 40
/** How long after a page has loaded its text is read: the time its scripts take to draw it. */
export const PAGE_INDEX_SETTLE_MS = 2_000
/** How many words of a search are used, and how many results come back. */
export const PAGE_INDEX_WORDS_MAX = 8
export const PAGE_INDEX_RESULTS_MAX = 50
/** The characters of context shown around the first word found. */
export const PAGE_INDEX_SNIPPET = 160

export interface IndexedPage {
  url: string
  title: string
  /** The visible text of the page, whitespace folded, at most `PAGE_INDEX_TEXT_MAX` characters. */
  text: string
  /** When the page was read (ms). */
  at: number
  /** The space the page was read in: what a locked space keeps to itself, and what « couper pour cet espace » forgets. Absent from an older file. */
  spaceId?: string
}

/** What the person keeps out of the index (Settings): sites (their subdomains with them) and spaces. */
export interface IndexExclusions {
  hosts: readonly string[]
  spaces: readonly string[]
}

export const excludedFromIndex = (url: string, spaceId: string | undefined, rules: IndexExclusions): boolean =>
  (spaceId !== undefined && rules.spaces.includes(spaceId)) || isSiteExcluded(url, rules.hosts)

/** What narrows a search: one space, the visits since a time (ms), how many lines. */
export interface PageSearchFilters {
  spaceId?: string
  since?: number
  limit?: number
}

/** Filters received from the interface, rebuilt field by field: anything that is not one of them, or not of its type, is left out. */
export function cleanSearchFilters(raw: unknown): PageSearchFilters {
  if (typeof raw !== 'object' || raw === null) return {}
  const { spaceId, since, limit } = raw as Record<string, unknown>
  return {
    ...(typeof spaceId === 'string' && spaceId.length > 0 && spaceId.length <= 100 ? { spaceId } : {}),
    ...(typeof since === 'number' && Number.isFinite(since) && since >= 0 ? { since } : {}),
    ...(typeof limit === 'number' && Number.isInteger(limit) ? { limit: Math.min(Math.max(limit, 1), PAGE_INDEX_RESULTS_MAX) } : {})
  }
}

export interface PageMatch {
  url: string
  title: string
  /** A piece of the page's text around the words found. */
  snippet: string
  /** Where the words are in `snippet` ([start, end[), in order and never overlapping: what the interface draws in bold. */
  marks: Array<[number, number]>
  at: number
  spaceId?: string
}

/**
 * Only the pages of the web served over HTTPS are indexed: no page sent in clear, no address with a login in it, none of the application's own
 * pages, and no address that is a local file. (A private tab, a container and a page with a password field are left out by the caller, which knows them.)
 */
export function indexableUrl(url: string): boolean {
  if (url.length === 0 || url.length > PAGE_INDEX_URL_MAX) return false
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  return parsed.protocol === 'https:' && parsed.username === '' && parsed.password === ''
}

/**
 * What `cleanIndexText` turns into one space: a run of two or more white space or control characters, or one alone that is not already a space.
 * Leaving the single spaces out matters: they are most of the matches of a text, and replacing each by itself cost about as much as the rest of the loading.
 */
const SPACES_TO_CLEAN = /[\u0000-\u001f\u007f\s]{2,}|(?! )[\u0000-\u001f\u007f\s]/g

/** The text of a page as kept: control characters and runs of whitespace become one space, cut at the bound. */
export function cleanIndexText(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  // NFC: a letter and its accent written apart become one character, so that the folded text below keeps the length of the text (see `foldSameLength`).
  return raw.normalize('NFC').replace(SPACES_TO_CLEAN, ' ').trim().slice(0, PAGE_INDEX_TEXT_MAX)
}

/**
 * The script run in the page (an isolated world, see PAGE_INDEX_WORLD): the visible text, and nothing that was typed. A page with a password
 * field answers null (a sign-in or payment page is never indexed); the fields a person fills in (input, textarea, select, editable zones) and the
 * scripts and styles are taken out of a copy of the body before its text is read.
 */
export const PAGE_INDEX_SCRIPT = `(() => {
  try {
    if (!document.body || document.designMode === 'on' || document.querySelector('input[type="password"], input[autocomplete*="cc-"]')) return null;
    const copy = document.body.cloneNode(true);
    copy.querySelectorAll('script, style, noscript, template, input, textarea, select, option, datalist, [contenteditable], [role="textbox"], [role="searchbox"], [role="combobox"], iframe, svg, canvas').forEach((node) => node.remove());
    return String(copy.textContent || '').slice(0, ${PAGE_INDEX_TEXT_MAX * 2});
  } catch (error) {
    return null;
  }
})()`

/** The world the script runs in: apart from the page's own scripts (any number the application does not use for another world). */
export const PAGE_INDEX_WORLD = 4_200_067

export const indexCharacters = (pages: readonly IndexedPage[]): number => pages.reduce((sum, page) => sum + page.text.length + page.url.length + page.title.length, 0)

/** A space id as kept: a short word, or nothing. */
const spaceOf = (spaceId: unknown): { spaceId?: string } => (typeof spaceId === 'string' && spaceId.length > 0 && spaceId.length <= 100 ? { spaceId } : {})

/**
 * The index after a page is read: the page replaces the one at the same address and comes first, and the oldest go until the bounds hold.
 * A page without enough text, or at an address that is not indexable, leaves the index as it was.
 */
export function withPage(pages: readonly IndexedPage[], page: IndexedPage): IndexedPage[] {
  const text = cleanIndexText(page.text)
  if (!indexableUrl(page.url) || text.length < PAGE_INDEX_TEXT_MIN) return [...pages]
  const next: IndexedPage[] = [{ url: page.url, title: page.title.slice(0, PAGE_INDEX_TITLE_MAX), text, at: page.at, ...spaceOf(page.spaceId) }, ...pages.filter((other) => other.url !== page.url)]
  return bounded(next)
}

/** The oldest pages dropped until the count and the total size are within their bounds (the list is newest first). */
export function bounded(pages: IndexedPage[]): IndexedPage[] {
  const kept = pages.slice(0, PAGE_INDEX_PAGES_MAX)
  let total = indexCharacters(kept)
  while (kept.length > 1 && total > PAGE_INDEX_TOTAL_MAX) {
    const dropped = kept.pop()
    if (dropped) total -= dropped.text.length + dropped.url.length + dropped.title.length
  }
  return kept
}

/** The pages of one site (and of its subdomains when asked) taken out: what « Effacer les données du site » owes the index. */
export function withoutSite(pages: readonly IndexedPage[], host: string, subdomains: boolean): IndexedPage[] {
  return pages.filter((page) => {
    try {
      return !hostBelongsToSite(new URL(page.url).hostname, host, subdomains)
    } catch {
      return true
    }
  })
}

/** The pages as a file read them back: each one rebuilt, the invalid ones left out, the bounds applied. */
export function cleanIndex(raw: unknown): IndexedPage[] {
  if (!Array.isArray(raw)) return []
  const out: IndexedPage[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const { url, title, text, at, spaceId } = item as Record<string, unknown>
    if (typeof url !== 'string' || !indexableUrl(url) || typeof at !== 'number' || !Number.isFinite(at)) continue
    const clean = cleanIndexText(text)
    if (clean.length < PAGE_INDEX_TEXT_MIN || out.some((other) => other.url === url)) continue
    out.push({ url, title: typeof title === 'string' ? title.slice(0, PAGE_INDEX_TITLE_MAX) : '', text: clean, at, ...spaceOf(spaceId) })
  }
  return bounded(out)
}

/** A plural looks for its singular too (« lentilles » finds « lentille ») : words are found inside words, so cutting the ending only widens. */
const singular = (word: string): string => (word.length > 3 && /[sx]$/.test(word) ? word.slice(0, -1) : word)

/** The words of a search, folded, without their plural ending, each once, at most `PAGE_INDEX_WORDS_MAX`. */
export function searchWords(query: string): string[] {
  return [...new Set(foldAccentsAndQuotes(query).split(/\s+/).filter((word) => word.length > 0).map(singular))].slice(0, PAGE_INDEX_WORDS_MAX)
}

/** One character folded as the words of a search are, or itself when folding would change its length. */
function foldOne(character: string): string {
  const one = foldAccentsAndQuotes(character)
  return one.length === character.length ? one : character
}

/** The answer of `foldOne` for each UTF-16 code unit met so far. 0 means not met yet: only a unit that folds to U+0000 is asked again, which costs time and nothing else. */
const foldedUnits = new Uint16Array(0x10000)
function foldedUnit(unit: number): number {
  let known = foldedUnits[unit]!
  if (known === 0) foldedUnits[unit] = known = foldOne(String.fromCharCode(unit)).charCodeAt(0)
  return known
}

/** How many code units are turned back into a string at once: `String.fromCharCode` takes them as arguments, and a call has only so many. */
const FOLD_BLOCK = 8_192

/**
 * The text folded as the words of a search are (accents, case, apostrophes), character by character, so that a position in the folded text is a position
 * in the text: the snippet is cut from the text where the word was found. A character that would change length when folded stays as it is.
 * Each code unit is folded once and remembered: folding every character of 20 MB anew froze the main process for about 2 s. Surrogate pairs are
 * folded as the one character they are; a lone surrogate stays a unit of its own (`TextDecoder` would replace it, and this folder has none of Node's byte helpers).
 */
export function foldSameLength(text: string): string {
  const units = new Uint16Array(Math.min(text.length, FOLD_BLOCK))
  let out = ''
  let filled = 0
  for (let i = 0; i < text.length; i++) {
    // A pair takes two places: the block is emptied while both still fit.
    if (filled >= units.length - 1 && filled > 0) {
      out += String.fromCharCode.apply(null, units.subarray(0, filled) as unknown as number[])
      filled = 0
    }
    const unit = text.charCodeAt(i)
    if (unit >= 0xd800 && unit < 0xdc00) {
      const low = text.charCodeAt(i + 1)
      if (low >= 0xdc00 && low < 0xe000) {
        const pair = foldOne(text.slice(i, i + 2))
        units[filled++] = pair.charCodeAt(0)
        units[filled++] = pair.charCodeAt(1)
        i++
        continue
      }
    }
    units[filled++] = foldedUnit(unit)
  }
  return out + String.fromCharCode.apply(null, units.subarray(0, filled) as unknown as number[])
}

/** The folded text of a page, made once per page object: a search folds 20 MB of text otherwise, at each keystroke. */
const folded = new WeakMap<IndexedPage, { title: string; text: string }>()
function foldedPage(page: IndexedPage): { title: string; text: string } {
  let known = folded.get(page)
  if (!known) folded.set(page, (known = { title: foldAccentsAndQuotes(page.title), text: foldSameLength(page.text) }))
  return known
}

/** The piece of the text around the first word found, and where the words are in it (a plural ending is part of its word). */
function snippetAround(text: string, folded: string, word: string, words: readonly string[]): { snippet: string; marks: Array<[number, number]> } {
  const at = Math.max(folded.indexOf(word), 0)
  const start = Math.max(0, at - Math.floor(PAGE_INDEX_SNIPPET / 3))
  const raw = text.slice(start, start + PAGE_INDEX_SNIPPET)
  const piece = raw.trim()
  const lead = start > 0 ? '… ' : ''
  // Positions in the folded text are positions in the text (`foldSameLength`), so they are moved by what was cut before the piece.
  const offset = start + (raw.length - raw.trimStart().length)
  const window = folded.slice(offset, offset + piece.length)
  const found: Array<[number, number]> = []
  for (const each of words) {
    for (let from = window.indexOf(each); from >= 0; from = window.indexOf(each, from + each.length)) {
      let end = from + each.length
      if (/^[sx](?![\p{L}\p{N}])/u.test(window.slice(end, end + 2))) end++
      found.push([lead.length + from, lead.length + end])
    }
  }
  found.sort((a, b) => a[0] - b[0])
  const marks: Array<[number, number]> = []
  for (const [from, to] of found) {
    const last = marks[marks.length - 1]
    if (last && from <= last[1]) last[1] = Math.max(last[1], to)
    else marks.push([from, to])
  }
  return { snippet: `${lead}${piece}${start + PAGE_INDEX_SNIPPET < text.length ? ' …' : ''}`, marks }
}

/**
 * The pages whose text (or title) holds every word of the query, accents, case, plurals and the order of the words ignored; a page that holds the
 * words as one phrase comes first, then the most recent. No word: nothing (an empty search lists no page). `accept` leaves a page out before the
 * limit applies, so a filter never empties a list that had other pages to show.
 */
export function searchIndex(pages: readonly IndexedPage[], query: string, limit: number = PAGE_INDEX_RESULTS_MAX, accept: (page: IndexedPage) => boolean = () => true): PageMatch[] {
  const words = searchWords(query)
  if (words.length === 0) return []
  const phrase = foldAccentsAndQuotes(query).split(/\s+/).filter((word) => word.length > 0).join(' ')
  const found: Array<{ page: IndexedPage; inText: string; rank: number }> = []
  for (const page of pages) {
    const { title, text } = foldedPage(page)
    // Looked for in one then the other: joining them would copy the whole index at each keystroke.
    if (!words.every((word) => title.includes(word) || text.includes(word)) || !accept(page)) continue
    const inText = words.find((word) => text.includes(word)) ?? words[0]!
    found.push({ page, inText, rank: words.length > 1 && (text.includes(phrase) || text.includes(words.join(' '))) ? 1 : 0 })
  }
  found.sort((a, b) => b.rank - a.rank || b.page.at - a.page.at)
  // The snippets are cut for the lines given only: cutting one for every page that matches costs for nothing.
  return found.slice(0, Math.max(0, limit)).map(({ page, inText }) => ({
    url: page.url,
    title: page.title,
    ...snippetAround(page.text, foldedPage(page).text, inText, words),
    at: page.at,
    ...(page.spaceId !== undefined ? { spaceId: page.spaceId } : {})
  }))
}
