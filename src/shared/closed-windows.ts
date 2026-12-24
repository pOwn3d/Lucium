// File › Rouvrir la dernière fenêtre fermée: the windows closed during this session, kept in memory only (never written: not in the state file, not in the
// session file) and bounded. A closed window comes back where it was, with the tab it showed in each space, its name and the sidebar it had chosen; the tabs
// themselves are in the shared state, so a tab that is gone since, or that another window shows now, is simply not selected (`release`, window-selection.ts).
//
// What is never kept: a private or guest window (its tabs and its data went with it), a window of a locked space or closed while the application is locked
// (reopening it would be a way round the lock), and the windows closed on the way out of the application.

import { t, tp } from './i18n'
import type { TabItem } from './model'
import type { Rect } from './window-layout'
import type { Selection } from './window-selection'
import type { WindowSidebar } from './window-sidebar'

/** How many closed windows are kept: the oldest goes first. */
export const CLOSED_WINDOWS_MAX = 10

export interface ClosedWindow {
  bounds: Rect
  selection: Selection
  /** The name the user gave the window (Fenêtre › Nommer la fenêtre…). */
  name?: string
  sidebar?: WindowSidebar
  /** How many tabs the window listed when it closed (the space it showed). */
  tabCount?: number
}

/** What the lock says at the moment a window closes, or one reopens. */
export interface LockFacts {
  appLocked: boolean
  /** The spaces that are locked now (their phrase not given). */
  lockedSpaces: readonly string[]
}

/** Whether a window that just closed may be remembered: a normal window, shown while neither it nor the application was locked, and not closed by the quit. */
export function mayRemember(window: { kind: 'main' | 'window' | 'private'; guest?: boolean; quitting: boolean; selection: Selection }, lock: LockFacts): boolean {
  if (window.kind !== 'window' || window.guest === true || window.quitting) return false
  return !lock.appLocked && !lock.lockedSpaces.includes(window.selection.spaceId)
}

/** The list with `entry` added as the latest, at most `max` kept (the oldest dropped). The list given is not changed. */
export function remember(list: readonly ClosedWindow[], entry: ClosedWindow, max: number = CLOSED_WINDOWS_MAX): ClosedWindow[] {
  return [...list, entry].slice(-max)
}

/**
 * The latest closed window that may reopen now, and the list without it. An entry whose space is locked now is not reopened (and not kept: the lock is what
 * decides, and it is not for this list to remember what the person could not see); none at all while the application is locked (the list is left as it is).
 */
export function takeLast(list: readonly ClosedWindow[], lock: LockFacts): { entry: ClosedWindow | null; rest: ClosedWindow[] } {
  if (lock.appLocked) return { entry: null, rest: [...list] }
  const usable = list.filter((window) => !lock.lockedSpaces.includes(window.selection.spaceId))
  const entry = usable.at(-1) ?? null
  return { entry, rest: entry === null ? [] : usable.slice(0, -1) }
}

/** Whether « Rouvrir la dernière fenêtre fermée » has something to reopen (greyed out otherwise). */
export const canReopen = (list: readonly ClosedWindow[], lock: LockFacts): boolean => !lock.appLocked && list.some((window) => !lock.lockedSpaces.includes(window.selection.spaceId))

/** The closed windows that may reopen now, the latest first. */
export function reopenable(list: readonly ClosedWindow[], lock: LockFacts): ClosedWindow[] {
  if (lock.appLocked) return []
  return list.filter((window) => !lock.lockedSpaces.includes(window.selection.spaceId)).reverse()
}

/**
 * The chosen window and the list without it, under the same rules as `takeLast` (an entry of a locked space is dropped, nothing while the application is
 * locked). Null when the entry is no longer there: a menu can be older than the list.
 */
export function take(list: readonly ClosedWindow[], chosen: ClosedWindow, lock: LockFacts): { entry: ClosedWindow | null; rest: ClosedWindow[] } {
  if (lock.appLocked) return { entry: null, rest: [...list] }
  const usable = list.filter((window) => !lock.lockedSpaces.includes(window.selection.spaceId))
  return { entry: usable.includes(chosen) ? chosen : null, rest: usable.filter((window) => window !== chosen) }
}

/** A title longer than this is cut: it would make the menu as wide as the screen. */
export const CLOSED_WINDOW_LABEL_MAX = 60

/** The words of one entry of the submenu: the window's name, else the title of the tab it showed (never a private tab's), then its number of tabs. */
export function closedWindowLabel(window: ClosedWindow, tabs: readonly TabItem[]): string {
  const { spaceId } = window.selection
  const shown = tabs.find((tab) => tab.id === window.selection.tabs[spaceId] && tab.spaceId === spaceId && tab.private !== true)
  const words = window.name ?? (shown?.customTitle || shown?.title || t('menu.fenetre-sans-titre'))
  const chars = [...words]
  const title = chars.length > CLOSED_WINDOW_LABEL_MAX ? `${chars.slice(0, CLOSED_WINDOW_LABEL_MAX - 1).join('')}…` : words
  const count = window.tabCount ?? 0
  return tp('menu.fenetre-fermee', count, { title })
}
