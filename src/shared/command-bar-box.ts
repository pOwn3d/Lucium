// The box of the command bar: its width, its height, and what the size and the shape chosen in the settings make of them. Moved out of
// command-bar.ts as it was.

import { COMMAND_BAR_SHAPES, COMMAND_BAR_SHAPE_DEFAULT, COMMAND_BAR_SIZES, COMMAND_BAR_SIZE_DEFAULT, cleanBarWidthPercent, type CommandBarShape, type CommandBarSize } from './model'

/**
 * The size of the bar by what it holds: the field alone is 640 px wide; with lines to choose from it is 720 px, the lines on the left and the
 * preview of the highlighted one on the right. The bar of a Mini-fenêtre fills its window (no width of its own, no preview: the window is 490 px).
 */
export const BAR_WIDTH = { field: 640, results: 720 } as const
/** The preview column. */
export const PREVIEW_WIDTH = 250

export function barLayout(rows: number, little: boolean, previewed = true): { width: number | null; preview: boolean } {
  if (little) return { width: null, preview: false }
  // `previewed`: the highlighted line has something for the column (`hasPreview`). Without it the column is not drawn, even with lines to choose from.
  return rows > 0 && previewed ? { width: BAR_WIDTH.results, preview: true } : { width: BAR_WIDTH.field, preview: false }
}

/** The tallest the list of lines grows in the card: 380 px (a taller list scrolls). */
export const BAR_LIST_HEIGHT = 380

/** How much each size scales the card: `m` is the card as it always was, so nothing moves for someone who never chose. */
// XXL (about 1.25 times XL) is for ultra-wide screens; the style sheet still keeps the card inside the window.
// S, M and L give the widths 560, 640 and 760 px of the design handoff (§ 7) for the card alone: 0.875, 1 and 19/16 of 640.
const SIZE_FACTOR: Readonly<Record<CommandBarSize, number>> = { s: 0.875, m: 1, l: 1.1875, xl: 1.45, xxl: 1.8 }
/** How much each shape stretches the width of the card (and of its preview column) and the height of its list, on top of the size. */
const SHAPE_FACTOR: Readonly<Record<CommandBarShape, { width: number; height: number }>> = {
  balanced: { width: 1, height: 1 },
  wide: { width: 1.2, height: 0.8 },
  tall: { width: 0.95, height: 1.35 }
}

/** The size a saved or received value stands for: one of the five words, or `m` (a damaged setting gives back the card it always had). */
export const cleanBarSize = (value: unknown): CommandBarSize => COMMAND_BAR_SIZES.find((size) => size === value) ?? COMMAND_BAR_SIZE_DEFAULT
/** The shape a saved or received value stands for: one of the three words, or `balanced`. */
export const cleanBarShape = (value: unknown): CommandBarShape => COMMAND_BAR_SHAPES.find((shape) => shape === value) ?? COMMAND_BAR_SHAPE_DEFAULT

/**
 * The dimensions of the card for the size and the shape the user chose (Settings › Recherche): its width, the height the list of lines grows to,
 * and the width of the preview column, all whole pixels. `preview` is whether lines are on offer (`barLayout`): the card is wider then. With the
 * defaults (`m`, `balanced`) these are 640 / 720 px, 380 px and 250 px. The style sheet never lets the card beyond the window, whatever
 * these say (`min(…, 100% - 16px)` and the room under the card for the list).
 */
export function barBox(size: CommandBarSize, shape: CommandBarShape, preview: boolean): { width: number; list: number; previewWidth: number } {
  const scale = SIZE_FACTOR[cleanBarSize(size)]
  const { width, height } = SHAPE_FACTOR[cleanBarShape(shape)]
  return {
    width: Math.round((preview ? BAR_WIDTH.results : BAR_WIDTH.field) * scale * width),
    list: Math.round(BAR_LIST_HEIGHT * scale * height),
    previewWidth: Math.round(PREVIEW_WIDTH * scale * width)
  }
}

export { cleanBarWidthPercent }

/** The room the card leaves at each side of the window (the style sheet's `100% - 16px`). */
const WINDOW_MARGIN = 8
/** The scale of the text and of the rows in the width-in-percent mode never goes under S (a narrow card stays readable) nor over this (a huge one stays readable). */
export const BAR_SCALE_MIN = 0.875
export const BAR_SCALE_MAX = 2.2

/**
 * The card when its width is set as a share of the window: the width in pixels (never beyond the window less its margins), and the `scale` by which the
 * style sheet zooms the text and the rows, which is that width over the 640 px of the size M, kept between `BAR_SCALE_MIN` and `BAR_SCALE_MAX`.
 * `list` and `previewWidth` are in the unscaled units of the style sheet (the zoom multiplies them); the shape still changes the height of the list
 * and the preview column, not the width, which is the one asked for.
 */
export function barBoxByPercent(percent: number, shape: CommandBarShape, windowWidth: number): { width: number; list: number; previewWidth: number; scale: number } {
  const { width: shapeWidth, height } = SHAPE_FACTOR[cleanBarShape(shape)]
  const width = Math.max(0, Math.round(Math.min((windowWidth * percent) / 100, windowWidth - 2 * WINDOW_MARGIN)))
  const scale = Math.round(Math.min(BAR_SCALE_MAX, Math.max(BAR_SCALE_MIN, width / BAR_WIDTH.field)) * 1000) / 1000
  return { width, list: Math.round(BAR_LIST_HEIGHT * height), previewWidth: Math.round(PREVIEW_WIDTH * shapeWidth), scale }
}

/**
 * What the bar draws: the card of the size and the shape (scale 1) while no share of the window is chosen, or while the window's width is not known;
 * the card of the share of the window, which takes over from the size, when it is.
 */
export function barBoxFor(size: CommandBarSize, shape: CommandBarShape, percent: unknown, windowWidth: number): { width: number; list: number; previewWidth: number; scale: number } {
  const share = cleanBarWidthPercent(percent)
  if (share === null || !Number.isFinite(windowWidth) || windowWidth <= 0) return { ...barBox(size, shape, false), scale: 1 }
  return barBoxByPercent(share, shape, windowWidth)
}
