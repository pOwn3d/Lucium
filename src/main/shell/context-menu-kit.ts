// What the context menus of the sidebar share (context-menus.ts, and one module per kind of menu: context-menu-tab.ts, -favorite, -toolbar,
// -download, -split, -space, -folder): an entry with its icon, the blocks a menu is set in and the template made of them, the copy to the
// clipboard, the system's sharing, and moving tabs to another space.

import type { TabCardCommand } from '@shared/tab-card'
import { clipboard, dialog, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import { movesAcrossProfiles } from '@shared/dnd'
import { changesSession } from '@shared/tab-transfer'
import { layoutBlocks, menuHeadersSupported, type MenuBlock } from '@shared/menu-blocks'
import { PAGE_MENU_LIMIT } from '@shared/page-menu'
import { t } from '@shared/i18n'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import { noteFailure } from './failure-notice'
import { menuIcon, type MenuIconName } from './menu-icons'

export type Item = MenuItemConstructorOptions
export type Block = MenuBlock<Item>

/** What a menu needs to know that is not in the state. */
export interface MenuContext {
  /** The text on the clipboard when the menu was asked for; without it "Coller le thème" is greyed. */
  clipboardText?: string
  /** Whether the titles of the blocks are section headers (macOS 14 and later) or separators; left out, the system decides. */
  headers?: boolean
}

/**
 * An entry with the icon of its kind (one monochrome icon per entry). `danger` is for an entry that erases, closes or removes: its icon
 * is red. An icon that cannot be made leaves the entry as it is.
 */
export function entry(icon: MenuIconName, item: Item, danger = false): Item {
  const image = menuIcon(icon, danger)
  const made = image ? { ...item, icon: image } : item
  if (danger) DANGER_ENTRIES.add(made)
  return made
}

/** The entries `entry` was asked to mark as dangerous: the menu drawn by Lucium writes them in `--danger` (MENUS.md, rule 6). */
const DANGER_ENTRIES = new WeakSet<Item>()
/** The entries that stay on the first level of a menu drawn by Lucium when it is cut to twelve. */
const FIRST_LEVEL_ENTRIES = new WeakSet<Item>()

/** The entries of « Plus » that keep their submenu in the menu drawn by Lucium (page-menu.ts `limitDepth`). */
const KEEP_SUBMENU_ENTRIES = new WeakSet<Item>()

export const isDangerEntry = (item: Item): boolean => DANGER_ENTRIES.has(item)
export const isFirstLevelEntry = (item: Item): boolean => FIRST_LEVEL_ENTRIES.has(item)

export const isKeepSubmenuEntry = (item: Item): boolean => KEEP_SUBMENU_ENTRIES.has(item)

/** `item`, kept as a submenu of « Plus » in the menu drawn by Lucium: « Plus › Mettre en veille › » (MENUS.md § 1.1) instead of its entries set inline. */
export function keepSubmenu(item: Item): Item {
  KEEP_SUBMENU_ENTRIES.add(item)
  return item
}

const CARD_COMMANDS = new WeakMap<Item, TabCardCommand>()

/** `item`, also the command `command` of the card of a hovered tab (shell/tab-card-actions.ts). */
export function forCard(command: TabCardCommand, item: Item): Item {
  CARD_COMMANDS.set(item, command)
  return item
}

export const cardCommandOf = (item: Item): TabCardCommand | undefined => CARD_COMMANDS.get(item)

/** `item`, kept on the first level of the menu drawn by Lucium (« Archiver l'onglet », « Fermer l'onglet »: SPEC § 17). The system's menu is not cut. */
export function firstLevel(item: Item): Item {
  FIRST_LEVEL_ENTRIES.add(item)
  return item
}

/**
 * « Renommer… » of a row of the sidebar (planche A13): the name is typed on the row itself when the sidebar draws it wide enough to type in, and
 * `otherwise` (a sheet) runs when it does not: sidebar hidden or folded to icons, header off, row out of the list. The double click is the gesture
 * the row renames on already.
 */
export function renameOnRow(win: BrowserWindow, selector: string, otherwise: () => void): void {
  const script = `(() => { const row = document.querySelector(${JSON.stringify(selector)}); const box = row?.getBoundingClientRect(); if (!box || box.width < 120 || box.right <= 0) return false; row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true })); return true })()`
  win.webContents.focus()
  void win.webContents.executeJavaScript(script).then(
    (done: unknown) => {
      if (done !== true) otherwise()
    },
    (error: unknown) => {
      console.error('[menu] cannot rename on the row:', error)
      otherwise()
    }
  )
}

/** A block of a menu: its discreet title and its entries. A destructive block comes after all the others. */
export const block = (title: string, items: Item[], destructive = false): Block => ({ title, destructive, items })

/**
 * `blocks` with « Plus › » at the end of the last one (MENUS.md § 1, rule 1): the first level holds twelve entries at most, « Plus » not counted. `spill` lists, from
 * the first to leave, the entries that go into « Plus » when the twelve are exceeded; they open it, before the groups of `more` (each group a block, set apart by
 * a separator). An entry that is not in a block, or a group with no entry, is left out; with nothing to put in it there is no « Plus ».
 */
export function withMore(blocks: Block[], more: Block[], spill: Item[] = [], limit = PAGE_MENU_LIMIT): Block[] {
  const count = (list: readonly Block[]): number => list.reduce((total, one) => total + one.items.filter((item) => item.type !== 'separator').length, 0)
  let out = blocks
  const spilled: Item[] = []
  for (const item of spill) {
    if (count(out) <= limit) break
    if (!out.some((one) => one.items.includes(item))) continue
    out = out.map((one): Block => ({ ...one, items: one.items.filter((x) => x !== item) }))
    spilled.push(item)
  }
  const groups = [spilled, ...more.map((one): readonly Item[] => one.items)].filter((group) => group.length > 0)
  const inside = groups.flatMap((group, index): Item[] => (index === 0 ? [...group] : [{ type: 'separator' }, ...group]))
  if (inside.length === 0) return out
  const plus = entry('grid', { label: t('menu.plus'), submenu: inside })
  const last = out.findLastIndex((one) => one.items.length > 0)
  if (last === -1) return [...out, block('', [plus])]
  return out.map((one, index): Block => (index === last ? { ...one, items: [...one.items, plus] } : one))
}

/** The rows of a menu as an Electron template: titles are section headers where the system draws them (macOS 14), else separators. */
export function template(blocks: Block[], context: MenuContext): Item[] {
  const headers = context.headers ?? menuHeadersSupported(process.platform, typeof process.getSystemVersion === 'function' ? process.getSystemVersion() : undefined)
  return layoutBlocks(blocks, { headers }).map((row): Item => (row.kind === 'header' ? { type: 'header', label: row.title } : row.kind === 'separator' ? { type: 'separator' } : row.item))
}

/**
 * Moves tabs to another space. Another profile means other cookies and logins, so the user is told first,
 * once for the whole move. Used by the menus and by a drop on a space of the footer. In the same profile, the pages stay as they are.
 */
export function moveTabsToSpace(browser: Browser, store: StateStore, win: BrowserWindow, ids: string[], spaceId: string): void {
  const state = store.get()
  const target = state.spaces.find((sp) => sp.id === spaceId)
  const moving = state.tabs.filter((t) => ids.includes(t.id) && t.spaceId !== spaceId)
  if (!target || moving.length === 0) return
  if (movesAcrossProfiles(state, ids, spaceId)) {
    // A page in a call or playing is made again in the other profile: what is under way is cut, so the box says that first and leans on Annuler.
    const live = browser.hasLivePage(moving.filter((tab) => changesSession(state, tab, spaceId)).map((tab) => tab.id))
    const answer = dialog.showMessageBoxSync(win, {
      type: 'warning',
      // Not `menu.annuler`: its English wording is the Edit menu's “Undo”.
      buttons: [t('ctx.deplacer'), t('confirm-box.annuler')],
      defaultId: live ? 1 : 0,
      cancelId: 1,
      message: live ? t('tabtransfer.page-rechargee-appel-coupe') : t('ctx.name-utilise-un-autre-profil', { name: target.name }),
      // Two sentences rather than a count: neither says how many pages there are.
      detail: moving.length > 1 ? t('ctx.chaque-profil-a-ses-propres-donnees-ces-pages') : t('ctx.chaque-profil-a-ses-propres-donnees-cette-page')
    })
    if (answer !== 0) return
  }
  for (const tab of moving) browser.dispatch({ type: 'tab/move-to-space', id: tab.id, spaceId })
}

export const writeClipboard = (browser: Browser, text: string, done: () => void) =>
  void clipboard
    .writeText(text)
    .then(done)
    .catch((error: unknown) => noteFailure('[menu] cannot write to the clipboard:', error, (message) => browser.showToast(message), t('ctx.impossible-de-copier-dans-le-presse-papiers')))

/** "Share ▸": the system's sharing services for an address, as a submenu of the menu itself. */
export const shareItem = (url: string): MenuItemConstructorOptions => ({ label: t('keybindings.partager'), role: 'shareMenu', sharingItem: { urls: [url] } })
