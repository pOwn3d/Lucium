// The « Privé » mode of the command bar and ⇧⌘↵ (Ctrl+Shift+Enter away from macOS): which lines have a page that can open in a private tab, which are
// not offered while the mode is on, and what the preview says. Pure: the bar draws it, the main process checks the setting and the window again.

import type { SidebarState } from './model'
import type { Candidate } from './command-bar-types'
import type { CandidatePreview } from './command-bar-preview'
import { formatAccelerator } from './keybindings'
import type { PlatformId } from './platform'
import { t } from './i18n'

/**
 * What a private tab is given for a line (an address, or the words of a search), or null for a line with no page of its own: a command, a space, a
 * window, a site search not yet typed. A caller that gets null opens nothing: it never falls back to an ordinary opening.
 */
export function privatePageOf(candidate: Candidate, state: Pick<SidebarState, 'archive' | 'readLater' | 'bookmarks'>): string | null {
  switch (candidate.kind) {
    case 'open':
    case 'history':
    case 'tab':
      return candidate.url
    case 'suggestion':
      return candidate.query
    case 'archived':
      return state.archive.find((entry) => entry.id === candidate.archivedId)?.url ?? null
    case 'readlater':
      return state.readLater.find((item) => item.id === candidate.readLaterId)?.url ?? null
    case 'bookmark':
      return state.bookmarks.find((bookmark) => bookmark.id === candidate.bookmarkId)?.url ?? null
    default:
      return null
  }
}

/** The lines that open a page which cannot be made private (its session or its place is its own): not listed while the mode is on. */
const NEVER_PRIVATE = new Set<Candidate['kind']>(['session', 'container', 'workview', 'omnibox', 'webpanel'])

export const listedInPrivateMode = (candidate: Candidate): boolean => !NEVER_PRIVATE.has(candidate.kind)

/** Whether Enter on a line opens a private tab while the mode is on: the line of an open tab goes to that tab, nothing is opened. */
export const opensPrivately = (candidate: Candidate, state: Pick<SidebarState, 'archive' | 'readLater' | 'bookmarks'>): boolean =>
  candidate.kind !== 'tab' && privatePageOf(candidate, state) !== null

/** ⇧⌘↵ as the system writes it. */
export function privatePress(platform: PlatformId): string {
  if (platform === 'darwin') return '⇧⌘↵'
  return formatAccelerator('CmdOrCtrl+Shift+Enter', platform).replace(/Enter$/, t('platform.entree'))
}

/**
 * The preview of a line, with what the private mode changes: while it is on, Enter says it opens privately and the keys that would say otherwise go
 * (⇧⌫, which forgets a page, stays); while it is only available, ⇧⌘↵ is listed.
 */
export function privatePreview(preview: CandidatePreview, candidate: Candidate, state: Pick<SidebarState, 'archive' | 'readLater' | 'bookmarks'>, on: boolean, platform: PlatformId): CandidatePreview {
  if (privatePageOf(candidate, state) === null) return preview
  if (!on) return { ...preview, keys: [...preview.keys, { keys: privatePress(platform), label: t('cmd.ouvrir-en-prive') }] }
  if (!opensPrivately(candidate, state)) return preview
  const forget = formatAccelerator('Shift+Backspace', platform)
  return {
    ...preview,
    // An address or a search says « Dans cet onglet » or the like, which is not where it goes any more.
    chips: candidate.kind === 'open' ? [] : preview.chips,
    keys: [{ keys: '↵', label: t('cmd.ouvrir-en-prive') }, ...preview.keys.filter((key) => key.keys === forget)]
  }
}
