// The account of an import of a sidebar of spaces, written for the person who ran it: what came in, what an earlier import had already brought,
// what was left out and why. Pure: the main process counts, this turns the counts into the sentences the import sheet shows.

import { t } from './i18n'
import { MAX_IMPORTED_LINKS, counted, countText, importSource, type ImportCategory } from './import-sources'

export interface ArcCounts {
  /** Which parts the user asked for. */
  asked: readonly ImportCategory[]
  /** New in this run (not counting what an earlier import left in the sidebar). */
  spaces: number
  tabs: number
  folders: number
  favorites: number
  splits: number
  /** Spaces, tabs, folders, favorites and split views that an earlier import (or the same file read twice) had already brought: left as the user has them. */
  present: number
  /** Tab groups of the file: the tabs came in, the group did not. */
  tabGroups: number
  skipped: number
  overLimit: number
  /** Pages of the history file, and how many were added or updated. */
  history: { read: number; added: number } | null
  /** Parts asked for whose file was not found. */
  missing: readonly ImportCategory[]
  /** A browser that also has bookmarks and keeps more than pinned tabs in its session file: what its account says on top. Absent for the others. */
  zen?: {
    /** New pinned tabs made of bookmarks, and their new folders: not part of the counts above, which follow the other browser's sidebar. */
    bookmarks: number
    bookmarkFolders: number
    /** The space those tabs go to, and whether this import makes it. */
    bookmarkSpace?: { name: string; added: boolean }
    /** Open tabs that are not pinned, left where they are. */
    unpinned: number
    /** Bookmarks met twice in a folder, kept once. */
    duplicates: number
  }
}

/**
 * The headline and the detail lines of an import of a sidebar. With `preview`, the headline is the question put before anything is written.
 * `source` is the name the import sheet shows for the browser (its application's own name on this Mac, or the generic label).
 */
export function arcSummary(c: ArcCounts, preview = false, source = importSource('arc')?.name ?? ''): { message: string; details: string[] } {
  const parts: string[] = []
  if (c.asked.includes('sidebar')) {
    if (c.zen) parts.push(counted('arc-summary.spaces', c.spaces), counted('import-summary.pinned', c.tabs), counted('import-summary.folder', c.folders), counted('arc-summary.favorites', c.favorites))
    else parts.push(counted('arc-summary.spaces', c.spaces), counted('arc-summary.tabs', c.tabs), counted('import-summary.folder', c.folders), counted('arc-summary.favorites', c.favorites), counted('arc-summary.splits', c.splits))
  }
  if (c.zen && c.asked.includes('bookmarks')) {
    parts.push(counted('preview-summary.bookmark', c.zen.bookmarks))
    // Without the spaces (a bookmarks file the person picked), the folders are the bookmarks' own.
    if (!c.asked.includes('sidebar')) parts.push(counted('import-summary.folder', c.zen.bookmarkFolders))
  }
  if (c.history) parts.push(counted('import-summary.history', c.history.added))
  const nothingNew = c.spaces + c.tabs + c.folders + c.favorites + c.splits + (c.zen?.bookmarks ?? 0) + (c.zen?.bookmarkFolders ?? 0) + (c.history?.added ?? 0) === 0
  const message =
    nothingNew && c.present > 0 ? t('arc-summary.nothing-new', { source }) : t(preview ? 'arc-summary.preview-headline' : 'arc-summary.headline', { source, parts: parts.join(', ') })

  const details: string[] = []
  const space = c.zen?.bookmarkSpace
  if (space) details.push(t(space.added ? 'zen-summary.bookmark-space' : 'import.les-nouveaux-signets-rejoignent-l-espace-name', { name: space.name }))
  if (c.present > 0) details.push(counted('arc-summary.present', c.present))
  if (c.tabGroups > 0) details.push(counted('arc-summary.tab-groups', c.tabGroups))
  if (c.skipped > 0) details.push(counted(c.zen ? 'zen-summary.skipped' : 'arc-summary.skipped', c.skipped))
  if (c.zen && c.zen.unpinned > 0) details.push(counted('zen-summary.unpinned', c.zen.unpinned))
  if (c.zen && c.splits > 0) details.push(counted('zen-summary.splits', c.splits))
  if (c.zen && c.zen.duplicates > 0) details.push(counted('import.doublons', c.zen.duplicates))
  if (c.overLimit > 0) details.push(counted('import-summary.over-limit', c.overLimit, { limit: countText(MAX_IMPORTED_LINKS) }))
  if (c.history) details.push(t('arc-summary.history-detail', { read: counted('arc-summary.pages-read', c.history.read), added: counted('arc-summary.pages-added', c.history.added) }))
  if (c.missing.includes('history')) details.push(t('arc-summary.history-missing'))
  return { message, details }
}
