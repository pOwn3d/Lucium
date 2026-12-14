// Converts Zen's session file (`zen-sessions.jsonlz4` in a profile) into Lucium's model: spaces, essentials (Lucium's favorites),
// pinned tabs and folders. The shape was established from the published source of Zen 1.26b (MPL-2.0, see docs/fonctions.md); no code
// of it is here. The file carries no version number, so what is not the expected shape is refused, and every access is defensive.

import { createHash } from 'node:crypto'
import { t } from '@shared/i18n'
import { MAX_IMPORTED_FAVORITES, MAX_IMPORTED_FOLDERS, MAX_IMPORTED_LINKS, MAX_IMPORTED_SPACES } from '@shared/import-sources'
import type { Favorite, Folder, Space, TabItem } from '@shared/model'
import { isRecord } from '@shared/record'
import type { Ctx } from '@shared/sidebar'
import { cleanTheme, rgbToHex, themeFromHue, type SpaceTheme } from '@shared/theme'
import { folderName, isWebUrl, linkTitle } from './limits'

/** From the file's own id and nothing else: a second import names the same things the same way, and `import/merge` leaves them alone. */
export function zenId(kind: 'space' | 'folder' | 'tab', id: string): string {
  return `zen-${createHash('sha256').update(`${kind}:${id}`).digest('hex').slice(0, 24)}`
}

export interface ZenImport {
  spaces: Space[]
  tabs: TabItem[]
  folders: Folder[]
  favorites: Favorite[]
  report: {
    /** Open tabs that are neither pinned nor essential: not part of what is imported. */
    unpinned: number
    /** Split views of pinned tabs or essentials: the tabs come in, the layout does not. */
    splits: number
    /** Tab groups that are not folders: same. */
    tabGroups: number
    skipped: number
    overLimit: number
  }
}

const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : [])
const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null)

/** A colour of a space: `[r, g, b]` (0-255), or the text the person typed for a custom one. */
const colorOf = (value: unknown): string | null => {
  if (typeof value === 'string') return /^#[0-9a-f]{6}$/i.test(value) ? value : null
  if (!Array.isArray(value) || value.length < 3 || !value.slice(0, 3).every((c) => typeof c === 'number' && Number.isFinite(c))) return null
  const [r, g, b] = value as number[]
  return rgbToHex({ r: r!, g: g!, b: b! })
}

/** The space's gradient, or null when it has none (the caller then spreads hues so that spaces stay apart). */
function themeOf(theme: unknown): SpaceTheme | null {
  if (!isRecord(theme)) return null
  const dots = records(theme['gradientColors'])
  // The primary colour leads: the derived colours of a theme follow the first one.
  const ordered = [...dots.filter((d) => d['isPrimary'] === true), ...dots.filter((d) => d['isPrimary'] !== true)]
  const colors = ordered.map((d) => colorOf(d['c'])).filter((c): c is string => c !== null)
  if (colors.length === 0) return null
  const texture = typeof theme['texture'] === 'number' ? theme['texture'] : 0
  return cleanTheme({
    baseColors: colors,
    harmony: 'custom',
    intensity: typeof theme['opacity'] === 'number' ? theme['opacity'] : 1,
    overlay: texture > 0 ? 'grain' : 'none',
    noise: texture
  })
}

/** An emoji, as it is; Zen also stores the path of one of its drawings there, which is nothing Lucium can show. */
const emojiOf = (icon: unknown): string => (typeof icon === 'string' && icon.length > 0 && icon.length <= 16 && !/[/.]/.test(icon) ? icon : '✨')

/** The page a tab shows: `index` counts its history from 1. */
const currentEntry = (tab: Record<string, unknown>): Record<string, unknown> => {
  const entries = records(tab['entries'])
  const index = typeof tab['index'] === 'number' ? tab['index'] - 1 : entries.length - 1
  return entries[index] ?? entries[entries.length - 1] ?? {}
}

