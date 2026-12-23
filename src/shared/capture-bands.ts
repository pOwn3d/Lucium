// How a full-page capture is cut into strips. Chromium refuses a picture taller than 16 384 px in one go, and a page sets its own size: the capture
// takes the page strip by strip and the strips are joined into one picture (src/main/engine/png-stitch.ts). Pure: sizes in, strips out.

/** The tallest picture Chromium draws in one go, in device pixels (the size of its texture). */
export const CAPTURE_TEXTURE_MAX = 16_384
/** The most device pixels one strip holds: a strip is decoded whole in memory (4 bytes a pixel), so a very wide page gets lower strips. */
export const CAPTURE_BAND_MAX_PIXELS = 24_000_000
/** Pages wider than this many device pixels are cut: a page sets its own width as freely as its height. */
export const CAPTURE_MAX_WIDTH = 16_000
/** Safety bound in device pixels, far above any real page: a page without an end (an endless feed) must not grow the picture until the memory runs out. */
export const CAPTURE_MAX_HEIGHT = 100_000
/** The other safety bound, in device pixels, on the whole picture (a wide page reaches it before the height above); it is also what a canvas of the browser can still show. */
export const CAPTURE_MAX_PIXELS = 250_000_000

export interface CaptureStrip {
  y: number
  height: number
}

export interface CapturePlan {
  width: number
  height: number
  strips: CaptureStrip[]
  /** The height the picture was cut at, when the page was taller than the safety bound; null when the whole page is in it. */
  cutAt: number | null
}

const side = (value: number): number => (Number.isFinite(value) ? Math.max(Math.ceil(value), 1) : 1)
// A scale under 1 (a zoomed-out page) or unreadable is read as 1: a higher scale only makes strips lower, which is the safe side.
const scaleOf = (scale: number): number => (Number.isFinite(scale) && scale > 1 ? scale : 1)

/**
 * A size the page measured in its own CSS px, in the device independent px the capture and the window of the capture are asked for: `zoom`
 * (the page zoom, ⌘+ ⌘−) times as many. An unreadable zoom is read as 100 %.
 */
export function zoomedSize(size: { width: number; height: number }, zoom: number): { width: number; height: number } {
  const factor = Number.isFinite(zoom) && zoom > 0 ? zoom : 1
  // The small margin keeps the error of the multiplication (1000 × 1.1) from adding a blank pixel.
  const up = (value: number): number => Math.ceil(value * factor - 1e-6)
  return { width: up(size.width), height: up(size.height) }
}

/** The tallest strip, in device independent px, that stays under the texture of Chromium once drawn at this screen scale: floor(16 384 / scale). */
export function captureBandMaxHeight(scale: number): number {
  return Math.max(1, Math.floor(CAPTURE_TEXTURE_MAX / scaleOf(scale)))
}

/** The tallest page of this width (device independent px), at this screen scale, the safety bounds allow: they count device pixels. At least one pixel. */
export function captureMaxHeight(width: number, scale: number): number {
  const s = scaleOf(scale)
  const deviceWidth = Math.max(1, Math.ceil(width * s))
  const device = Math.min(CAPTURE_MAX_HEIGHT, Math.floor(CAPTURE_MAX_PIXELS / deviceWidth))
  return Math.max(1, Math.floor(device / s))
}

/**
 * The strips that cover a page of this size (device independent px, see `zoomedSize`) from its top left corner, at least one pixel each way; whole page unless a safety bound is
 * passed. `scale` is the screen scale of the page (2 on a Retina screen): a strip is drawn at that scale, so it is cut lower for the texture.
 */
export function planCapture(size: { width: number; height: number }, scale: number): CapturePlan {
  const s = scaleOf(scale)
  const width = Math.min(side(size.width), Math.max(1, Math.floor(CAPTURE_MAX_WIDTH / s)))
  const wanted = side(size.height)
  const max = captureMaxHeight(width, s)
  const height = Math.min(wanted, max)
  const deviceWidth = Math.max(1, Math.ceil(width * s))
  const byMemory = Math.max(1, Math.floor(Math.floor(CAPTURE_BAND_MAX_PIXELS / deviceWidth) / s))
  const stripHeight = Math.max(1, Math.min(captureBandMaxHeight(s), byMemory))
  const strips: CaptureStrip[] = []
  for (let y = 0; y < height; y += stripHeight) strips.push({ y, height: Math.min(stripHeight, height - y) })
  return { width, height, strips, cutAt: wanted > max ? max : null }
}
