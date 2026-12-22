// Dragging a button of the toolbar (boards PB01 and PB02): where the pointer would put it. Pure: the bar and the sheet measure, this decides.

import { isMovable, showButton, type ToolbarButton, type ToolbarLayout, type ToolbarSlot } from './toolbar-layout'

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** A press becomes a drag after this long, or once the pointer went further than `DRAG_MIN_PX`. */
export const LIFT_MS = 150
export const DRAG_MIN_PX = 4
/** Further than this from the bar, a release takes the button away. */
export const REMOVE_PX = 40

export interface BarGeometry {
  bar: Box
  /** The slots on screen, from left to right, the dragged one left out. */
  slots: readonly { slot: ToolbarSlot; box: Box }[]
  /** What nothing is dropped on: the arrows, the address, « Plus d'actions ». */
  fixed: readonly Box[]
  /** The palette of the sheet: a release there takes the button away too. */
  palette?: Box | undefined
}

export type DropTarget = { kind: 'place'; before: ToolbarSlot | null } | { kind: 'forbidden' } | { kind: 'remove' }

const inside = (box: Box, x: number, y: number): boolean => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom

export function dropTarget(geometry: BarGeometry, x: number, y: number): DropTarget {
  const { bar, palette } = geometry
  const away = Math.hypot(Math.max(bar.left - x, 0, x - bar.right), Math.max(bar.top - y, 0, y - bar.bottom))
  if (away > REMOVE_PX || (palette !== undefined && inside(palette, x, y))) return { kind: 'remove' }
  // Between the bar and 40 px of it, only the position along the bar counts.
  const level = Math.min(Math.max(y, bar.top), bar.bottom)
  if (geometry.fixed.some((box) => inside(box, x, level))) return { kind: 'forbidden' }
  const next = geometry.slots.find(({ box }) => (box.left + box.right) / 2 > x)
  return { kind: 'place', before: next?.slot ?? null }
}

/** The button before `before` (at the end without one), shown. The layout itself for a slot that does not move. */
export function placeSlot(layout: ToolbarLayout, slot: ToolbarSlot, before: ToolbarSlot | null): ToolbarLayout {
  if (!isMovable(slot) || before === slot) return layout
  const order = layout.order.filter((other) => other !== slot)
  const at = before === null ? order.length : order.indexOf(before)
  order.splice(at < 0 ? order.length : at, 0, slot)
  return showButton({ ...layout, order }, slot as ToolbarSlot & ToolbarButton, true)
}

const drawn = (layout: ToolbarLayout): ToolbarSlot[] => layout.order.filter((slot) => !(layout.hidden as readonly ToolbarSlot[]).includes(slot))

/** One step among what is drawn: a hidden button is jumped over, so that every press of an arrow shows. */
export function stepSlot(layout: ToolbarLayout, slot: ToolbarSlot, step: -1 | 1): ToolbarLayout {
  const shown = drawn(layout)
  const from = shown.indexOf(slot)
  if (from < 0 || shown[from + step] === undefined) return layout
  return placeSlot(layout, slot, step < 0 ? shown[from - 1]! : (shown[from + 2] ?? null))
}

/** What is said of a shown button: its place among the movable ones, and what stands before it in the bar (null: it starts the bar). */
export function slotPlace(layout: ToolbarLayout, slot: ToolbarSlot): { position: number; total: number; after: ToolbarSlot | null } {
  const shown = drawn(layout)
  const movable = shown.filter(isMovable)
  return { position: movable.indexOf(slot) + 1, total: movable.length, after: shown[shown.indexOf(slot) - 1] ?? null }
}
