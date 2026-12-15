// What the lines and the foot of the command bar say (design handoff § 7): the name of a space only when it is not the one on screen, the three
// reminders of the foot at most, and the line that tells nothing of the bar's own lists matched.

import type { SidebarState } from './model'
import type { Candidate } from './command-bar-types'

/**
 * The name of the space a tab of the list lives in, or null. The name is written only when that space is not the one the window is on: a list of tabs
 * of one space says nothing of it, and an emoji is never drawn (a space is its name). A window with one space has nothing to tell apart.
 */
export function rowSpaceName(candidate: Candidate, state: Pick<SidebarState, 'spaces' | 'tabs' | 'activeSpaceId'>): string | null {
  if (candidate.kind !== 'tab' || state.spaces.length < 2) return null
  const spaceId = state.tabs.find((tab) => tab.id === candidate.tabId)?.spaceId
  if (spaceId === undefined || spaceId === state.activeSpaceId) return null
  return state.spaces.find((space) => space.id === spaceId)?.name ?? null
}

/** The reminders the foot can show; the card says the three that matter for the line under the highlight, never more. */
export type FootReminder = 'open' | 'open-right' | 'open-here' | 'open-copy' | 'open-private' | 'join-tab' | 'new-tab' | 'next-filter' | 'close'

/** What decides the foot: where the bar was opened for, the highlighted line, and whether a filter can be cycled. */
export interface FootContext {
  /** Opened for the right pane of a split view. */
  split: boolean
  /** The private mode is on and the highlighted line opens a private tab (or nothing is listed in it). */
  privateLine: boolean
  /** An address was typed and a tab already holds it: ↵ opens a new tab, ↓ ↵ joins the tab that is open. */
  addressWithTab: boolean
  /** The highlighted line is a tab of another space: ⌘↵ opens a copy here (« Ouvrir ici »). */
  elsewhere: boolean
  /** The highlighted line is a tab: ⌘↵ opens a copy, and says so. */
  onTab: boolean
  /** ⌘↵ opens the highlighted line in a new tab (it does not on a tab that is not an address, nor in the pane of a split view). */
  newTab: boolean
}

export const FOOT_REMINDERS_MAX = 3

/**
 * The reminders of the foot, three at most, in the order they are read. ⇥ (the next filter) takes a place wherever the card has no pane of a split view
 * to say; Esc is said last and only where there is room, since Esc is the key everyone knows. A key left out of the foot still works, and the sheet of
 * the shortcuts lists them all.
 */
export function footReminders(context: FootContext): FootReminder[] {
  const list: FootReminder[] = context.split
    ? ['open-right', ...(context.elsewhere ? (['open-here'] as const) : []), 'close']
    : context.privateLine
      ? ['open-private', 'next-filter', 'close']
      : context.addressWithTab
        ? ['new-tab', 'join-tab', 'next-filter']
        : ['open', ...(context.elsewhere ? (['open-here'] as const) : context.onTab ? (['open-copy'] as const) : context.newTab ? (['new-tab'] as const) : []), 'next-filter']
  return list.slice(0, FOOT_REMINDERS_MAX)
}

const LOCAL_KINDS: ReadonlySet<Candidate['kind']> = new Set(['tab', 'bookmark', 'history', 'readlater', 'archived'])

/**
 * Whether words are typed, the bar offers to search the web for them, and none of what it looks through (the open tabs, the bookmarks, the history, the
 * pages to read later, the archive) answers: the line that searches the web stays first and the card says so under it. Not for an address, which is a
 * page and not a search, and not in a genre, where the list is only that genre's (the caller says so).
 */
export function noLocalMatch(query: string, candidates: readonly Candidate[]): boolean {
  if (query.trim() === '') return false
  return candidates.some((candidate) => candidate.kind === 'open' && candidate.search === true) && !candidates.some((candidate) => LOCAL_KINDS.has(candidate.kind))
}
