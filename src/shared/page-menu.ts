// The menu of a page drawn by Lucium (docs/refonte/SPEC.md § 4.5 and § 18.8, docs/refonte/MENUS.md): what it holds, cut to twelve entries of
// Lucium's own, with the entries of the extensions and of the system after them, and how the main process checks the answer of the view that
// draws it (shell/drawn-menu.ts). The engine builds the entries (engine/electron-page.ts); the actions stay in the main process, keyed by id.

import type { Density, Shape } from './density'
import { formatAcceleratorFor, type PlatformId } from './platform'

/** An entry as the view draws it: the shape of the interface's menu (renderer/ui/Menu.tsx), with nothing that runs. */
export interface DrawnEntry {
  id: string
  /** `title`: a line of text that names the entries below it and cannot be chosen (the « Extensions » of the menu of the puzzle button, MENUS.md § 2.7). */
  type?: 'item' | 'checkbox' | 'separator' | 'title' | 'foot'
  label?: string
  /** A line under the label that says what the entry does, or why it cannot be chosen: the entry is drawn as an action with a help line (the capture menu). */
  help?: string
  shortcut?: string
  checked?: boolean
  disabled?: boolean
  danger?: boolean
  /** The icon of the extension the entry comes from (SPEC § 18.8), as a `data:image/…` address checked by `menuIconUrl`. */
  iconUrl?: string
  /** The name of an icon of Lucium's family drawn before the label, one of `MENU_GLYPHS`. */
  icon?: string
  /** Stays on the first level when the menu is cut to twelve (« Fermer l'onglet », MENUS.md and SPEC § 17). */
  firstLevel?: boolean
  /** Keeps its submenu when it sits in « Plus », which would otherwise set it inline (`limitDepth`): « Mettre en veille › », « Me le rappeler › ». */
  keepSubmenu?: boolean
  submenu?: DrawnEntry[]
}

/** The icons of the family a template may ask for: the view draws one by its name and throws on a name that has no file (a test reads each in ui/icons). */
export const MENU_GLYPHS = ['pin', 'settings', 'search', 'translate', 'capture', 'annotate', 'json', 'brush', 'share', 'document', 'split', 'qr', 'capture-area', 'capture-visible', 'capture-page', 'folder', 'pin-off', 'sun', 'sleep', 'copy', 'tab', 'reload', 'sound', 'muted', 'book', 'bookmark', 'mini-window', 'space', 'remind', 'archive', 'download', 'reader', 'cache-clear', 'code', 'trash', 'play', 'pause', 'pip', 'expand', 'link'] as const
export type MenuGlyph = (typeof MENU_GLYPHS)[number]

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
  /** The icon of an extension's entry; anything but a small `data:image/…` address is dropped. */
  iconUrl?: string
  /** An icon of the family, one of `MENU_GLYPHS`; any other name is dropped. */
  glyph?: string
  /** A line of text that names the entries below it, not an entry (`DrawnEntry.type` `title`); the system's menu shows it greyed out. */
  heading?: boolean
  /** See `DrawnEntry.help`. */
  help?: string
  /** A line of text at the foot of the menu that cannot be chosen (`DrawnEntry.type` `foot`); the system's menu shows it greyed out. */
  foot?: boolean
  /** See `DrawnEntry.firstLevel`. */
  firstLevel?: boolean
  /** See `DrawnEntry.keepSubmenu`. */
  keepSubmenu?: boolean
  submenu?: readonly MenuSource[]
  run?: () => void
}

/** The longest icon address a menu takes: a 16 px picture (32 px on a Retina screen) is far smaller. */
export const MENU_ICON_URL_MAX = 64 * 1024

/**
 * The address of the icon an extension shows in the toolbar, served by the `crx:` protocol of the default session (the view of the menu shares it): the
 * extension's identifier (32 letters a to p), a size, a scale and the profile's partition, and nothing else.
 */
const EXTENSION_ICON_URL = /^crx:\/\/extension-icon\/[a-p]{32}\/\d{1,3}\/[012]\?partition=persist%3Aprofile-[A-Za-z0-9_-]{1,64}$/

/** The address of the toolbar icon of the extension `id` in the profile `profileId`, 16 px drawn from the 32 px picture (2 for a Retina screen). */
export function extensionIconUrl(id: string, profileId: string): string {
  return `crx://extension-icon/${id}/32/2?partition=${encodeURIComponent(`persist:profile-${profileId}`)}`
}

/** `url` when it is a picture carried in the address itself, or the toolbar icon of an extension (the view loads nothing else), and small enough; else undefined. */
export function menuIconUrl(url: unknown): string | undefined {
  if (typeof url !== 'string' || url.length > MENU_ICON_URL_MAX) return undefined
  if (EXTENSION_ICON_URL.test(url)) return url
  return /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url) ? url : undefined
}

const isSeparator = (entry: DrawnEntry): boolean => entry.type === 'separator'

/** The modifier symbols of a macOS shortcut, each one a key of its own. */
const MAC_MODIFIERS = new Set(['⌃', '⌥', '⇧', '⌘'])

