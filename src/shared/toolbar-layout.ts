// Which buttons the toolbar above the page draws, and on which side of the address. Pure: the reducer cleans it, the bar draws it, the sheet edits it.

/** The bar from left to right, as far as it can be rearranged. `nav` (back and forward) and `address` are always drawn: they are the marks others move around. */
export const TOOLBAR_SLOTS = ['nav', 'reload', 'purge', 'address', 'downloads', 'extensions', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] as const
export type ToolbarSlot = (typeof TOOLBAR_SLOTS)[number]

/** The buttons the person can move. */
export const MOVABLE_SLOTS = ['reload', 'purge', 'downloads', 'extensions', 'capture', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] as const satisfies readonly ToolbarSlot[]

/**
 * The buttons the person can hide. `sidebar` follows the side of the sidebar; `site` and `link` stay in the field of the address: they are hidden, never moved.
 * The menus, the arrows, the address and the security marks (private, not secure, sound capture) are not here: nothing takes them away.
 */
export const HIDEABLE_BUTTONS = ['sidebar', 'reload', 'purge', 'link', 'site', 'extensions', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] as const
export type ToolbarButton = (typeof HIDEABLE_BUTTONS)[number]

export interface ToolbarLayout {
  order: ToolbarSlot[]
  hidden: ToolbarButton[]
}

/**
 * Buttons that wait in the palette until the person adds them (board TB02, then « fenetre-principale »: the bar stays short; all are in « ⋯ »).
 * `downloads` is the exception that still shows by itself: while a download runs (Toolbar.tsx).
 */
export const HIDDEN_BY_DEFAULT = ['purge', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share'] as const satisfies readonly ToolbarButton[]

export const defaultToolbarLayout = (): ToolbarLayout => ({ order: [...TOOLBAR_SLOTS], hidden: [...HIDDEN_BY_DEFAULT] })

const isSlot = (value: unknown): value is ToolbarSlot => (TOOLBAR_SLOTS as readonly unknown[]).includes(value)
export const isMovable = (slot: ToolbarSlot): boolean => (MOVABLE_SLOTS as readonly ToolbarSlot[]).includes(slot)

// The bar of the versions that had the button of the site as a slot of its own (up to 1.1.28), and what it hid as it came.
const EARLIER_ORDER = ['nav', 'reload', 'purge', 'address', 'site', 'extensions', 'capture', 'downloads', 'split', 'reader', 'floating', 'translate', 'annotate', 'share']
const EARLIER_HIDDEN = ['reader', 'floating', 'translate', 'annotate', 'share']

/** A saved layout of those versions: it still names `site` as a slot. What the migrations of the settings read too, to run once (sidebar-state.ts). */
export const isEarlierToolbarLayout = (raw: unknown): boolean => {
  const order = typeof raw === 'object' && raw !== null ? (raw as { order?: unknown }).order : undefined
  return Array.isArray(order) && order.includes('site')
}

/** An earlier bar nobody arranged: nothing moved, nothing hidden, nothing added. It takes the bar as it comes now. */
function neverArranged(raw: { order?: unknown; hidden?: unknown }): boolean {
  if (!isEarlierToolbarLayout(raw) || !Array.isArray(raw.order) || !Array.isArray(raw.hidden)) return false
  const at = raw.order.map((slot) => EARLIER_ORDER.indexOf(slot as string)).filter((index) => index >= 0)
  const order = raw.order as unknown[]
  const hidden = raw.hidden as unknown[]
  return at.every((index, i) => i === 0 || index > at[i - 1]!) && hidden.every((button) => EARLIER_HIDDEN.includes(button as string)) && EARLIER_HIDDEN.every((button) => !order.includes(button) || hidden.includes(button))
}

/**
 * A layout read from the file or sent by the interface: unknown and repeated ids go, a slot that is missing comes back after its neighbour of the default.
 * A missing one that is hidden by default comes back hidden: an update adds no button of that kind to the bar of anybody, customized or not.
 */
export function cleanToolbarLayout(raw: unknown): ToolbarLayout {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as { order?: unknown; hidden?: unknown }
  if (neverArranged(value)) return defaultToolbarLayout()
  const order: ToolbarSlot[] = [...new Set((Array.isArray(value.order) ? value.order : []).filter(isSlot))]
  const absent: ToolbarSlot[] = TOOLBAR_SLOTS.filter((slot) => !order.includes(slot))
  TOOLBAR_SLOTS.forEach((slot, index) => {
    if (order.includes(slot)) return
    const before = TOOLBAR_SLOTS.slice(0, index).reverse().find((other) => order.includes(other))
    order.splice(before === undefined ? 0 : order.indexOf(before) + 1, 0, slot)
  })
  const hidden = Array.isArray(value.hidden) ? (value.hidden as unknown[]) : []
  const added = (button: ToolbarButton): boolean => (HIDDEN_BY_DEFAULT as readonly ToolbarButton[]).includes(button) && (absent as readonly string[]).includes(button)
  return { order, hidden: HIDEABLE_BUTTONS.filter((button) => hidden.includes(button) || added(button)) }
}

/** One step towards the start (-1) or the end (1) of the bar; the layout itself when the slot cannot go there. */
export function moveSlot(layout: ToolbarLayout, slot: ToolbarSlot, step: -1 | 1): ToolbarLayout {
  const from = layout.order.indexOf(slot)
  const to = from + step
  const other = layout.order[to]
  if (!isMovable(slot) || from < 0 || other === undefined) return layout
  const order = [...layout.order]
  order[from] = other
  order[to] = slot
  return { ...layout, order }
}

export function showButton(layout: ToolbarLayout, button: ToolbarButton, shown: boolean): ToolbarLayout {
  return cleanToolbarLayout({ order: layout.order, hidden: shown ? layout.hidden.filter((other) => other !== button) : [...layout.hidden, button] })
}

export const isDefaultToolbarLayout = (layout: ToolbarLayout): boolean =>
  layout.hidden.length === HIDDEN_BY_DEFAULT.length && HIDDEN_BY_DEFAULT.every((button) => layout.hidden.includes(button)) && layout.order.every((slot, index) => slot === TOOLBAR_SLOTS[index])

/** Whether « Vider le cache et recharger » has a site to act on: a page of the web, never a page of the application, a file or nothing. */
export const hasSiteCache = (url: string): boolean => /^https?:\/\//i.test(url) && URL.canParse(url)
