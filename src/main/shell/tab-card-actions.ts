// The commands of the card of a hovered tab. None is its own: each one is the entry of the tab's right-click menu (context-menu-tab.ts marks them with
// `forCard`), with its label and its click; the three that menu does not carry (wake, reload, mini window) call what the rest of the application calls.
// A command that does not apply to the tab is left out, never greyed.

import type { BrowserWindow, MenuItemConstructorOptions } from 'electron'
import { t } from '@shared/i18n'
import type { TabCardEntry } from '@shared/ipc'
import { acceleratorKeys } from '@shared/keybindings'
import { activeTab } from '@shared/sidebar'
import type { MenuGlyph } from '@shared/page-menu'
import { TAB_CARD, cleanTabCardActions, tabCardIcon, type TabCardCommand } from '@shared/tab-card'
import type { StateStore } from '../store'
import { getLockService } from '../lock-service'
import { currentPlatform } from '../platform'
import type { Browser } from './browser'
import { cardCommandOf } from './context-menu-kit'
import { tabMenuItems } from './context-menu-tab'

export interface TabCardCommandEntry extends TabCardEntry {
  run?: () => void
  /** The icon drawn before the label in the menu of the fifth place. */
  glyph?: MenuGlyph
  /** The command opens a menu: these are its entries. */
  submenu?: MenuItemConstructorOptions[]
  /** The command opens the system's share menu on this item. */
  share?: MenuItemConstructorOptions['sharingItem']
}

/** The binding whose keys a button shows: those of the tab on screen alone, a shortcut acts on it and on no other. */
const BINDINGS: Partial<Record<TabCardCommand, string>> = {
  close: 'closeTab', copy: 'copyUrl', reload: 'reload', bookmark: 'bookmarkAdd', readLater: 'readLater', duplicate: 'duplicateTab', pin: 'pin', mute: 'muteTab', split: 'addSplit'
}

/** The marked entries of a menu, those of its submenus included. */
function marked(items: MenuItemConstructorOptions[], found = new Map<TabCardCommand, MenuItemConstructorOptions>()): Map<TabCardCommand, MenuItemConstructorOptions> {
  for (const item of items) {
    const command = cardCommandOf(item)
    if (command !== undefined && !found.has(command)) found.set(command, item)
    if (Array.isArray(item.submenu)) marked(item.submenu, found)
  }
  return found
}

/**
 * What the card of a closed folder offers: no button, so an empty list while the folder is there, closed, and its space and the window are unlocked;
 * null otherwise (the card goes, as the card of a tab does when its space locks).
 */
export function folderCardCommands(browser: Browser, store: StateStore, folderId: string): [] | null {
  const state = store.get()
  const folder = state.folders.find((entry) => entry.id === folderId)
  if (!folder || !folder.collapsed || !state.settings.tabCard || browser.isTabLocked(folder) || browser.isWindowLocked() || getLockService()?.isAppLocked()) return null
  return []
}

/**
 * What the card of the tab `tabId` offers: the actions the person chose that apply to it, in their order, then « Fermer ». Null when there is no card
 * to give (the tab is gone, or its space is locked).
 */
export function tabCardCommands(browser: Browser, store: StateStore, win: BrowserWindow, tabId: string): TabCardCommandEntry[] | null {
  const state = store.get()
  const tab = state.tabs.find((entry) => entry.id === tabId)
  if (!tab || !state.settings.tabCard || browser.isTabLocked(tab) || browser.isWindowLocked() || getLockService()?.isAppLocked()) return null
  const items = marked(tabMenuItems({ kind: 'tab', id: tab.id }, browser, store, win, {}))
  const onScreen = activeTab(state)?.id === tab.id
  const keys = (command: TabCardCommand): string[] => {
    const binding = BINDINGS[command]
    return onScreen && binding ? acceleratorKeys(currentPlatform().accelerator(binding, state.settings.keyBindings), currentPlatform().id) : []
  }
  const sleeping = browser.sleepStateOf(tab.id)

  /** What a command is for this tab, or null where it does not apply. */
  const resolve = (command: TabCardCommand): Omit<TabCardCommandEntry, 'id' | 'keys' | 'glyph'> | null => {
    // Waking is showing the tab, as a click on its row and « Réveiller » of the notice do; a frozen page is thawed where it is.
    if (command === 'sleep' && sleeping === 'asleep' && !browser.isShown(tab.id)) return { label: t('sleep.reveiller'), run: () => browser.dispatch({ type: 'tab/select', id: tab.id }) }
    if (command === 'sleep' && sleeping === 'frozen') return { label: t('sleep.degeler'), run: () => void browser.thawTab(tab.id) }
    if (command === 'reload') return sleeping === 'awake' && browser.livePageIds().includes(tab.id) ? { label: t('toolbar.actualiser'), run: () => browser.reloadTab(tab.id) } : null
    // A private address stays in its private window.
    if (command === 'little') return browser.isPrivate() || tab.private === true ? null : { label: t('ctx.ouvrir-dans-une-mini-fenetre'), run: () => browser.openLittle(tab.url) }
    const item = items.get(command)
    if (!item || item.enabled === false) return null
    const label = item.label ?? ''
    if (item.sharingItem) return { label, share: item.sharingItem }
    if (Array.isArray(item.submenu)) return { label: `${label}…`, submenu: item.submenu }
    const click = item.click as (() => void) | undefined
    return click ? { label, run: click } : null
  }

  return [...cleanTabCardActions(state.settings.tabCardActions), 'close' as const].flatMap((command) => {
    const entry = resolve(command)
    if (!entry) return []
    const shown = keys(command)
    // Only the sound needs to know what the tab is doing: the snapshot is not taken for the others.
    const muted = command === 'mute' && browser.snapshot().runtime.tabs[tab.id]?.muted === true
    const glyph = command === 'close' ? undefined : tabCardIcon(command, { pinned: tab.pinned, asleep: sleeping === 'asleep' && !browser.isShown(tab.id), muted }) as MenuGlyph
    return [{ id: command, ...entry, ...(glyph ? { glyph } : {}), ...(shown.length > 0 ? { keys: shown } : {}) }]
  })
}

/** Where the menu of a button of the card hangs, in points of the window: under it. `view` is the box of the card's view. */
export function underButton(view: { x: number; y: number }, button: { x: number; y: number; height: number }, k: number): { x: number; y: number } {
  return { x: view.x + Math.round(button.x * k), y: view.y + Math.round((button.y + button.height) * k) + TAB_CARD.lift * 2 }
}
