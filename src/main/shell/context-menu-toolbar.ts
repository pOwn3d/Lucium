// The menus of the buttons of the toolbar (context-menus.ts): the pages behind back and forward (kind `nav`), the extensions the « button holds
// (kind `extensions`), and the actions of « Plus d'actions » (kind `toolbar`).

import type { MenuItemConstructorOptions } from 'electron'
import type { MenuTarget } from '@shared/ipc'
import { activeTab } from '@shared/sidebar'
import { activeProfileId } from '@shared/profiles'
import { extensionIconUrl, type MenuGlyph } from '@shared/page-menu'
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

// The « button of the toolbar: the extensions that did not fit or were unpinned, then what pins them. The ids come from the page of
// the interface, so only the ones that are loaded are listed.
export function extensionsMenuItems(target: Extract<MenuTarget, { kind: 'extensions' }>, browser: Browser, store: StateStore): MenuItemConstructorOptions[] {
  const state = store.get()
  const loaded = browser.snapshot().extensions
  const wanted = Array.isArray(target.hidden) ? target.hidden : []
  const hidden = wanted.flatMap((id) => loaded.filter((extension) => extension.id === id))
  const unpinned = new Set(state.settings.unpinnedExtensions)
  // The icon the extension has on the bar, drawn by the menu beside its name (the system's menu leaves it out).
  const profileId = activeProfileId(state)
  const iconOf = (extension: { id: string }): { iconUrl: string } => ({ iconUrl: extensionIconUrl(extension.id, profileId) })
  // What only the drawn menu reads (drawn-context-menu.ts `Template`): the name of the block, and an icon of the family before an entry; the system's menu leaves them out.
  const heading = { heading: true }
  const glyph = (name: MenuGlyph): { glyph: string } => ({ glyph: name })
  return [
    ...(hidden.length > 0 ? [{ label: t('menu.extensions'), enabled: false, ...heading } satisfies MenuItemConstructorOptions] : []),
    ...hidden.map((extension): MenuItemConstructorOptions => ({ label: extension.name, ...iconOf(extension), click: () => void browser.activateExtension(extension.id).catch((error: unknown) => console.error(`[menu] cannot open ${extension.name}:`, error)) })),
    ...(hidden.length > 0 ? ([{ type: 'separator' }] satisfies MenuItemConstructorOptions[]) : []),
    {
      label: t('ctx.epingler-a-la-barre-d-outils'),
      enabled: loaded.length > 0,
      ...glyph('pin'),
      submenu: loaded.map((extension): MenuItemConstructorOptions => ({ label: extension.name, type: 'checkbox', checked: !unpinned.has(extension.id), ...iconOf(extension), click: () => browser.setExtensionPinned(extension.id, unpinned.has(extension.id)) }))
    },
    { type: 'separator' },
    { label: t('menu.gerer-les-extensions'), ...glyph('settings'), click: () => browser.openOverlay({ panel: 'settings', pane: 'tools', anchor: 'extensions' }) }
  ]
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
