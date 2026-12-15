// The right pane of a split view, when it is picked among the open tabs (command bar opened for « Vue scindée · volet de droite »). The reducer pairs
// two tabs of one space only (`split/create`), and it holds the same state when it refuses: so the choice is made here, before anything is dispatched.
// A plain tab of this space is paired as it is; a tab the split view cannot take (pinned, a favourite's page, private, of another space, already in a
// split view) is opened again as a COPY in this space, same address, never pinned: the original stays where it is, untouched. Pure.

import type { SidebarState } from './model'
import { isListedTab } from './model'
import { opensAsAddress } from './command-bar-private'

export type SplitPartner =
  /** The tab itself joins the tab on screen (`split/create`). */
  | { how: 'pair'; tabId: string }
  /** A new tab at this address, in the space on screen, is the right pane (the main process opens it and pairs it: `submitUrl(url, 'split')`). */
  | { how: 'copy'; url: string }
  /** Nothing can be split: the tab is gone or its page has no address that a tab can be opened at. The bar says so. */
  | { how: 'none' }

/** What choosing the open tab `tabId` as the right pane does, next to the tab on screen `activeId`. `copyOnly` is ⌘↩: a copy, even of a tab that could be paired. */
export function splitPartnerFor(state: Pick<SidebarState, 'tabs' | 'splits'>, activeId: string | undefined, tabId: string, copyOnly = false): SplitPartner {
  const tab = state.tabs.find((t) => t.id === tabId)
  const active = state.tabs.find((t) => t.id === activeId)
  if (!tab) return { how: 'none' }
  const plain = !!active && tab.id !== active.id && tab.spaceId === active.spaceId && !tab.pinned && tab.private !== true && isListedTab(tab) && !state.splits.some((sp) => sp.tabIds.includes(tab.id))
  if (plain && !copyOnly) return { how: 'pair', tabId: tab.id }
  return opensAsAddress(tab.url) ? { how: 'copy', url: tab.url } : { how: 'none' }
}
