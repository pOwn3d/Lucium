// The contrast of the text and the icons of the sidebar over a video of Lucium, from the measures of scripts/background-contrast/measure.mjs
// (scripts/background-contrast/results.json): for each cell of the sidebar, the brightest picture the framing and the loop allow, before the veil. The veil
// of the video and the text are laid here, with the same functions the sidebar's measure uses (auto-veil.ts). Pure: no file is read here.

import { AA_CONTROL, AA_TEXT, compositeOver, contrastRatio, parseColor } from './contrast'
import { greyOf } from './auto-veil'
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
  videos: Record<string, { sha256: string; cells: Record<string, MeasuredCell>; spread: number[] }>
}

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
 * The contrast of the letters or of an icon over a picture of this relative luminance: the even veil laid at `strength` (0 to 1) over it, then the scrim
 * of a right-hand button (`scrim`, of the veil colour), then the ink over both. The sidebar draws the text of a video at full colour (a sleeping title
 * too, sidebar.css); an icon is taken at ICON_OPACITY, the one of a sleeping tab's.
 */
export function effectiveContrast(pixelLuminance: number, look: Pick<SpaceBackground, 'veilColor' | 'textColor'>, strength: number, scrim = 0, opacity = 1): number {
  const veil = parseColor(look.veilColor ?? VEIL_COLORS[0])!
  const text = parseColor(look.textColor ?? TEXT_COLORS[0])!
  let ground = compositeOver({ ...veil, a: Math.min(1, Math.max(0, strength)) }, greyOf(pixelLuminance))
  if (scrim > 0) ground = compositeOver({ ...veil, a: Math.min(1, scrim) }, ground)
  return contrastRatio({ ...text, a: opacity }, ground)
}

export const ICON_OPACITY = 0.85

/** The contrast over each zone of a video, the veil at `veil` percent with the colours of `look`. */
export function cellContrasts(results: ContrastResults, id: string, look: Pick<SpaceBackground, 'veilColor' | 'textColor'>, veil: number, scrim = 0): CellContrast[] {
  const video = results.videos[id]
  if (!video) throw new Error(`no measure for ${id}`)
  const kinds = new Map(results.columns.map(([name, kind]) => [name, kind]))
  return Object.entries(video.cells).map(([cell, measured]) => {
    const kind = kinds.get(cell)!
    const contrast = effectiveContrast(measured.luma, look, veil / 100, cell === NOT_GUARANTEED_COLUMN ? scrim / 100 : 0, kind === 'text' ? 1 : ICON_OPACITY)
    return { cell, column: cell, kind, contrast, need: kind === 'text' ? AA_TEXT : AA_CONTROL, second: measured.second, aspect: measured.aspect, position: measured.position }
  })
}

/** The cell with the least margin over what it needs. */
export function worstCell(cells: readonly CellContrast[]): CellContrast {
  return cells.reduce((worst, cell) => (cell.contrast / cell.need < worst.contrast / worst.need ? cell : worst))
}

/**
 * The trailing icons (the buttons at the right end of a row): the veil of a video is chosen for the letters and may be too weak for them.
 * Each video comes with a dark scrim behind those buttons instead (`builtinButtonScrim`, the button's own background, the rest of the picture untouched),
 * and `leastVeil` leaves this column to `leastScrim`.
 */
export const NOT_GUARANTEED_COLUMN = 'icon-trail'

/** The least strength (percent, at the step of the slider) at which no guaranteed cell is under what it needs, or null when even 100 % is not enough. */
export function leastVeil(results: ContrastResults, id: string, look: Pick<SpaceBackground, 'veilColor' | 'textColor'>): number | null {
  for (let veil = 0; veil <= 100; veil += 5) {
    if (cellContrasts(results, id, look, veil).every((cell) => cell.column === NOT_GUARANTEED_COLUMN || cell.contrast >= cell.need)) return veil
  }
  return null
}

/** The least strength (percent, at the step of 5) of the scrim behind the right-hand buttons that holds their icons at 3:1 over the veil of the video, or null. */
export function leastScrim(results: ContrastResults, id: string, look: Pick<SpaceBackground, 'veilColor' | 'textColor'>, veil: number): number | null {
  for (let scrim = 0; scrim <= 100; scrim += 5) {
    if (cellContrasts(results, id, look, veil, scrim).filter((cell) => cell.column === NOT_GUARANTEED_COLUMN).every((cell) => cell.contrast >= cell.need)) return scrim
  }
  return null
}
