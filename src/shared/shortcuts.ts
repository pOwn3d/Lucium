// The actions of the Shortcuts app of macOS (native/shortcuts/): open an address, new tab, read the open tabs, and the Focus filter
// that shows a space. Pure; main/shell/shortcuts.ts
// runs them. The extension sends `lucium://shortcut?reply=<uuid>&action=…` and reads the answer on a pasteboard named after that number.
//
// THREAT MODEL. The request is an address: anyone who can make the system open one can send it (see automation-url.ts). So:
//   - it obeys the same switch as the commands by address (`urlAutomation`, off by default), and a locked application takes none;
//   - opening an address or a new tab is what `lucium://open` and `lucium://new-tab` already allow, with the same checks;
//   - the Focus filter only selects a space, as a click on it does (a locked space stays locked), and is answered the same whether the name
//     matches or not: the answer does not tell which spaces exist;
//   - reading the tabs gives titles and addresses away: each request asks in a native box, and only an explicit yes answers. The box says that
//     Lucium cannot tell which application asks, and only the tabs counted in it can be given: the list is taken before the question;
//   - no private tab, nothing of a space set to be locked (unlocked now or not), no file or internal page, no login inside an address;
//   - the answer goes to a pasteboard of the session, named by the application itself after the number of the request (never the general
//     one, which the system may carry to other devices), and is taken off after a moment. Nothing leaves the machine by Lucium.

import { automationAddress, AUTOMATION_URL_MAX } from './automation-url'
import { tabName, type SidebarState } from './model'
import { spotlightLockedSpaces } from './spotlight'

const START = 'lucium://shortcut'
/** The same prefix in native/shortcuts/main.swift and reply.m. */
export const SHORTCUT_REPLY_PREFIX = 'app.lucium.browser.shortcuts.'
/** How long the box waits: shorter than the wait of the extension (main.swift, `replyWait`). */
export const SHORTCUT_CONFIRM_MS = 25_000
/** How long an answer stays on its pasteboard when nobody takes it. */
export const SHORTCUT_REPLY_TTL_MS = 30_000
export const SHORTCUT_TABS_MAX = 1000
const TITLE_MAX = 300

export type ShortcutRequest = { action: 'open'; url: string } | { action: 'new-tab' } | { action: 'tabs' } | { action: 'focus'; space: string }
export type ShortcutRefusal = 'disabled' | 'locked' | 'invalid' | 'declined' | 'busy'
export interface ShortcutTab {
  title: string
  url: string
}
/** A tab that may be read, with its number in Lucium, which never leaves it: it tells the same tab again after the box. */
export interface ReadableTab extends ShortcutTab {
  id: string
}
export type ShortcutReply = { ok: true; tabs?: ShortcutTab[] } | { ok: false; reason: ShortcutRefusal }

export const isShortcutUrl = (url: string): boolean => {
  const lower = url.slice(0, START.length + 1).toLowerCase()
  return lower === START || lower === `${START}?` || lower === `${START}/`
}

export const shortcutReplyName = (id: string): string => `${SHORTCUT_REPLY_PREFIX}${id}`

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Where to answer, or null when the address does not say it in one clear way. */
export function shortcutReplyId(raw: string): string | null {
  if (!isShortcutUrl(raw) || !URL.canParse(raw)) return null
  const ids = new URL(raw).searchParams.getAll('reply')
  return ids.length === 1 && UUID.test(ids[0]!) ? ids[0]! : null
}

/** What is asked, or null for anything that is not exactly one of the four actions with its own parameters. */
export function parseShortcutRequest(raw: string): ShortcutRequest | null {
  if (shortcutReplyId(raw) === null || raw.length > AUTOMATION_URL_MAX || raw !== raw.trim()) return null
  const url = new URL(raw)
  if (url.username !== '' || url.password !== '' || url.port !== '' || url.hash !== '' || (url.pathname !== '' && url.pathname !== '/')) return null
  const given = [...url.searchParams]
  const action = url.searchParams.get('action')
  const own = action === 'open' ? ['url'] : action === 'focus' ? ['space'] : []
  const names = ['reply', 'action', ...own]
  if (given.length !== names.length || !names.every((name) => url.searchParams.has(name))) return null
  if (action === 'new-tab' || action === 'tabs') return { action }
  if (action === 'focus') {
    const space = url.searchParams.get('space')!.trim()
    return space === '' ? null : { action, space }
  }
  if (action !== 'open') return null
  const address = automationAddress(url.searchParams.get('url'))
  return address ? { action, url: address } : null
}

const spaceKey = (name: string): string => name.normalize('NFC').trim().toLowerCase()

/** The space of that name, whatever its case; the first of the list when two share it. */
export function shortcutSpace(spaces: readonly { id: string; name: string }[], name: string): string | null {
  return spaces.find((space) => spaceKey(space.name) === spaceKey(name))?.id ?? null
}

/** The open tabs an action may read: title and address of each, under the rules above. */
export function shortcutTabs(state: SidebarState): ReadableTab[] {
  const locked = spotlightLockedSpaces(state)
  const spaces = new Set(state.spaces.map((space) => space.id))
  const out: ReadableTab[] = []
  for (const tab of state.tabs) {
    if (out.length >= SHORTCUT_TABS_MAX) break
    if (tab.private === true || locked.has(tab.spaceId) || !spaces.has(tab.spaceId) || !URL.canParse(tab.url)) continue
    const url = new URL(tab.url)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue
    url.username = ''
    url.password = ''
    out.push({ id: tab.id, title: Array.from(tabName(tab)).slice(0, TITLE_MAX).join(''), url: url.href })
  }
  return out
}
