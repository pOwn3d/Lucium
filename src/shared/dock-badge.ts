// The number on Lucium's Dock icon (setting `dockUnreadBadge`): how many pages say they have something unread, as their tab rows show it (the title of
// the page, shared/tab-messages.ts). Pages are counted, not messages: a mark without a number counts as one page, like a count of 40.

import type { RuntimeState, TabItem } from './model'

export interface BadgeWindow {
  tabs: readonly TabItem[]
  runtime: RuntimeState['tabs']
  privateWindow: boolean
  isLocked: (tab: Pick<TabItem, 'spaceId'>) => boolean
}

/** Pages with something unread over the windows, each once. Nothing of a private window, a private tab or a locked tab shows on the Dock. */
export function unreadPageCount(windows: readonly BadgeWindow[]): number {
  const pages = new Set<string>()
  for (const window of windows) {
    if (window.privateWindow) continue
    for (const tab of window.tabs) {
      if (tab.private === true || window.isLocked(tab)) continue
      const info = window.runtime[tab.id]
      if ((info?.unread ?? 0) > 0 || info?.unreadMark !== undefined) pages.add(tab.id)
    }
  }
  return pages.size
}
