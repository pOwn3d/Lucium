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
/** « Auto »: the card is this share of the page area (SPEC § 19.8), kept between the two widths below. */
export const BAR_AUTO_PERCENT = 46
export const BAR_WIDTH_MIN = 560
/** The widest the card goes, for « Auto » and for a share chosen in the settings alike: a card of 2000 px is not a command bar any more. */
export const BAR_WIDTH_MAX = 1200
/** The preview column is drawn only when the card is at least this wide, and takes 40 % of it (SPEC § 19.8): narrower, the list needs the room. */
export const PREVIEW_MIN_BOX = 900
export const PREVIEW_SHARE = 0.4

/**
 * The card of the bar for the width of its page area (what the sidebar leaves, or the window when the bar does not know it): « Auto » (no share chosen) is 46 % of it
 * between 560 and 1200 px, times the factor of the size (never beyond 1200 px); a share chosen in the settings is that share, never beyond 1200 px. Either way the card stays inside the area less its margins. The text and the rows are
 * zoomed by the factor of the size S to XXL (`scale`), never by the width: resizing the window must not resize the text. `list` is the height the list grows to
 * (the shape changes it), `previewWidth` the column in the unscaled units of the style sheet (the zoom multiplies them), and `preview` whether that column
 * is on offer at all (a card of 900 px or more).
 */
export function barBoxFor(size: CommandBarSize, shape: CommandBarShape, percent: unknown, pageWidth: number): { width: number; list: number; previewWidth: number; scale: number; preview: boolean } {
  const { height } = SHAPE_FACTOR[cleanBarShape(shape)]
  const scale = SIZE_FACTOR[cleanBarSize(size)]
  const room = Number.isFinite(pageWidth) && pageWidth > 0 ? pageWidth : BAR_WIDTH.field + 2 * WINDOW_MARGIN
  const share = cleanBarWidthPercent(percent)
  // « Auto » follows the size (one « Taille » for the width and the text); a share chosen by hand is the width, whatever the size.
  const automatic = Math.min(Math.max((room * BAR_AUTO_PERCENT) / 100, BAR_WIDTH_MIN), BAR_WIDTH_MAX) * scale
  const wanted = share === null ? Math.min(automatic, BAR_WIDTH_MAX) : Math.min((room * share) / 100, BAR_WIDTH_MAX)
  const width = Math.max(0, Math.round(Math.min(wanted, room - 2 * WINDOW_MARGIN)))
  return { width, list: Math.round(BAR_LIST_HEIGHT * height), previewWidth: Math.round((width * PREVIEW_SHARE) / scale), scale, preview: width >= PREVIEW_MIN_BOX }
}
