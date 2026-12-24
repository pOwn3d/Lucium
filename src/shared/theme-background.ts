// The « Fond de la barre latérale » section of the theme panel: which segment a background belongs to, which of Lucium's videos the grid shows, and
// the three framings the « Cadrage » segment offers. Pure, so it is tested without a screen.

import { BUILTIN_BACKGROUND_IDS, builtinVideoFile, type BuiltinBackgroundId } from './builtin-backgrounds'
import { contrastRatio } from './contrast'
import { CENTERED_POSITION, TEXT_COLORS, type SpaceBackground } from './space-media'

/** The segments, in the order the panel shows them. */
export const BAR_FILLS = ['none', 'color', 'image', 'video'] as const
export type BarFill = (typeof BAR_FILLS)[number]

/** The segment a background belongs to: an animated picture is a picture. */
export function barFill(background: Pick<SpaceBackground, 'type'> | undefined): BarFill {
  if (!background) return 'none'
  return background.type === 'gif' ? 'image' : background.type
}

/** The videos the grid shows before « Voir les N vidéos », in the order of the board. */
const FIRST_VIDEOS: readonly BuiltinBackgroundId[] = ['aurores-boreales', 'temple-brume', 'foret', 'village', 'montagnes', 'ville-cyberpunk', 'fonds-marins', 'hublot-spatial', 'taverne', 'ile-flottante', 'route-synthwave', 'chambre-pluie']

/** Every video: the first ones of the board, then the others. */
export const THEME_VIDEOS: readonly BuiltinBackgroundId[] = [...FIRST_VIDEOS, ...BUILTIN_BACKGROUND_IDS.filter((id) => !FIRST_VIDEOS.includes(id))]

/** The videos drawn: all of them, or the first ones, where the chosen one takes the last place when it is further down (so its mark is seen). */
export function visibleVideos(all: boolean, currentFile: string | undefined): readonly BuiltinBackgroundId[] {
  if (all) return THEME_VIDEOS
  const current = THEME_VIDEOS.find((id) => builtinVideoFile(id) === currentFile)
  return current && !FIRST_VIDEOS.includes(current) ? [...FIRST_VIDEOS.slice(0, -1), current] : FIRST_VIDEOS
}

export const FRAMINGS = ['top', 'center', 'bottom'] as const
export type Framing = (typeof FRAMINGS)[number]
export const FRAMING_Y: Readonly<Record<Framing, number>> = { top: 0, center: CENTERED_POSITION.y, bottom: 100 }

/** The segment that says where the video is framed in height; none for a height set by hand with the frame. */
export function framingOf(background: Pick<SpaceBackground, 'position'>): Framing | null {
  const y = background.position?.y ?? CENTERED_POSITION.y
  return FRAMINGS.find((framing) => FRAMING_Y[framing] === y) ?? null
}

/** The letters over a plain colour behind the bar: the ones that stand out most from it. */
export function colorBackdropTone(hex: string): 'light' | 'dark' {
  const [light, , , dark] = TEXT_COLORS
  return contrastRatio(light, hex) >= contrastRatio(dark, hex) ? 'light' : 'dark'
}
