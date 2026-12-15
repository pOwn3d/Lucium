// The veil under the text of the sidebar when its background is a picture or a video (handoff § 15.3). Pure; the pixels are read by the caller.
//
//   1. The luminance (mean and standard deviation) of the zone under the column of text, on a thumbnail 32 px wide, at each change of picture and
//      once a second at most for a video.
//   2. The colour of the veil is `--fenetre` of the theme.
//   3. Its opacity is the least, by steps of 5 %, at which `--texte` reaches 4.5:1 over the veil laid on the worst luminance of the zone (mean ± 1.5
//      standard deviations): 40 % at the least, 92 % at the most.
//   4. A blur of 14 px behind it. With « Réduire la transparence »: 100 %, no blur.
//
// The veil a file of the user's gets from `auto-veil.ts` (the Fond panel) is the older rule, with its own colours and its own floor; this is the one of
// the new interface, written for the roles of a theme.

import { clamp } from './clamp'
import { greyOf, keepsHandLook, type FramePixels, type Region } from './auto-veil'
import { AA_TEXT, compositeOver, contrastRatio, parseColor } from './contrast'
import type { SpaceBackground } from './space-media'
import { mix } from './theme'

export const VEIL_MIN = 0.4
export const VEIL_MAX = 0.92
export const VEIL_STEP = 0.05
export const VEIL_BLUR_PX = 14
/**
 * How much of the colour of the space goes into the veil, the rest being `--fenetre`. A veil of the neutral `--fenetre` alone, at 60 % to 90 % over a video,
 * turns it grey and dull (card 1728); with the colour of the space the veil is the sidebar's own colour, frosted, and the picture keeps its warmth.
 * The opacity is worked out on the colour this makes, so the contrast is measured, not assumed.
 */
export const VEIL_TINT = 0.5
/** What the picture behind the veil is saturated by (`backdrop-filter`, sidebar.css): the frost takes colour out, this gives it back (luminance is kept). */
export const VEIL_SATURATE = 1.5
/** How far under the last row of the list the veil fades out: the empty part of the column below the rows keeps the picture bare (§ 15.3, point 5). */
export const VEIL_REACH_FADE_PX = 24
/** How many standard deviations from the mean the worst pixel is taken. */
export const VEIL_DEVIATIONS = 1.5
export const THUMBNAIL_WIDTH = 32
/** A video is measured once a second at the most. */
export const VIDEO_MEASURE_INTERVAL_MS = 1000

/** The relative luminance (0 to 1) of the zone under the text: its mean and its standard deviation. */
export interface ZoneLuminance {
  mean: number
  deviation: number
}

export interface SidebarVeil {
  /** A colour of the theme (`--fenetre`), written as it was given. */
  color: string
  /** 0 to 1. */
  opacity: number
  /** In px. */
  blur: number
}

