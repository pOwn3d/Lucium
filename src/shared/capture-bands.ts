// How a full-page capture is cut into strips. Chromium refuses a picture taller than 16 384 px in one go, and a page sets its own size: the capture
// takes the page strip by strip and the strips are joined into one picture (src/main/engine/png-stitch.ts). Pure: sizes in, strips out.

/** The tallest strip asked of Chromium at once, under what it can draw (16 384). */
export const CAPTURE_BAND_MAX_HEIGHT = 16_000
/** The most pixels one strip holds: a strip is decoded whole in memory (4 bytes a pixel), so a very wide page gets lower strips. */
export const CAPTURE_BAND_MAX_PIXELS = 24_000_000
/** Pages wider than this are cut: a page sets its own width as freely as its height. */
export const CAPTURE_MAX_WIDTH = 16_000
/** Safety bound, far above any real page: a page without an end (an endless feed) must not grow the picture until the memory runs out. */
export const CAPTURE_MAX_HEIGHT = 100_000
/** The other safety bound, on the whole picture (a wide page reaches it before the height above); it is also what a canvas of the browser can still show. */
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

/** The tallest picture of this width the safety bounds allow, at least one pixel. */
export function captureMaxHeight(width: number): number {
  return Math.max(1, Math.min(CAPTURE_MAX_HEIGHT, Math.floor(CAPTURE_MAX_PIXELS / Math.max(1, width))))
}

/** The strips that cover a page of this size from its top left corner, at least one pixel each way; whole page unless a safety bound is passed. */
export function planCapture(size: { width: number; height: number }): CapturePlan {
  const width = Math.min(side(size.width), CAPTURE_MAX_WIDTH)
  const wanted = side(size.height)
  const max = captureMaxHeight(width)
  const height = Math.min(wanted, max)
  const stripHeight = Math.max(1, Math.min(CAPTURE_BAND_MAX_HEIGHT, Math.floor(CAPTURE_BAND_MAX_PIXELS / width)))
  const strips: CaptureStrip[] = []
  for (let y = 0; y < height; y += stripHeight) strips.push({ y, height: Math.min(stripHeight, height - y) })
  return { width, height, strips, cutAt: wanted > max ? max : null }
}
