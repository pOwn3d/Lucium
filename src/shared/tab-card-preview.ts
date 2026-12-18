// Which of the chosen actions the card of a tab offers, told from the state alone: the preview of the settings (renderer/TabCardSettings.tsx) has no
// menu to ask. The card itself takes them from the right-click menu (main/shell/tab-card-actions.ts): a test there holds the two together. « Mettre en
// veille » is kept for the tab on screen, whose card leaves it out: the preview shows the card of a tab of the list (mockup J04).

import { isBookmarkUrl } from './bookmarks'
import type { SidebarState, TabItem, TabRuntime } from './model'
import { isReadLaterUrl } from './read-later'
import { splitFor } from './sidebar-selectors'
import type { TabCardActionId } from './tab-card'

export function tabCardPreview(state: SidebarState, tab: TabItem, runtime: TabRuntime | undefined, window: { privateWindow: boolean; shareSheet: boolean }): TabCardActionId[] {
  const { settings } = state
  const { privateWindow, shareSheet } = window
  const awake = runtime?.awake === true
  const applies: Record<TabCardActionId, () => boolean> = {
    pin: () => true,
    sleep: () => true,
    copy: () => true,
    duplicate: () => true,
    reload: () => awake,
    mute: () => awake && (runtime.muted || runtime.audible),
    readLater: () => !privateWindow && isReadLaterUrl(tab.url),
    bookmark: () => !privateWindow && settings.bookmarkManager && isBookmarkUrl(tab.url),
    split: () => (splitFor(state, tab.id)?.tabIds.length ?? 0) < 4,
    little: () => !privateWindow && tab.private !== true,
    move: () => state.spaces.length > 1,
    remind: () => !privateWindow && settings.tabReminders && isReadLaterUrl(tab.url),
    archive: () => !tab.pinned,
    share: () => shareSheet
  }
  return settings.tabCardActions.filter((id) => applies[id]())
}
