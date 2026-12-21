// The card of a closed folder (mockups I01 and I02): every tab of the folder, sub-folders included, in the order the sidebar draws them, and the search
// that narrows them. Pure: no Electron, no DOM.

import { isListedTab, tabName, type Folder, type TabItem } from './model'
import { splitAddress } from './hover-card'
import { folderSubtreeIds } from './folders'

export type FolderCardRow =
  | { kind: 'folder'; id: string; name: string }
  | { kind: 'tab'; id: string; title: string; host: string; url: string; faviconUrl?: string }

/** Lower case without accents: « Été » and « ete » are the same word. */
export const foldText = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * The rows of the card of `folderId`: its own tabs first, then each sub-folder as a heading followed by its tabs, as the sidebar draws them
 * (SidebarRows.tsx / Sidebar.tsx `folderTree`). A folder that is its own ancestor (a damaged state) is not walked twice.
 */
export function folderCardRows(state: { tabs: readonly TabItem[]; folders: readonly Folder[] }, folderId: string): FolderCardRow[] {
  const rows: FolderCardRow[] = []
  const seen = new Set<string>()
  const walk = (id: string, heading: Folder | null): void => {
    if (seen.has(id)) return
    seen.add(id)
    if (heading) rows.push({ kind: 'folder', id: heading.id, name: heading.name })
    for (const tab of state.tabs) {
      if (tab.folderId === id && tab.pinned && isListedTab(tab)) rows.push({ kind: 'tab', id: tab.id, title: tabName(tab), host: splitAddress(tab.url).host, url: tab.url, ...(tab.faviconUrl ? { faviconUrl: tab.faviconUrl } : {}) })
    }
    for (const child of state.folders) if (child.parentId === id) walk(child.id, child)
  }
  walk(folderId, null)
  return rows
}

export const tabRows = (rows: readonly FolderCardRow[]): Extract<FolderCardRow, { kind: 'tab' }>[] => rows.filter((row): row is Extract<FolderCardRow, { kind: 'tab' }> => row.kind === 'tab')

/**
 * The rows whose title or address holds `query` (without case or accents). A sub-folder heading stays only above a tab that stays. An empty query keeps all.
 */
export function filterFolderCardRows(rows: readonly FolderCardRow[], query: string): FolderCardRow[] {
  const wanted = foldText(query.trim())
  if (!wanted) return [...rows]
  const kept: FolderCardRow[] = []
  let heading: FolderCardRow | null = null
  for (const row of rows) {
    if (row.kind === 'folder') {
      heading = row
      continue
    }
    if (!foldText(`${row.title}\n${row.url}`).includes(wanted)) continue
    if (heading) kept.push(heading)
    heading = null
    kept.push(row)
  }
  return kept
}

/** `text` cut in runs, the ones that hold `query` (without case or accents) marked: the card draws them with a tint and never with colour alone. */
export function highlightParts(text: string, query: string): { text: string; match: boolean }[] {
  const wanted = foldText(query.trim())
  if (!wanted) return [{ text, match: false }]
  // Each character folds on its own, so that every folded position maps back to the character it came from.
  let folded = ''
  const origin: number[] = []
  let at = 0
  for (const char of text) {
    const piece = foldText(char)
    for (let i = 0; i < piece.length; i++) origin.push(at)
    folded += piece
    at += char.length
  }
  const parts: { text: string; match: boolean }[] = []
  let from = 0
  for (let index = folded.indexOf(wanted); index !== -1; index = folded.indexOf(wanted, index + wanted.length)) {
    const start = origin[index]!
    const lastChar = origin[index + wanted.length - 1]!
    const end = lastChar + (String.fromCodePoint(text.codePointAt(lastChar)!).length)
    if (start < from) continue
    if (start > from) parts.push({ text: text.slice(from, start), match: false })
    parts.push({ text: text.slice(start, end), match: true })
    from = end
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false })
  return parts.length > 0 ? parts : [{ text, match: false }]
}

/** The card of `folderId` may show `tabId` only if that tab is in the folder or one inside it: the main process checks it again before showing the tab. */
export function folderHoldsTab(state: { tabs: readonly TabItem[]; folders: readonly Folder[] }, folderId: string, tabId: string): boolean {
  const tab = state.tabs.find((entry) => entry.id === tabId)
  return tab?.folderId !== undefined && folderSubtreeIds([...state.folders], folderId).includes(tab.folderId)
}

/**
 * The tab to put on screen when `tabId` is picked on the card of `folderId`, or null when the pick is refused: the tab must be in that folder or one
 * inside it, and not in a locked space. The folder itself is never opened by it.
 */
export function folderCardTabToSelect(state: { tabs: readonly TabItem[]; folders: readonly Folder[] }, folderId: string, tabId: string, isLocked: (tab: TabItem) => boolean): string | null {
  const tab = state.tabs.find((entry) => entry.id === tabId)
  return tab && folderHoldsTab(state, folderId, tabId) && !isLocked(tab) ? tab.id : null
}
