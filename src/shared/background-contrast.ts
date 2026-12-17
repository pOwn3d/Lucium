// The contrast of the text and the icons of the sidebar over a video of Lucium, from the measures of scripts/background-contrast/measure.mjs
// (scripts/background-contrast/results.json): for each cell of the sidebar, the brightest picture the framing and the loop allow, before the veil. The veil
// of the video and the text are laid here, with the same functions the sidebar's measure uses (auto-veil.ts). Pure: no file is read here.

import { AA_CONTROL, AA_TEXT, compositeOver, contrastRatio, parseColor } from './contrast'
import { SLEEPING_TITLE_OPACITY, greyOf } from './auto-veil'
import { TEXT_COLORS, VEIL_COLORS } from './space-media'
import type { SpaceBackground } from './space-media'

export interface MeasuredCell {
  luma: number
  aspect: number
  position: number
  second: number
}

export interface ContrastResults {
  columns: [name: string, kind: 'text' | 'icon', left: number, right: number][]
  framings: [aspect: number, position: number][]
  videos: Record<string, { sha256: string; cells: Record<string, MeasuredCell> }>
}

/** The share of its strength the text side of the veil keeps at this share of the width (sidebar.css `.veil-text`: 100 % at 0, 70 % at 55 %, 15 % at 100 %). */
export function textSideShare(x: number): number {
  return x <= 0.55 ? 1 - 0.3 * (x / 0.55) : 0.7 - 0.55 * ((x - 0.55) / 0.45)
}

/**
 * How much of the text shadow the glyph's neighbourhood keeps, as a black laid over the ground behind the text. The sidebar gives the titles, the folders
 * and the « Aujourd'hui » header `text-shadow: 0 0 2px, 0 1px 4px, 0 0 12px at 65 %` of `--text-halo`, which is black (sidebar.css `.text-halo`). For a
 * stroke 1.5 px wide (a 13 px title at weight 500), a Gaussian shadow of blur b has at its peak about 1.5 / (b/2 × 2.5) of its opacity: 0.6, 0.3 and 0.065
 * (× 0.65) for the three layers, which stack to 1 - 0.4 × 0.7 × 0.935 = 0.74. Taken as 0.7, a modelled figure, not a measure of the screen. Icons get no
 * credit: only a few have the shadow (a filter), the favicons and the right-hand buttons have none.
 */
export const TEXT_SHADOW_ALPHA = 0.7

export interface CellContrast {
  cell: string
  column: string
  kind: 'text' | 'icon'
  contrast: number
  need: number
  second: number
  aspect: number
  position: number
}

/**
 * The contrast of the palest text of the list (the title of a sleeping tab) over a picture of this relative luminance, the veil laid at `strength` (0 to 1)
 * over it, then, for a text, its shadow (TEXT_SHADOW_ALPHA of black), then the scrim of a right-hand button (`scrim`, of the veil colour), then the text at its opacity over all of it. An icon is drawn at the same opacity.
 */
export function effectiveContrast(pixelLuminance: number, look: Pick<SpaceBackground, 'veilColor' | 'textColor' | 'textHalo'>, strength: number, shadow: boolean, scrim = 0): number {
  const veil = parseColor(look.veilColor ?? VEIL_COLORS[0])!
  const text = parseColor(look.textColor ?? TEXT_COLORS[0])!
  let ground = compositeOver({ ...veil, a: Math.min(1, Math.max(0, strength)) }, greyOf(pixelLuminance))
  if (shadow) ground = compositeOver({ r: 0, g: 0, b: 0, a: TEXT_SHADOW_ALPHA }, ground)
  if (scrim > 0) ground = compositeOver({ ...veil, a: Math.min(1, scrim) }, ground)
  return contrastRatio({ ...text, a: look.textHalo ? SLEEPING_TITLE_OPACITY.halo : SLEEPING_TITLE_OPACITY.plain }, ground)
}

/**
 * The contrast of the palest text (the title of a sleeping tab) or icon over every cell of a video, the veil at `veil` percent with the shape and colours
 * of `look`. The veil is read at the edge of the cell where it is weakest.
 */
export function cellContrasts(results: ContrastResults, id: string, look: Pick<SpaceBackground, 'veilColor' | 'textColor' | 'textHalo'>, veil: number, scrim = 0): CellContrast[] {
  const video = results.videos[id]
  if (!video) throw new Error(`no measure for ${id}`)
  const kinds = new Map(results.columns.map(([name, kind, , right]) => [name, { kind, right }]))
  return Object.entries(video.cells).map(([cell, measured]) => {
    const column = kinds.get(cell.split('.')[2]!)!
    const contrast = effectiveContrast(measured.luma, look, (veil / 100) * textSideShare(column.right), column.kind === 'text', cell.split('.')[2] === NOT_GUARANTEED_COLUMN ? scrim / 100 : 0)
    return { cell, column: cell.split('.')[2]!, kind: column.kind, contrast, need: column.kind === 'text' ? AA_TEXT : AA_CONTROL, second: measured.second, aspect: measured.aspect, position: measured.position }
  })
}

/** The cell with the least margin over what it needs. */
export function worstCell(cells: readonly CellContrast[]): CellContrast {
  return cells.reduce((worst, cell) => (cell.contrast / cell.need < worst.contrast / worst.need ? cell : worst))
}

/**
 * The trailing icons (the buttons at the right end of a row): the text side of the veil keeps 15 % of its strength there, so no strength of it carries them.
 * Each video comes with a dark scrim behind those buttons instead (`builtinButtonScrim`, the button's own background, the rest of the picture untouched),
 * and `leastVeil` leaves this column to `leastScrim`.
 */
export const NOT_GUARANTEED_COLUMN = 'icon-trail'

/** The least strength (percent, at the step of the slider) at which no guaranteed cell is under what it needs, or null when even 100 % is not enough. */
export function leastVeil(results: ContrastResults, id: string, look: Pick<SpaceBackground, 'veilColor' | 'textColor' | 'textHalo'>): number | null {
  for (let veil = 0; veil <= 100; veil += 5) {
    if (cellContrasts(results, id, look, veil).every((cell) => cell.column === NOT_GUARANTEED_COLUMN || cell.contrast >= cell.need)) return veil
  }
  return null
}

/** The least strength (percent, at the step of 5) of the scrim behind the right-hand buttons that holds their icons at 3:1 over the veil of the video, or null. */
export function leastScrim(results: ContrastResults, id: string, look: Pick<SpaceBackground, 'veilColor' | 'textColor' | 'textHalo'>, veil: number): number | null {
  for (let scrim = 0; scrim <= 100; scrim += 5) {
    if (cellContrasts(results, id, look, veil, scrim).filter((cell) => cell.column === NOT_GUARANTEED_COLUMN).every((cell) => cell.contrast >= cell.need)) return scrim
  }
  return null
}
