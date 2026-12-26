// The menu of the application opened as a popup, for a window that has no menu bar of its own: on Windows from the button ☰ (the three buttons of the
// system lie over the window and the page draws the title bar), on Linux from the titles the interface draws (refonte T16). The menu is the one already
// installed (shell/app-menu-wiring.ts), the same entries and the same shortcuts; nothing is built here. It is drawn by Lucium as the right clicks are;
// without the view that draws (the engine checks), the system's popup shows it.

import { shortMenu } from './app-menu-short'
import type { Template } from './drawn-context-menu'

/** An entry of the installed menu, as far as this reads it (Electron's `MenuItem`). */
export interface NativeItem {
  type?: string
  label?: string
  enabled?: boolean
  visible?: boolean
  checked?: boolean
  accelerator?: unknown
  role?: unknown
  submenu?: { items?: readonly NativeItem[] } | null
  /** The key of a role that names none (« Copier »); Electron has it and does not type it. */
  getDefaultRoleAccelerator?(): unknown
  click?(event: unknown, window: unknown, contents: unknown): void
}

/** The part of Electron's `Menu` this needs. */
export interface PopupMenu<Window> {
  items?: readonly NativeItem[]
  popup(options: { window: Window; x: number; y: number; callback?: () => void }): void
}

/**
 * The entries of the installed menu as the drawn menu takes a template. Choosing one does what the system's menu would do for it, with `window` and
 * `contents` (who has the keyboard): that is how « Copier » and the other roles know what to act on.
 */
export function appMenuTemplate(items: readonly NativeItem[], window: unknown, contents: unknown): Template[] {
  return items.map((item) => {
    const submenu = item.submenu?.items
    const accelerator = item.accelerator ?? item.getDefaultRoleAccelerator?.()
    return {
      ...(item.type ? { type: item.type } : {}),
      ...(item.label ? { label: item.label } : {}),
      ...(item.enabled === false ? { enabled: false } : {}),
      ...(item.visible === false ? { visible: false } : {}),
      ...(item.checked !== undefined ? { checked: item.checked } : {}),
      ...(accelerator ? { accelerator } : {}),
      ...(submenu ? { submenu: appMenuTemplate(submenu, window, contents) } : { click: () => item.click?.({}, window, contents) })
    } as Template
  })
}

export interface AppMenuOptions {
  /** One menu of the bar, by its place; absent: the whole bar, its menus as submenus. */
  index?: number
  /** The button ☰: the everyday commands first, the whole bar one level down (app-menu-short.ts). */
  short?: boolean
  /** Who has the keyboard: what the roles act on. */
  contents?: unknown
  /** Draws the template by Lucium; false when it cannot. */
  draw?(template: Template[]): boolean
  /** Called when the system's popup closes; a drawn menu is told by `draw`. */
  closed?: () => void
}

/** Opens `menu` at `at` (points of `window`). False when there is nothing to open: no menu installed, or none at that place. */
export function popupApplicationMenu<Window>(menu: PopupMenu<Window> | null, window: Window, at: { x: number; y: number }, options: AppMenuOptions = {}): boolean {
  if (!menu) return false
  const shown = options.index === undefined ? menu : (menu.items?.[options.index]?.submenu as PopupMenu<Window> | null | undefined)
  if (!shown) return false
  if (options.draw && shown.items) {
    const template = appMenuTemplate(shown.items, window, options.contents)
    if (options.draw(options.short && options.index === undefined ? shortMenu(template) : template)) return true
  }
  shown.popup({ window, x: at.x, y: at.y, ...(options.closed ? { callback: options.closed } : {}) })
  return true
}
