// The count the header of Today writes (spec § 5.4): the tabs of Today, and those kept in the folders that stand in Today (a folder of two tabs counts for two).
// Pure: the sidebar passes what it draws, so that the number and the rows can not disagree.

import { folderSubtreeIds } from './folders'
import type { Folder } from './model'

/** Under this width of the sidebar « Tout archiver » is a button with an icon, its words kept for the bubble and for a screen reader (spec § 5.4). */
export const ARCHIVE_ALL_ICON_BELOW = 240

/** Whether the sidebar is narrow enough for the icon button. */
export const isNarrowSidebar = (width: number): boolean => width < ARCHIVE_ALL_ICON_BELOW

export interface TodayCount {
  /** The tabs of Today, the ones in its folders included. */
  total: number
  /** Of them, the tabs in its folders (the folders inside a folder count too). */
  inFolders: number
}

/**
 * @param today the tabs of Today, loose ones
 * @param folders the folders of the space
 * @param tabs the tabs the sidebar lists (a tab in a folder has its `folderId`)
 * @param rootIds the root folders that stand in Today (at its start or under its tabs), not those of the pinned part above
 */
export function todayCount(today: readonly unknown[], folders: Folder[], tabs: ReadonlyArray<{ folderId?: string }>, rootIds: readonly string[]): TodayCount {
  const inside = new Set(rootIds.flatMap((id) => folderSubtreeIds(folders, id)))
  const inFolders = tabs.filter((tab) => tab.folderId !== undefined && inside.has(tab.folderId)).length
  return { total: today.length + inFolders, inFolders }
}
