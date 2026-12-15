// The menus of the buttons of the toolbar (context-menus.ts): the pages behind back and forward (kind `nav`), the extensions the « button holds
// (kind `extensions`), and the modes of « Contraste de la page » (kind `readable`).

import type { BrowserWindow, MenuItemConstructorOptions } from 'electron'
import type { MenuTarget } from '@shared/ipc'
import { takesReadableMode } from '@shared/readable-mode'
import { activeTab } from '@shared/sidebar'
import { hostnameOf } from '@shared/url'
import { t } from '@shared/i18n'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import { setReadableSite } from './page-commands'
import { readableSiteItems } from './readable-menu'
import { hasShareMenu, popupShareMenu } from './share-menu'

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
  return [
    ...hidden.map((extension): MenuItemConstructorOptions => ({ label: extension.name, click: () => void browser.activateExtension(extension.id).catch((error: unknown) => console.error(`[menu] cannot open ${extension.name}:`, error)) })),
    ...(hidden.length > 0 ? ([{ type: 'separator' }] satisfies MenuItemConstructorOptions[]) : []),
    {
      label: t('ctx.epingler-a-la-barre-d-outils'),
      enabled: loaded.length > 0,
      submenu: loaded.map((extension): MenuItemConstructorOptions => ({ label: extension.name, type: 'checkbox', checked: !unpinned.has(extension.id), click: () => browser.setExtensionPinned(extension.id, unpinned.has(extension.id)) }))
    },
    { label: t('menu.gerer-les-extensions'), click: () => browser.openOverlay({ panel: 'settings', pane: 'tools', anchor: 'extensions' }) }
  ]
}

// The button « Plus d'actions » (…) of the toolbar. In a narrow window (`folded`, decided by the interface from the window's width) it holds the two buttons that left the
// bar, « Retoucher ce site » and « Partager »; with them or without, the capture and the QR code of the page, the same actions as the tiles of the site panel.
// The entries come from the main process's own state (the tab on screen), never from the request: it only says whether the bar is folded.
export function moreMenuItems(target: Extract<MenuTarget, { kind: 'toolbar' }>, browser: Browser, store: StateStore, win: BrowserWindow): MenuItemConstructorOptions[] {
  if (target.id !== 'more') return []
  const state = store.get()
  const tab = activeTab(state)
  const page = tab !== undefined && /^https?:/i.test(tab.url) ? tab.url : null
  const host = tab ? hostnameOf(tab.url) : ''
  const items: MenuItemConstructorOptions[] = []
  if (target.folded === true) {
    // The same conditions as View › Retoucher ce site…: a page with a host, and not a private tab or window (a Tweak is kept in the profile).
    items.push({ label: t('menu.retoucher-ce-site'), enabled: tab !== undefined && tab.private !== true && !browser.isPrivate() && host !== '', click: () => host !== '' && browser.openOverlay({ panel: 'boost', host }) })
    if (hasShareMenu()) items.push({ label: t('menu.partager'), enabled: page !== null, click: () => page !== null && popupShareMenu({ urls: [page] }, { window: win }) })
    items.push({ type: 'separator' })
  }
  items.push({ label: t('menu.capturer'), enabled: tab !== undefined, click: () => browser.openOverlay({ panel: 'capture' }) })
  if (state.settings.qrCode) items.push({ label: t('menu.code-qr-de-cette-page'), enabled: page !== null, click: () => page !== null && browser.openOverlay({ panel: 'qr', text: page }) })
  return items
}

// The button « Contraste de la page » of the toolbar: the entries of View › Appearance › Contraste de la page pour ce site, for the tab the button is on. Nothing for a page
// that takes no mode, a private tab or a private window: an empty menu is not shown (the button is not drawn there, so this only answers a forged request).
export function readableMenuItems(target: Extract<MenuTarget, { kind: 'readable' }>, browser: Browser, store: StateStore): MenuItemConstructorOptions[] {
  const state = store.get()
  const tab = state.tabs.find((t) => t.id === target.id)
  if (!tab || tab.private === true || browser.isPrivate() || !takesReadableMode(tab.url)) return []
  return readableSiteItems('toolbar', { settings: state.settings, url: tab.url, systemDark: browser.isSystemDark() }, (mode) => setReadableSite(browser, store, mode, tab))
}
