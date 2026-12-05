// A click on the notification a page showed brings its tab to the front. Electron tells the main process nothing of such a click (only the page's own
// `Notification` gets the event), so a preload relays it (src/preload/notification-click.ts). The message carries nothing: the main process knows the
// tab from the sender, and judges it here. No runtime import: the preload is built with everything this file reaches.

import type { SidebarState, TabItem } from './model'

export const NOTIFICATION_CLICK = 'lucium:page-notification:click'

export interface NotificationClickWindow {
  privateWindow: boolean
  isLocked: (tab: Pick<TabItem, 'spaceId'>) => boolean
}

/** The tab to show for a click, or null: an id that is no tab of this window, a private tab or window, a locked tab. */
export function notificationClickTab(state: Pick<SidebarState, 'tabs'>, tabId: string, window: NotificationClickWindow): string | null {
  const tab = state.tabs.find((t) => t.id === tabId)
  if (!tab || window.privateWindow || tab.private === true || window.isLocked(tab)) return null
  return tab.id
}
