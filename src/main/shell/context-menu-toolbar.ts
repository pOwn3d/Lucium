// The menus of the buttons of the toolbar (context-menus.ts): the pages behind back and forward (kind `nav`) and the actions of « Plus d'actions » (kind `toolbar`).
// The extensions have a popover of their own (renderer/ExtensionsPopover.tsx), not a menu.

import type { MenuItemConstructorOptions } from 'electron'
import type { MenuTarget } from '@shared/ipc'
import { activeTab } from '@shared/sidebar'
import { t } from '@shared/i18n'
import type { StateStore } from '../store'
import type { Browser } from './browser'

/** The most pages the menu of back or forward lists (MENUS.md § 2.7). */
export const NAV_MENU_MAX = 15

/** Long press on back or forward: the page history of the current tab. Without one, no menu at all, not a greyed « Aucune page précédente » (§ 2.7). */
export function navMenuItems(target: Extract<MenuTarget, { kind: 'nav' }>, browser: Browser): MenuItemConstructorOptions[] {
  return browser
    .navigationHistory(target.id)
    .slice(0, NAV_MENU_MAX)
    .map((entry): MenuItemConstructorOptions => ({
      label: (entry.title || entry.url).slice(0, 70),
      sublabel: entry.title ? entry.url.replace(/^https?:\/\//, '').slice(0, 60) : undefined,
      click: () => browser.goToHistoryIndex(entry.index)
    }))
}

// The button « Plus d'actions » (…) of the toolbar: the QR code of the page. The capture is not here (the chief does not want it on the bar): it stays a shortcut, an entry of the File menu and a command of the bar.
// The entries come from the main process's own state (the tab on screen), never from the request.
export function moreMenuItems(target: Extract<MenuTarget, { kind: 'toolbar' }>, browser: Browser, store: StateStore): MenuItemConstructorOptions[] {
  if (target.id !== 'more') return []
  const state = store.get()
  const tab = activeTab(state)
  const page = tab !== undefined && /^https?:/i.test(tab.url) ? tab.url : null
  const items: MenuItemConstructorOptions[] = []
  if (state.settings.qrCode) items.push({ label: t('menu.code-qr-de-cette-page'), enabled: page !== null, click: () => page !== null && browser.openOverlay({ panel: 'qr', text: page }) })
  return items
}
