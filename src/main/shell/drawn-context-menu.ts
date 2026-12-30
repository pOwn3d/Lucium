// The menus of the sidebar and of the toolbar drawn by Lucium (docs/refonte/MENUS.md § 1, § 2.7 to § 2.9), in the same view as the menu of a page
// (drawn-menu.ts): the template each kind of menu builds (context-menu-*.ts) is turned into entries without actions, cut to twelve with « Plus » and two
// levels at most; the actions stay here, keyed by id. Without the view (the engine checks, `--smoke`), the system's menu is shown with the same template.

import { screen, type BrowserWindow, type MenuItem, type MenuItemConstructorOptions, type SharingItem } from 'electron'
import { capEntries, limitDepth, MENU_DEPTH_MAX, toDrawnEntries, type DrawnEntry, type MenuSource } from '@shared/page-menu'
import { formatAcceleratorFor, platformOf, type PlatformId } from '@shared/platform'
import { t } from '@shared/i18n'
import { isDangerEntry, isFirstLevelEntry, isKeepSubmenuEntry } from './context-menu-kit'
import { focusedContents } from './focused-contents'
import { drawnMenus } from './drawn-menu'
import { popupShareMenu } from './share-menu'

/**
 * An entry of a template. The drawn menu alone reads what is added to the system's fields (the system's menu ignores it): `iconUrl`, the icon of an extension
 * (page-menu.ts `menuIconUrl`); `glyph`, an icon of the family (`MENU_GLYPHS`); `heading`, a line of text that names the entries below it; `help`, the line
 * under the label of an action; `foot`, a line of text at the foot of the menu.
 */
export type Template = (MenuItemConstructorOptions | MenuItem) & { iconUrl?: string; glyph?: string; heading?: boolean; help?: string; foot?: boolean }

/** What turning a template into entries needs from outside it. */
export interface SourceDeps {
  platform: PlatformId
  /** « Partager › » opens the system's share menu: it cannot be drawn (SPEC § 18.8 keeps it one entry away rather than lose it). */
  share(item: SharingItem): void
}

/** An entry of a template as the drawn menu takes it. An entry the system would hide is left out. */
export function templateSource(item: Template, deps: SourceDeps): MenuSource | null {
  if (item.visible === false) return null
  const raw = item.submenu
  const children = raw === undefined || raw === null ? undefined : Array.isArray(raw) ? (raw as readonly Template[]) : (raw as Electron.Menu).items
  const click = item.click as ((...args: unknown[]) => void) | undefined
  const sharing = item.role === 'shareMenu' ? (item as MenuItemConstructorOptions).sharingItem : undefined
  const run = sharing ? () => deps.share(sharing) : click ? () => click({}, undefined, undefined) : undefined
  const accelerator = item.accelerator === undefined || item.accelerator === null ? '' : String(item.accelerator)
  const source: MenuSource = {}
  if (item.type) source.type = item.type
  if (item.label) source.label = item.label
  if (item.enabled === false) source.enabled = false
  if (item.checked !== undefined) source.checked = item.checked
  if (item.iconUrl) source.iconUrl = item.iconUrl
  if (item.glyph) source.glyph = item.glyph
  if (item.heading) source.heading = true
  if (item.help) source.help = item.help
  if (item.foot) source.foot = true
  if (accelerator) source.shortcut = formatAcceleratorFor(accelerator, deps.platform)
  if (isDangerEntry(item as MenuItemConstructorOptions)) source.danger = true
  if (isFirstLevelEntry(item as MenuItemConstructorOptions)) source.firstLevel = true
  if (isKeepSubmenuEntry(item as MenuItemConstructorOptions)) source.keepSubmenu = true
  if (children) source.submenu = children.flatMap((child) => templateSource(child, deps) ?? [])
  else if (run) source.run = run
  return source
}

/**
 * The entries of `template`, each with its id, and what choosing one does under that id in `actions`. `cap`: cut to twelve with « Plus » (MENUS.md, rule 1);
 * a list of pages or of extensions is left whole. Never more than two levels.
 */
export function drawnTemplate(template: readonly Template[], deps: SourceDeps, actions: Map<string, () => void>, cap: boolean, depth = MENU_DEPTH_MAX): DrawnEntry[] {
  let count = 0
  const entries = toDrawnEntries(
    template.flatMap((item) => templateSource(item, deps) ?? []),
    () => `m${count++}`,
    actions
  )
  return limitDepth(cap ? capEntries(entries, t('menu.plus')) : entries, depth)
}

/**
 * Shows `template` drawn by Lucium over `win`, at `at` (points of the window's content) or else at the pointer, and answers whether it did; false: no view to draw it in (the caller then shows the system's
 * menu). Choosing an entry, or leaving the menu, gives the keyboard back to the interface of the window; `leftTo` takes it instead when it is left without a choice.
 */
export function showDrawnTemplate(win: BrowserWindow, template: readonly Template[], cap: boolean, at?: { x: number; y: number; align?: 'end'; above?: true }, depth?: number, closed?: () => void, leftTo?: { focus(): void }): boolean {
  const menus = drawnMenus()
  if (!menus || win.isDestroyed()) return false
  const actions = new Map<string, () => void>()
  const deps: SourceDeps = {
    platform: platformOf(process.platform),
    share: (item) => {
      try {
        popupShareMenu(item, { window: win })
      } catch (error) {
        console.error('[menu] the share menu could not be opened:', error instanceof Error ? error.message : String(error))
      }
    }
  }
  const entries = drawnTemplate(template, deps, actions, cap, depth)
  if (entries.length === 0) return false
  const pointer = screen.getCursorScreenPoint()
  const content = win.getContentBounds()
  // The surface that asked for the menu (the interface, or the layer of a panel) had the keyboard: it gets it back, as the system's menu gave it back.
  const before = focusedContents()
  const backToInterface = (): void => {
    if (before && !before.isDestroyed()) before.focus()
    else if (!win.isDestroyed()) win.webContents.focus()
  }
  return menus.show(win, {
    entries,
    at: at ?? { x: pointer.x - content.x, y: pointer.y - content.y },
    label: t('menu.menu-contextuel'),
    choose: (id) => {
      const run = actions.get(id)
      if (!run) return console.warn(`[menu] the menu has no entry ${id}: nothing done`)
      backToInterface()
      run()
    },
    dismissed: leftTo ? () => leftTo.focus() : backToInterface,
    ...(closed ? { closed } : {})
  })
}
