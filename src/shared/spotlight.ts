// What Lucium hands to the index of the system (Spotlight, macOS), and what it never does. Pure: main/shell/spotlight.ts gives the result to
// the native addon (native/spotlight/) and keeps it up to date.
//
// The index is read by whoever uses the Mac session, without opening Lucium. So the rule is to leave out rather than to guess: a title, the
// name of the site and an opaque identifier, never an address (paths and queries carry tokens); no private tab and no tab opened from a favourite,
// nothing of a space set to be locked (unlocked now or not), and nothing at all while the application itself is set to be locked.

import { isListedTab, tabName, type HistoryEntry, type SidebarState } from './model'
import { PRIVATE_PROFILE_ID } from './profiles'
import { hostOf } from './url'

/** The most pages of the history that are indexed, the most recent first, all profiles together. */
export const SPOTLIGHT_HISTORY_MAX = 2000
export const SPOTLIGHT_TITLE_MAX = 200

export type SpotlightTarget =
  | { kind: 'tab'; tabId: string }
  | { kind: 'bookmark'; url: string }
  | { kind: 'history'; url: string; profileId: string }
  /** Never written to the index: a tab the launch archived between the writing of its result and the click. */
  | { kind: 'archived'; id: string }

/** All that leaves Lucium for one page. */
export interface SpotlightItem {
  id: string
  title: string
  host: string
}

export interface SpotlightEntry extends SpotlightItem {
  /** Stays in Lucium: what a click on the result opens. */
  target: SpotlightTarget
}

/** The pages of one profile's history, already without those of the locked spaces (history.ts, `indexable`). */
export interface SpotlightHistory {
  profileId: string
  pages: readonly HistoryEntry[]
}

/** The spaces set to be locked, whether their phrase was given since or not. */
export function spotlightLockedSpaces(state: Pick<SidebarState, 'settings'>): ReadonlySet<string> {
  return new Set(state.settings.lockEnabled ? state.settings.lockedSpaces : [])
}

/** Whether anything may be indexed: the switch is on, and the application is not set to be locked. */
export function spotlightAllows(state: Pick<SidebarState, 'settings'>): boolean {
  const { spotlightIndex, lockEnabled, lockApp } = state.settings
  return spotlightIndex && !(lockEnabled && lockApp)
}

/** The profiles whose history may hold pages of a locked space: only pages that name the space they were visited in are taken from them. */
export function profilesSharedWithLocked(state: Pick<SidebarState, 'settings' | 'spaces'>): ReadonlySet<string> {
  const locked = spotlightLockedSpaces(state)
  return new Set(state.spaces.filter((space) => locked.has(space.id)).map((space) => space.profileId))
}

const isWeb = (url: string): boolean => /^https?:\/\//i.test(url) && URL.canParse(url)

/** The title that is shown. A page without a title is titled by its address: such a title is replaced by the name of the site. */
export function spotlightTitle(title: string, url: string): string {
  const host = hostOf(url)
  const text = title.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ').replace(/\s+/g, ' ').trim()
  if (text === '' || text.includes('://')) return host
  const { pathname, search, hash } = new URL(url)
  const rest = `${pathname}${search}${hash}`
  const lower = text.toLowerCase()
  if (lower.includes(`${host}/`) || lower.includes(`${host}?`) || (rest.length > 1 && text.includes(rest))) return host
  return Array.from(text).slice(0, SPOTLIGHT_TITLE_MAX).join('')
}

/** A short stable name for a page of the history, which has no id of its own: it says nothing of the address. */
function digest(text: string): string {
  let a = 0x811c9dc5
  let b = 0x01000193
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = Math.imul(b ^ c, 0x85ebca6b)
  }
  return `${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}`
}

function entry(id: string, title: string, url: string, target: SpotlightTarget): SpotlightEntry {
  return { id, title: spotlightTitle(title, url), host: hostOf(url), target }
}

interface StatePage {
  id: string
  title: string
  url: string
  target: SpotlightTarget
}

