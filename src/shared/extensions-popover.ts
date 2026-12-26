// The rows of the popover of the « Extensions » button (renderer/ExtensionsPopover.tsx): one row for each extension of the profile on screen, with its
// icon, its name, whether it is switched on, and whether its icon is pinned to the toolbar. Pure rules: the component only draws them.

import type { ExtensionInfo } from './ipc'
import { matchPattern } from './extension-access'
import { withPinned } from './extension-overflow'
import { extensionIconUrl, menuIconUrl } from './page-menu'

export interface ExtensionRow {
  id: string
  name: string
  /** Switched off in this profile: the row is dimmed and opens nothing, but the icon can still be pinned or unpinned. */
  enabled: boolean
  /** The icon stands on the toolbar (it is not in the `unpinnedExtensions` list). */
  pinned: boolean
  /** The icon of the extension, only when the address is the strict one of the extension library (`menuIconUrl`); else the row draws the initial. */
  iconUrl: string | undefined
  /** What the manifest says of the site on screen: it acts on its own there (`site`), or only once clicked (`click`). Absent when neither is said. */
  access?: 'site' | 'click'
}

const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [])

/** The sites a manifest reaches: its host permissions (or the host patterns among its permissions, manifest 2) and the pages of its content scripts. */
export function declaredAccess(manifest: unknown): { hosts: string[]; activeTab: boolean } {
  const m = (typeof manifest === 'object' && manifest !== null ? manifest : {}) as { permissions?: unknown; host_permissions?: unknown; content_scripts?: unknown }
  const scripts = Array.isArray(m.content_scripts) ? m.content_scripts.flatMap((s) => list((s as { matches?: unknown } | null)?.matches)) : []
  const permissions = list(m.permissions)
  const hosts = [...list(m.host_permissions), ...permissions.filter((p) => p === '<all_urls>' || p.includes('://')), ...scripts]
  return { hosts: [...new Set(hosts)], activeTab: permissions.includes('activeTab') }
}

/** What is said of the site on screen. Lucium restricts nothing here: it reads what the manifest asks, and says nothing for a page that is no web page. */
export function accessOn(access: ExtensionInfo['siteAccess'], url: string | undefined): 'site' | 'click' | undefined {
  if (!access || !url || !/^https?:\/\//i.test(url)) return undefined
  if (access.hosts.some((pattern) => matchPattern(pattern, url))) return 'site'
  return access.activeTab ? 'click' : undefined
}

/**
 * The extensions of `profileId`, each once (an extension of a folder is loaded in every profile, and the list holds a copy for each), pinned first, then in the
 * alphabetical order of their names. An extension that is not in this profile is not shown: its icon would be the one of another profile's copy.
 */
export function extensionRows(extensions: readonly Pick<ExtensionInfo, 'id' | 'name' | 'enabled' | 'profileId' | 'siteAccess'>[], profileId: string, unpinned: readonly string[], url?: string): ExtensionRow[] {
  const seen = new Set<string>()
  const rows: ExtensionRow[] = []
  for (const extension of extensions) {
    if (extension.profileId !== profileId || seen.has(extension.id)) continue
    seen.add(extension.id)
    const access = extension.enabled ? accessOn(extension.siteAccess, url) : undefined
    rows.push({ ...(access ? { access } : {}), id: extension.id, name: extension.name, enabled: extension.enabled, pinned: !unpinned.includes(extension.id), iconUrl: menuIconUrl(extensionIconUrl(extension.id, profileId)) })
  }
  // The pinned ones first, then the others; each group in alphabetical order of the name (the designer's answer of card 1775). `sort` is stable, so two
  // extensions of the same name keep the order of the list.
  return rows.sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }))
}

/** The settings patch of a click on the pin of a row: pinned goes off the list of unpinned extensions, unpinned goes on it. */
export function pinPatch(unpinned: readonly string[], row: Pick<ExtensionRow, 'id' | 'pinned'>): { unpinnedExtensions: string[] } {
  return { unpinnedExtensions: withPinned(unpinned, row.id, !row.pinned) }
}

/** The letter drawn in place of an icon that is missing or does not load. */
export function extensionInitial(name: string): string {
  return (Array.from(name.trim())[0] ?? '·').toUpperCase()
}
