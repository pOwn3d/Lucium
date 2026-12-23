// Which buttons the toolbar above the page draws, and on which side of the address. Pure: the reducer cleans it, the bar draws it, the sheet edits it.

/** The bar from left to right, as far as it can be rearranged. `nav` (back and forward) and `address` are always drawn: they are the marks others move around. */
export const TOOLBAR_SLOTS = ['nav', 'reload', 'purge', 'address', 'site', 'extensions'] as const
export type ToolbarSlot = (typeof TOOLBAR_SLOTS)[number]

/** The buttons the person can move. */
export const MOVABLE_SLOTS = ['reload', 'purge', 'site', 'extensions'] as const satisfies readonly ToolbarSlot[]

/**
 * The buttons the person can hide. `sidebar` follows the side of the sidebar and `link` stays in the field of the address: they are hidden, never moved.
 * The menus, the arrows, the address and the security marks (private, not secure, sound capture) are not here: nothing takes them away.
 */
export const HIDEABLE_BUTTONS = ['sidebar', 'reload', 'purge', 'link', 'site', 'extensions'] as const
export type ToolbarButton = (typeof HIDEABLE_BUTTONS)[number]

export interface ToolbarLayout {
  order: ToolbarSlot[]
  hidden: ToolbarButton[]
}

export const defaultToolbarLayout = (): ToolbarLayout => ({ order: [...TOOLBAR_SLOTS], hidden: [] })

const isSlot = (value: unknown): value is ToolbarSlot => (TOOLBAR_SLOTS as readonly unknown[]).includes(value)
export const isMovable = (slot: ToolbarSlot): boolean => (MOVABLE_SLOTS as readonly ToolbarSlot[]).includes(slot)

/** A layout read from the file or sent by the interface: unknown and repeated ids go, a slot that is missing comes back after its neighbour of the default. */
export function cleanToolbarLayout(raw: unknown): ToolbarLayout {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as { order?: unknown; hidden?: unknown }
  const order: ToolbarSlot[] = [...new Set((Array.isArray(value.order) ? value.order : []).filter(isSlot))]
  TOOLBAR_SLOTS.forEach((slot, index) => {
    if (order.includes(slot)) return
    const before = TOOLBAR_SLOTS.slice(0, index).reverse().find((other) => order.includes(other))
    order.splice(before === undefined ? 0 : order.indexOf(before) + 1, 0, slot)
  })
  const hidden = Array.isArray(value.hidden) ? (value.hidden as unknown[]) : []
  return { order, hidden: HIDEABLE_BUTTONS.filter((button) => hidden.includes(button)) }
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

export const isDefaultToolbarLayout = (layout: ToolbarLayout): boolean => layout.hidden.length === 0 && layout.order.every((slot, index) => slot === TOOLBAR_SLOTS[index])

/** Whether « Vider le cache du site et recharger » has a site to act on: a page of the web, never a page of the application, a file or nothing. */
export const hasSiteCache = (url: string): boolean => /^https?:\/\//i.test(url) && URL.canParse(url)
