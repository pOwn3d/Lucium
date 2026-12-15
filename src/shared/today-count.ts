// The count the header of Today writes (spec § 5.4): the tabs of Today, and those kept in the folders that stand in Today (a folder of two tabs counts for two).
// Pure: the sidebar passes what it draws, so that the number and the rows can not disagree.

import { folderSubtreeIds } from './folders'
import type { Folder } from './model'

/**
 * Whether « Tout archiver » is a button with an icon (its words kept for the bubble and for a screen reader), from what the header measured (spec § 20.3):
 * it turns into the icon when its words do not fit, not at a fixed width of the sidebar, and comes back as soon as the room is there again.
 * @param iconOnly what the header shows now
 * @param room the width of the header (`clientWidth`)
 * @param content the width its content needs (`scrollWidth`) while the words are shown
 * @param needed the width the header needed the last time the words were shown (0: never)
 */
export function archiveAllIconOnly(iconOnly: boolean, room: number, content: number, needed: number): boolean {
  return iconOnly ? room < needed : content > room
}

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
export function todayCount(
  today: ReadonlyArray<{ private?: boolean }>,
  folders: Folder[],
  tabs: ReadonlyArray<{ folderId?: string; private?: boolean }>,
  rootIds: readonly string[],
  /** A normal window lists its private tabs under a title of their own (« Onglets privés · n »): they are not Today's (spec § 19.10). A private window counts them all. */
  privateWindow = false
): TodayCount {
  const counted = (tab: { private?: boolean }): boolean => privateWindow || tab.private !== true
  const inside = new Set(rootIds.flatMap((id) => folderSubtreeIds(folders, id)))
  const inFolders = tabs.filter((tab) => tab.folderId !== undefined && inside.has(tab.folderId) && counted(tab)).length
  return { total: today.filter(counted).length + inFolders, inFolders }
}