/**
 * The keys of a shortcut as the interface writes it, one by one, to draw each as a key cap: « ⇧⌘2 » is ⇧, ⌘, 2 and « Ctrl+Maj+S » is Ctrl, Maj, S. A shortcut
 * that ends with the plus key (« Ctrl++ ») keeps it as the last key.
 */
export function splitShortcut(shortcut: string): string[] {
  if (shortcut === '') return []
  if (shortcut.includes('+') && shortcut.length > 1) {
    const plusKey = shortcut.endsWith('++')
    const parts = (plusKey ? shortcut.slice(0, -2) : shortcut).split('+').filter(Boolean)
    return plusKey ? [...parts, '+'] : parts
  }
  const symbols: string[] = []
  let rest = shortcut
  while (rest !== '' && MAC_MODIFIERS.has([...rest][0]!)) {
    symbols.push([...rest][0]!)
    rest = rest.slice([...rest][0]!.length)
  }
  return rest === '' ? symbols : [...symbols, rest]
}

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
    // No title of a group in a menu (MENUS.md, rule 2): the header of a block is its separator.
    if (source.type === 'separator' || source.type === 'header') {
      out.push({ id: nextId(), type: 'separator' })
      continue
    }
    if (!source.label) continue
    const id = nextId()
    if (source.heading) {
      out.push({ id, type: 'title', label: source.label })
      continue
    }
    if (source.foot) {
      out.push({ id, type: 'foot', label: source.label })
      continue
    }
    const entry: DrawnEntry = { id, label: source.label }
    if (source.type === 'checkbox' || source.type === 'radio') {
      entry.type = 'checkbox'
      entry.checked = source.checked === true
    }
    if (source.enabled === false) entry.disabled = true
    if (source.danger) entry.danger = true
    if (source.help) entry.help = source.help
    if (source.shortcut) entry.shortcut = source.shortcut
    const iconUrl = menuIconUrl(source.iconUrl)
    if (iconUrl) entry.iconUrl = iconUrl
    if (MENU_GLYPHS.some((glyph) => glyph === source.glyph)) entry.icon = source.glyph
    if (source.firstLevel) entry.firstLevel = true
    if (source.keepSubmenu) entry.keepSubmenu = true
    if (source.submenu) {
      const submenu = tidySeparators(toDrawnEntries(source.submenu, nextId, actions))
      if (submenu.length === 0) continue
      entry.submenu = submenu
    } else if (source.run) actions.set(id, source.run)
    out.push(entry)
  }
  return out
}

/**
 * Lucium's entries cut to `limit` on the first level: the rest goes, in its order, into « Plus › » at the end. An entry with a submenu, or one marked
 * `firstLevel`, keeps its place: « Plus » holds no submenu (two levels at most, MENUS.md rule 8), and « Fermer l'onglet » stays where it is looked for
 * (SPEC § 17). Those take their places first; the other entries fill what is left, in order.
 */
export function capEntries(entries: readonly DrawnEntry[], moreLabel: string, limit = PAGE_MENU_LIMIT): DrawnEntry[] {
  const tidy = tidySeparators(entries)
  const stays = (entry: DrawnEntry): boolean => entry.submenu !== undefined || entry.firstLevel === true
  // A menu may bring its own « Plus » (MENUS.md § 1: what goes there is written out per menu). It is not one of the twelve, and what the cut leaves out
  // joins it rather than making a second one.
  const own = tidy.find((entry) => entry.submenu !== undefined && entry.label === moreLabel)
  const countable = tidy.filter((entry) => !isSeparator(entry) && entry !== own)
  if (countable.length <= limit) return tidy
  let room = Math.max(0, limit - countable.filter(stays).length)
  const kept: DrawnEntry[] = []
  const more: DrawnEntry[] = []
  for (const entry of tidy) {
    if (entry === own) continue
    if (isSeparator(entry)) {
      kept.push(entry)
      more.push(entry)
    } else if (stays(entry)) kept.push(entry)
    else if (room > 0) {
      room--
      kept.push(entry)
    } else more.push(entry)
  }
  const plus = tidySeparators(more)
  const inside = own?.submenu ?? []
  const joined = plus.length > 0 && inside.length > 0 ? [...plus, { id: `${MORE_MENU_ID}-own`, type: 'separator' as const }, ...inside] : plus.length > 0 ? plus : inside
  return joined.length === 0 ? tidySeparators(kept) : [...tidySeparators(kept), { id: MORE_MENU_ID, label: moreLabel, submenu: tidySeparators(joined) }]
}

/** The deepest a menu goes: its first level and one level of submenus (MENUS.md, rule 8). */
export const MENU_DEPTH_MAX = 2

/**
 * `entries` with no submenu deeper than `max` levels: a submenu that would open a third level has its entries set in its place, between separators.
 * The one exception is an entry marked `keepSubmenu`: it keeps its own submenu (one more level, the entries of which are cut as before).
 */