/** Null when this is not a session file of the shape known here. */
export function convertZenSession(raw: unknown, ctx: Ctx): ZenImport | null {
  if (!isRecord(raw) || !Array.isArray(raw['spaces']) || !Array.isArray(raw['tabs'])) return null
  const rawSpaces = records(raw['spaces']).filter((s) => text(s['uuid']) !== null)
  if (rawSpaces.length === 0 && raw['spaces'].length > 0) return null

  const result: ZenImport = { spaces: [], tabs: [], folders: [], favorites: [], report: { unpinned: 0, splits: 0, tabGroups: 0, skipped: 0, overLimit: Math.max(0, rawSpaces.length - MAX_IMPORTED_SPACES) } }
  const spaceIds = new Map<string, string>()
  rawSpaces.slice(0, MAX_IMPORTED_SPACES).forEach((rawSpace, index) => {
    const uuid = rawSpace['uuid'] as string
    if (spaceIds.has(uuid)) return
    const space: Space = {
      id: zenId('space', uuid),
      name: folderName(rawSpace['name'], t('import.espace-n', { n: index + 1 })),
      emoji: emojiOf(rawSpace['icon']),
      theme: themeOf(rawSpace['theme']) ?? themeFromHue((250 + index * 47) % 360),
      profileId: 'default'
    }
    spaceIds.set(uuid, space.id)
    result.spaces.push(space)
  })
  const firstSpace = result.spaces[0]?.id
  if (firstSpace === undefined) return result

  const rawTabs = records(raw['tabs'])
  /** The space of the first tab of each group: a folder that names no space sits where its tabs are. */
  const spaceOfGroup = new Map<string, string>()
  for (const tab of rawTabs) {
    const group = text(tab['groupId'])
    const space = spaceIds.get(text(tab['zenWorkspace']) ?? '')
    if (group !== null && space !== undefined && !spaceOfGroup.has(group)) spaceOfGroup.set(group, space)
  }

  // Parents come before their children in the file (the order of the sidebar), so a folder can only sit in one already read: no cycle.
  const folders = new Map<string, Folder>()
  /** The folder holding each split view group, which the file lists among the folders. */
  const splitParents = new Map<string, string>()
  for (const rawFolder of records(raw['folders'])) {
    const id = text(rawFolder['id'])
    if (id === null) continue
    const parent = folders.get(text(rawFolder['parentId']) ?? '')
    if (rawFolder['splitViewGroup'] === true) {
      const holder = text(rawFolder['parentId'])
      if (holder !== null) splitParents.set(id, holder)
      continue
    }
    if (folders.has(id)) continue
    if (result.folders.length >= MAX_IMPORTED_FOLDERS) {
      // Its tabs still come in, as pinned tabs of the space.
      result.report.overLimit++
      continue
    }
    const folder: Folder = {
      id: zenId('folder', id),
      spaceId: parent?.spaceId ?? spaceIds.get(text(rawFolder['workspaceId']) ?? '') ?? spaceOfGroup.get(id) ?? firstSpace,
      name: folderName(rawFolder['name']),
      collapsed: rawFolder['collapsed'] === true,
      ...(parent ? { parentId: parent.id } : {})
    }
    folders.set(id, folder)
    result.folders.push(folder)
  }

  const plainGroups = new Set(records(raw['groups']).filter((g) => g['splitView'] !== true).map((g) => text(g['id'])).filter((id): id is string => id !== null))
  const groupsLeft = new Set<string>()
  const keptIds = new Set<string>()
  const tabIds = new Set<string>()
  const favoriteUrls = new Set<string>()

  for (const tab of rawTabs) {
    // The placeholder of an empty folder, and a preview opened over a page: neither is a tab the person keeps.
    if (tab['zenIsEmpty'] === true || tab['zenIsGlance'] === true) continue
    const essential = tab['zenEssential'] === true
    if (!essential && tab['pinned'] !== true) {
      result.report.unpinned++
      continue
    }
    const entry = currentEntry(tab)
    const initialState = isRecord(tab['_zenPinnedInitialState']) ? tab['_zenPinnedInitialState'] : {}
    const initial = isRecord(initialState['entry']) ? initialState['entry'] : {}
    const current = isWebUrl(entry['url']) ? entry['url'] : null
    // Where the pinned tab goes back to; the page it shows now may be another one.
    const home = isWebUrl(initial['url']) ? initial['url'] : current
    if (home === null) {
      result.report.skipped++
      continue
    }
    const label = text(tab['zenStaticLabel'])
    const syncId = text(tab['zenSyncId'])

    if (essential) {
      if (favoriteUrls.has(home)) continue
      if (result.favorites.length >= MAX_IMPORTED_FAVORITES) {
        result.report.overLimit++
        continue
      }
      favoriteUrls.add(home)
      result.favorites.push({ id: ctx.newId(), profileId: 'default', url: home, title: linkTitle(label ?? text(initial['title']) ?? (current === home ? entry['title'] : null), home) })
      if (syncId !== null) keptIds.add(syncId)
      continue
    }

    const group = text(tab['groupId'])
    const folder = group === null ? undefined : folders.get(splitParents.get(group) ?? group)
    const spaceId = folder?.spaceId ?? spaceIds.get(text(tab['zenWorkspace']) ?? '') ?? firstSpace
    const id = zenId('tab', syncId ?? `${spaceId}:${folder?.id ?? ''}:${home}`)
    if (tabIds.has(id)) {
      result.report.skipped++
      continue
    }
    if (result.tabs.length >= MAX_IMPORTED_LINKS) {
      result.report.overLimit++
      continue
    }
    tabIds.add(id)
    if (syncId !== null) keptIds.add(syncId)
    if (group !== null && !folder && plainGroups.has(group)) groupsLeft.add(group)
    const url = current ?? home
    const accessed = tab['lastAccessed']
    result.tabs.push({
      id,
      spaceId,
      url,
      title: linkTitle(label ?? (current !== null ? entry['title'] : initial['title']), url),
      pinned: true,
      anchorUrl: home,
      folderId: folder?.id,
      createdAt: ctx.now,
      lastActiveAt: typeof accessed === 'number' && accessed > 0 && accessed <= ctx.now ? accessed : ctx.now
    })
  }

  result.report.tabGroups = groupsLeft.size
  result.report.splits = records(raw['splitViewData']).filter((split) => Array.isArray(split['tabs']) && split['tabs'].some((id) => typeof id === 'string' && keptIds.has(id))).length
  return result
}
