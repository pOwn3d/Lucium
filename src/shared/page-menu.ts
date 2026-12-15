// The menu of a page drawn by Lucium (docs/refonte/SPEC.md § 4.5 and § 18.8, docs/refonte/MENUS.md): what it holds, cut to twelve entries of
// Lucium's own, with the entries of the extensions and of the system after them, and how the main process checks the answer of the view that
// draws it (shell/drawn-menu.ts). The engine builds the entries (engine/electron-page.ts); the actions stay in the main process, keyed by id.

import { formatAcceleratorFor, type PlatformId } from './platform'

/** An entry as the view draws it: the shape of the interface's menu (renderer/ui/Menu.tsx), with nothing that runs. */
export interface DrawnEntry {
  id: string
  type?: 'item' | 'checkbox' | 'separator'
  label?: string
  shortcut?: string
  checked?: boolean
  disabled?: boolean
  danger?: boolean
  submenu?: DrawnEntry[]
}

/** Lucium's own entries on the first level, separators and « Plus » not counted (MENUS.md, rule 1). */
export const PAGE_MENU_LIMIT = 12

/** The keys of the editing entries, the same on every page and every system. */
const EDIT_ACCELERATORS: Readonly<Record<string, string>> = { undo: 'CmdOrCtrl+Z', cut: 'CmdOrCtrl+X', copy: 'CmdOrCtrl+C', paste: 'CmdOrCtrl+V', selectAll: 'CmdOrCtrl+A' }

/** The shortcut written at the right of an editing entry (MENUS.md, rule 5): « ⌘C » on macOS, « Ctrl+C » elsewhere; none for another entry. */
export function editShortcut(role: string | undefined, platform: PlatformId): string | undefined {
  const accelerator = role === undefined ? undefined : EDIT_ACCELERATORS[role]
  return accelerator === undefined ? undefined : formatAcceleratorFor(accelerator, platform)
}

/** The corrections offered for a misspelled word, at the head of the menu of a field (MENUS.md § 2.5). */
export const SPELLING_SUGGESTIONS_MAX = 3

/** The id of « Plus ›», which only opens its submenu. */
export const MORE_MENU_ID = 'more'

/** An entry as the engine has it before it is drawn: a label, and what choosing it does. */
export interface MenuSource {
  type?: string
  label?: string
  enabled?: boolean
  checked?: boolean
  danger?: boolean
  shortcut?: string
  submenu?: readonly MenuSource[]
  run?: () => void
}

const isSeparator = (entry: DrawnEntry): boolean => entry.type === 'separator'

/** No separator at either end, nor two in a row. */
export function tidySeparators(entries: readonly DrawnEntry[]): DrawnEntry[] {
  const out: DrawnEntry[] = []
  for (const entry of entries) {
    if (isSeparator(entry) && (out.length === 0 || isSeparator(out.at(-1)!))) continue
    out.push(entry)
  }
  while (out.length > 0 && isSeparator(out.at(-1)!)) out.pop()
  return out
}

/**
 * The drawn entries of `sources`, each with an id of `nextId`; what choosing one does goes into `actions` under that id. An entry with neither a label nor a
 * submenu is dropped (an entry the view could not name), and so is a submenu left empty.
 */
export function toDrawnEntries(sources: readonly MenuSource[], nextId: () => string, actions: Map<string, () => void>): DrawnEntry[] {
  const out: DrawnEntry[] = []
  for (const source of sources) {
    if (source.type === 'separator') {
      out.push({ id: nextId(), type: 'separator' })
      continue
    }
    if (!source.label) continue
    const id = nextId()
    const entry: DrawnEntry = { id, label: source.label }
    if (source.type === 'checkbox' || source.type === 'radio') {
      entry.type = 'checkbox'
      entry.checked = source.checked === true
    }
    if (source.enabled === false) entry.disabled = true
    if (source.danger) entry.danger = true
    if (source.shortcut) entry.shortcut = source.shortcut
    if (source.submenu) {
      const submenu = tidySeparators(toDrawnEntries(source.submenu, nextId, actions))
      if (submenu.length === 0) continue
      entry.submenu = submenu
    } else if (source.run) actions.set(id, source.run)
    out.push(entry)
  }
  return out
}

