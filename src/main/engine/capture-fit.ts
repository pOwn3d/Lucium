// How tall the window of a full-page capture must be for a block that scrolls on its own. Only the window is resized and the block measured,
// both given by the caller, so that the rule is out of Electron.

/** How many times the window is made taller again, after the first one, at most: a page that shows its sections as they come needs several. */
export const CAPTURE_GROW_ROUNDS = 10
/** How much shorter the window is made to see which part of the content follows its height (an end space in vh). */
export const CAPTURE_PROBE_PX = 200

/** The window, what the block holds and how tall the block is, as the page says them. */
export interface CaptureBlock {
  window: number
  content: number
  block: number
}

/** The measure of the page, read field by field: null when it does not say. */
export function readCaptureBlock(raw: unknown): CaptureBlock | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { window, content, block } = raw as Record<string, unknown>
  const read = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
  return read(window) && read(content) && read(block) ? { window, content, block } : null
}

/**
 * Makes the window `first` tall, then taller while the block still hides something of its own. What only follows the height of the window (an
 * end space of 50vh, sections of one window each) is not chased: it would fill the picture with blank and never be reached.
 * Answers whether the block grows with the window at all (if not, a taller window shows nothing more: the caller gives it back), how tall the
 * window was left and how much is still out of it.
 */
export async function fitCaptureWindow(
  first: number,
  max: number,
  measure: () => Promise<CaptureBlock | null>,
  resize: (height: number) => Promise<void>
): Promise<{ follows: boolean; height: number; hidden: number }> {
  const start = await measure()
  let height = first
  await resize(height)
  let now = await measure()
  if (!start || !now) return { follows: true, height, hidden: 0 }
  if (height > start.window + 1 && now.block <= start.block + 1) return { follows: false, height, hidden: 0 }
  /** How many pixels of content come with each pixel of window. */
  let share = 0
  // What the block would still hide if the parts that follow the window had kept their first size.
  const short = (at: CaptureBlock): number => at.content - share * (height - start.window) - at.block
  // The page rounds to whole pixels: a share read over the probe is that much off, over the whole growth. No share, no error.
  const slack = (): number => (share > 0 ? 1 + (height - start.window) / CAPTURE_PROBE_PX : 1)
  let before = Number.POSITIVE_INFINITY
  for (let round = 0; round < CAPTURE_GROW_ROUNDS && now.content - now.block > 1 && height < max; round++) {
    await resize(height - CAPTURE_PROBE_PX)
    const smaller = await measure()
    share = smaller ? Math.max(0, (now.content - smaller.content) / CAPTURE_PROBE_PX) : share
    const follow = smaller ? (now.block - smaller.block) / CAPTURE_PROBE_PX : 0
    const missing = short(now)
    const grows = follow > 0 && missing > slack() && missing < before
    if (grows) {
      before = missing
      height = Math.min(height + Math.ceil(missing / follow), max)
    }
    await resize(height)
    // Also after the probe alone: what is drawn on demand has to be drawn again before the picture.
    now = (await measure()) ?? now
    if (!grows) break
  }
  const hidden = short(now)
  return { follows: true, height, hidden: hidden > slack() ? hidden : 0 }
}