export function limitDepth(entries: readonly DrawnEntry[], max = MENU_DEPTH_MAX, level = 1): DrawnEntry[] {
  const out: DrawnEntry[] = []
  for (const entry of entries) {
    if (!entry.submenu) out.push(entry)
    else if (level < max) out.push({ ...entry, submenu: limitDepth(entry.submenu, max, level + 1) })
    else if (entry.keepSubmenu) out.push({ ...entry, submenu: limitDepth(entry.submenu, level + 1, level + 1) })
    else out.push({ id: `${entry.id}-before`, type: 'separator' }, ...limitDepth(entry.submenu, max, level), { id: `${entry.id}-after`, type: 'separator' })
  }
  return tidySeparators(out)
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
  return limitDepth([...capEntries(blocks.own, moreLabel), separator('sep-extensions'), ...tidySeparators(blocks.extensions), separator('sep-system'), ...tidySeparators(blocks.system)])
}

/** The ids of the entries that can be chosen: no separator, no title, no entry greyed out, no entry that only opens a submenu. */
export function choosableIds(entries: readonly DrawnEntry[]): Set<string> {
  const ids = new Set<string>()
  const walk = (list: readonly DrawnEntry[]): void => {
    for (const entry of list) {
      if (isSeparator(entry) || entry.type === 'title' || entry.type === 'foot' || entry.disabled) continue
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
  /** `end`: the menu's right edge is at `x` (it hangs from a button), not its left one. */
  align?: 'end'
  /** The menu stands over `y` (the top of a button at the foot of the window), even where it would fit below. */
  above?: true
  /** The box the menu stays in (CSS pixels of the view): the page it was opened on. Without it, the whole view. */
  within?: Box
  label: string
  /** Settings › Interface, only when not the default: this view draws no snapshot, so it is told (shared/density.ts). */
  density?: Density
  shape?: Shape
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

/** Which arrows a menu taller than the window shows (SPEC § 4.5): the one at the top once it has scrolled down, the one at the bottom while more is below. */
export function scrollArrows(scrollTop: number, scrollHeight: number, clientHeight: number): { up: boolean; down: boolean } {
  // A pixel is let go: a zoomed view rounds its heights.
  return { up: scrollTop > 1, down: scrollTop + clientHeight < scrollHeight - 1 }
}

/** How far a menu scrolls each time while the pointer rests on one of its arrows. */
export const MENU_SCROLL_STEP = 6

/** The space kept between a menu and the edges of the window. */
export const MENU_MARGIN = 4

/**
 * Where the menu opened at `at` goes so that it is never cut (§ 4.5): to the right of and below the pointer, else to its left, and above it when it
 * does not fit below; a menu taller than the window starts at its top (it scrolls). `above`: it stands over `at.y`, from `at.x`, moved in at the right
 * edge so that it stays over its button. `within`: the box it stays in instead of the whole window (the page, for the menu of a page).
 */
export function placeMenu(at: Point & { align?: 'end'; above?: true }, menu: Size, area: Size, margin = MENU_MARGIN, within?: Box): Point {
  const left = (within?.left ?? 0) + margin
  const top = (within?.top ?? 0) + margin
  const right = Math.min(area.width, within?.right ?? area.width) - margin
  const bottom = Math.min(area.height, within?.bottom ?? area.height) - margin
  let x = at.align !== 'end' && (at.above || at.x + menu.width <= right) ? at.x : at.x - menu.width
  let y = !at.above && at.y + menu.height <= bottom ? at.y : at.y - menu.height
  x = Math.max(left, Math.min(x, right - menu.width))
  y = Math.max(top, Math.min(y, bottom - menu.height))
  return { x, y }
}

/** A box on screen, in the coordinates of the window. */
export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** The padding of a menu: the first entry of a submenu sits level with the entry that opened it once the submenu starts this far above that entry. */
export const MENU_PADDING = 5

/**
 * Where the submenu of the entry `row` goes (MENUS.md, rule 8): at the right of its menu, level with the entry; at the left when the right has no room;
 * moved up so that it ends inside the window; and no taller than the window, so that it scrolls (the entry never hides behind the foot of the window).
 * With an `overlap`, it sits that far over the edge of its menu.
 */
export function placeSubmenu(parent: Box, row: Box, menu: Size, area: Size, margin = MENU_MARGIN, overlap = 0): Point & { maxHeight: number } {
  const maxHeight = Math.max(0, area.height - 2 * margin)
  const height = Math.min(menu.height, maxHeight)
  const rightRoom = area.width - margin - parent.right
  const leftRoom = parent.left - margin
  const toTheRight = menu.width <= rightRoom || (menu.width > leftRoom && rightRoom >= leftRoom)
  // `overlap`: a submenu of its own look touches its menu, over its edge by this much, so that it reads as coming out of it.
  let x = toTheRight ? parent.right - overlap : parent.left - menu.width + overlap
  x = Math.max(margin, Math.min(x, area.width - margin - menu.width))
  const y = Math.max(margin, Math.min(row.top - MENU_PADDING, area.height - margin - height))
  return { x, y, maxHeight }
}