/** Lucium's entries cut to `limit` on the first level: the rest goes, in its order, into « Plus › » at the end. */
export function capEntries(entries: readonly DrawnEntry[], moreLabel: string, limit = PAGE_MENU_LIMIT): DrawnEntry[] {
  const tidy = tidySeparators(entries)
  let counted = 0
  const cut = tidy.findIndex((entry) => !isSeparator(entry) && ++counted > limit)
  if (cut < 0) return tidy
  return [...tidySeparators(tidy.slice(0, cut)), { id: MORE_MENU_ID, label: moreLabel, submenu: tidySeparators(tidy.slice(cut)) }]
}

/** More extensions than this in a menu go under one « Extensions › » submenu (SPEC § 18.8). */
export const EXTENSIONS_INLINE_MAX = 3

/** The id of « Extensions › », which only opens its submenu. */
export const EXTENSIONS_MENU_ID = 'extensions'

/** The block of the extensions, from the entries of each extension in turn: as they are for three extensions or fewer, else under one « Extensions › ». */
export function extensionBlock(groups: readonly (readonly DrawnEntry[])[], label: string): DrawnEntry[] {
  const given = groups.filter((group) => group.length > 0)
  if (given.length <= EXTENSIONS_INLINE_MAX) return given.flat()
  return [{ id: EXTENSIONS_MENU_ID, label, submenu: given.flat() }]
}

/** The whole menu: Lucium's own entries (cut to twelve), then the extensions', then the system's, each block after a separator (§ 18.8). */
export function assemblePageMenu(blocks: { own: readonly DrawnEntry[]; extensions: readonly DrawnEntry[]; system: readonly DrawnEntry[] }, moreLabel: string): DrawnEntry[] {
  const separator = (id: string): DrawnEntry => ({ id, type: 'separator' })
  return tidySeparators([...capEntries(blocks.own, moreLabel), separator('sep-extensions'), ...tidySeparators(blocks.extensions), separator('sep-system'), ...tidySeparators(blocks.system)])
}

/** The ids of the entries that can be chosen: no separator, no entry greyed out, no entry that only opens a submenu. */
export function choosableIds(entries: readonly DrawnEntry[]): Set<string> {
  const ids = new Set<string>()
  const walk = (list: readonly DrawnEntry[]): void => {
    for (const entry of list) {
      if (isSeparator(entry) || entry.disabled) continue
      if (entry.submenu) walk(entry.submenu)
      else ids.add(entry.id)
    }
  }
  walk(entries)
  return ids
}

/** What the view of the menu is sent: the entries, where the pointer was (CSS pixels of the view) and the name of the menu for screen readers. */
export interface DrawnMenuMessage {
  token: number
  entries: DrawnEntry[]
  x: number
  y: number
  label: string
}

/** The menu on screen, as the main process knows it: the number of this opening and what can be chosen in it. */
export interface OpenMenu {
  token: number
  ids: ReadonlySet<string>
}

/** The answer of the view, checked: the id of an entry of the menu on screen, or null (another menu, an entry it does not have, anything else). */
export function parseMenuChoice(raw: unknown, open: OpenMenu | null): string | null {
  if (!open || typeof raw !== 'object' || raw === null) return null
  const { token, id } = raw as { token?: unknown; id?: unknown }
  if (token !== open.token || typeof id !== 'string' || !open.ids.has(id)) return null
  return id
}

/** Whether the view asks to close the menu on screen (not one that was replaced since). */
export function isMenuClose(raw: unknown, open: OpenMenu | null): boolean {
  return open !== null && raw === open.token
}

export interface Point {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

/** The space kept between a menu and the edges of the window. */
export const MENU_MARGIN = 4

/**
 * Where the menu opened at `at` goes so that it is never cut (§ 4.5): to the right of and below the pointer, else to its left, and above it when it
 * does not fit below; a menu taller than the window starts at its top (it scrolls).
 */
export function placeMenu(at: Point, menu: Size, area: Size, margin = MENU_MARGIN): Point {
  const right = area.width - margin
  const bottom = area.height - margin
  let x = at.x + menu.width <= right ? at.x : at.x - menu.width
  let y = at.y + menu.height <= bottom ? at.y : at.y - menu.height
  x = Math.max(margin, Math.min(x, right - menu.width))
  y = Math.max(margin, Math.min(y, bottom - menu.height))
  return { x, y }
}