/** The tabs and the bookmarks that may be indexed: what of the index comes from the state itself. */
function statePages(state: SidebarState): StatePage[] {
  if (!spotlightAllows(state)) return []
  const locked = spotlightLockedSpaces(state)
  const spaces = new Set(state.spaces.map((space) => space.id))
  const out: StatePage[] = []

  for (const tab of state.tabs) {
    if (tab.private === true || !isListedTab(tab) || locked.has(tab.spaceId) || !spaces.has(tab.spaceId) || !isWeb(tab.url)) continue
    out.push({ id: `tab:${tab.id}`, title: tabName(tab), url: tab.url, target: { kind: 'tab', tabId: tab.id } })
  }

  // With the library switched off the bookmarks are not shown in Lucium either.
  if (state.settings.bookmarkManager) {
    for (const bookmark of state.bookmarks) {
      if (isWeb(bookmark.url)) out.push({ id: `bookmark:${bookmark.id}`, title: bookmark.title, url: bookmark.url, target: { kind: 'bookmark', url: bookmark.url } })
    }
  }
  return out
}

/** The identifiers of those, without working out any title: looked at on every change, to see at once that one is gone. */
export function spotlightStateIds(state: SidebarState): Set<string> {
  return new Set(statePages(state).map((page) => page.id))
}

/** What changes whether a page may be indexed at all: when it differs, the index is written without delay. */
export function spotlightGate(state: SidebarState): string {
  return JSON.stringify([spotlightAllows(state), state.settings.spotlightHistory, [...spotlightLockedSpaces(state)], [...profilesSharedWithLocked(state)]])
}

/** The tab a result stood for, when the sweep of the idle tabs has archived it since: it may still be opened, under the same rules as a tab. */
export function spotlightArchived(state: SidebarState, identifier: string): SpotlightTarget | null {
  if (!spotlightAllows(state)) return null
  const entry = state.archive.find((candidate) => `tab:${candidate.id}` === identifier)
  if (!entry || entry.source !== 'auto' || !isWeb(entry.url)) return null
  if (spotlightLockedSpaces(state).has(entry.spaceId) || !state.spaces.some((space) => space.id === entry.spaceId)) return null
  return { kind: 'archived', id: entry.id }
}

/** Everything the index should hold for this state: tabs, the bookmarks of the library, and, on its own switch, the history. */
export function spotlightEntries(state: SidebarState, histories: readonly SpotlightHistory[] = []): SpotlightEntry[] {
  if (!spotlightAllows(state)) return []
  const pages = statePages(state)
  const out: SpotlightEntry[] = pages.map((page) => entry(page.id, page.title, page.url, page.target))
  const listed = new Set(pages.map((page) => page.url))

  if (state.settings.spotlightHistory) {
    const pages = histories
      .filter((history) => history.profileId !== PRIVATE_PROFILE_ID)
      .flatMap((history) => history.pages.map((page) => ({ page, profileId: history.profileId })))
      .sort((a, b) => b.page.lastVisitAt - a.page.lastVisitAt)
    let taken = 0
    for (const { page, profileId } of pages) {
      if (taken >= SPOTLIGHT_HISTORY_MAX) break
      if (listed.has(page.url) || !isWeb(page.url)) continue
      listed.add(page.url)
      taken++
      out.push(entry(`history:${digest(`${profileId}\n${page.url}`)}`, page.title, page.url, { kind: 'history', url: page.url, profileId }))
    }
  }
  return out
}

/** What the index holds, as Lucium remembers it: identifier to what was written for it. */
export type SpotlightWritten = ReadonlyMap<string, string>

/** What to write and what to take out to go from `written` to `entries`. */
export function spotlightDiff(written: SpotlightWritten, entries: readonly SpotlightEntry[]): { put: SpotlightItem[]; remove: string[]; written: Map<string, string> } {
  const next = new Map<string, string>()
  const put: SpotlightItem[] = []
  for (const { id, title, host } of entries) {
    const signature = `${title}\n${host}`
    next.set(id, signature)
    if (written.get(id) !== signature) put.push({ id, title, host })
  }
  return { put, remove: [...written.keys()].filter((id) => !next.has(id)), written: next }
}