/** The size a picture of this size is brought down to before its pixels are read: 32 px wide, the same shape. */
export function thumbnailSize(width: number, height: number): { width: number; height: number } | null {
  if (!(width > 0 && height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) return null
  return { width: THUMBNAIL_WIDTH, height: Math.max(1, Math.round((THUMBNAIL_WIDTH * height) / width)) }
}

/** Whether a video is measured again: the first time, then once the interval has passed since the last. */
export const shouldMeasureVideo = (lastMeasuredAt: number | null, now: number): boolean => lastMeasuredAt === null || now - lastMeasuredAt >= VIDEO_MEASURE_INTERVAL_MS

const linear = (channel: number): number => {
  const c = channel / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** The mean and the standard deviation of the relative luminance of a frame. A pixel that is mostly transparent is the sidebar under the picture, not the picture. Null when no pixel is left. */
export function measureZone(frame: FramePixels): ZoneLuminance | null {
  const pixels = Math.min(frame.width * frame.height, Math.floor(frame.data.length / 4))
  let count = 0
  let sum = 0
  let squares = 0
  for (let i = 0; i < pixels; i++) {
    const at = i * 4
    if (frame.data[at + 3]! < 128) continue
    const value = 0.2126 * linear(frame.data[at]!) + 0.7152 * linear(frame.data[at + 1]!) + 0.0722 * linear(frame.data[at + 2]!)
    count++
    sum += value
    squares += value * value
  }
  if (count === 0) return null
  const mean = sum / count
  return { mean, deviation: Math.sqrt(Math.max(0, squares / count - mean * mean)) }
}

/** The opacities tried, in order: 40 % to 90 % by 5, then the cap. */
const OPACITIES: readonly number[] = [...Array.from({ length: Math.round((0.9 - VEIL_MIN) / VEIL_STEP) + 1 }, (_, i) => Math.round((VEIL_MIN + i * VEIL_STEP) * 100) / 100), VEIL_MAX]

/** The contrast of `texte` over the veil (`fenetre` at `opacity`) laid on a pixel of this relative luminance. */
export function veiledContrast(texte: string, fenetre: string, opacity: number, luminance: number): number {
  const veil = parseColor(fenetre)
  if (!veil) throw new Error(`veil: not a colour: ${fenetre}`)
  return contrastRatio(texte, compositeOver({ ...veil, a: clamp(opacity, 0, 1) }, greyOf(luminance)))
}

/** The least opacity at which the text reads over the worst pixel of the zone, between VEIL_MIN and VEIL_MAX. Without a measure, the most. */
export function veilOpacity(zone: ZoneLuminance | null, texte: string, fenetre: string): number {
  if (!zone) return VEIL_MAX
  const worst = [clamp(zone.mean - VEIL_DEVIATIONS * zone.deviation, 0, 1), clamp(zone.mean + VEIL_DEVIATIONS * zone.deviation, 0, 1)]
  return OPACITIES.find((opacity) => worst.every((luminance) => veiledContrast(texte, fenetre, opacity, luminance) >= AA_TEXT)) ?? VEIL_MAX
}

/** The colour of the veil: `--fenetre` taken VEIL_TINT of the way to the colour of the space (`--espace`); `--fenetre` alone without one, or if it is not a colour. */
export function veilGround(fenetre: string, espace?: string): string {
  return espace && parseColor(espace) && parseColor(fenetre) ? mix(fenetre, espace, VEIL_TINT) : fenetre
}

/**
 * The veil for a zone: its colour, opacity and blur; opaque, without blur and in the plain `--fenetre` when the system asks to reduce transparency (nothing of
 * the picture is seen then, so there is nothing to keep).
 */
export function sidebarVeil(zone: ZoneLuminance | null, roles: { texte: string; fenetre: string; espace?: string }, reduceTransparency: boolean): SidebarVeil {
  if (reduceTransparency) return { color: roles.fenetre, opacity: 1, blur: 0 }
  const color = veilGround(roles.fenetre, roles.espace)
  return { color, opacity: veilOpacity(zone, roles.texte, color), blur: VEIL_BLUR_PX }
}

// ---------- what the renderer needs to draw it ----------

/** The edge of the sidebar that keeps the picture bare, on each side (§ 15.3, point 5). */
export const VEIL_EDGE_PX = 8

/**
 * Whether the background of a space gets the veil of § 15.3: a picture, a GIF or a video, unless its look was set by hand in the Fond panel (a space the
 * user dressed with their own veil colour, strength or text colour keeps it). The look `auto-veil.ts` measured when the file was added, and the one of the
 * videos Lucium comes with, are the older fixed values this veil replaces.
 */
export const usesColumnVeil = (background: SpaceBackground | undefined): boolean => !!background && background.type !== 'color' && !keepsHandLook(background)

/**
 * The part of a picture (in its own pixels) that lies under the column of text: what a box of `box` shows of it with `object-fit: cover` at `position`
 * (percent, the centre by default), less the edges of the sidebar. Null when the sizes are not sizes or nothing is left.
 */
export function veilRegion(natural: { width: number; height: number }, box: { width: number; height: number }, position: { x: number; y: number } = { x: 50, y: 50 }): Region | null {
  const sizes = [natural.width, natural.height, box.width, box.height]
  if (!sizes.every((size) => size > 0 && Number.isFinite(size))) return null
  const scale = Math.max(box.width / natural.width, box.height / natural.height)
  const shown = { width: box.width / scale, height: box.height / scale }
  const edge = VEIL_EDGE_PX / scale
  const width = shown.width - 2 * edge
  if (!(width > 0)) return null
  return { x: (natural.width - shown.width) * (clamp(position.x, 0, 100) / 100) + edge, y: (natural.height - shown.height) * (clamp(position.y, 0, 100) / 100), width, height: shown.height }
}

/**
 * Where the veil ends, in px from the top of the layer of the background: under the last row of the list, plus the fade. Null (the whole column) when the
 * list is not measured, or when the picture is bare anyway (a veil of 100 % is the window's own colour, nothing to keep).
 */
export function veilReach(listBottom: number, layerHeight: number): number | null {
  if (!(listBottom > 0 && layerHeight > 0) || !Number.isFinite(listBottom) || !Number.isFinite(layerHeight)) return null
  const reach = Math.ceil(listBottom + VEIL_REACH_FADE_PX)
  return reach >= layerHeight ? null : reach
}

/** The custom properties the stylesheet reads the veil from (`.veil-auto` in sidebar.css): its colour, strength, blur and where it ends. */
export function veilVars(veil: SidebarVeil, reach: number | null = null): Record<string, string> {
  return {
    '--veil-auto-color': veil.color,
    '--veil-auto-opacity': `${Math.round(veil.opacity * 100)}%`,
    '--veil-auto-blur': `${veil.blur}px`,
    ...(reach === null || veil.opacity >= 1 ? {} : { '--veil-auto-reach': `${reach}px` })
  }
}
