import type { TooltipRequest } from './ipc'

/** Longest text or keycap list taken from a UI surface: the capsule is a label or a sentence or two (it wraps), never a page. */
export const TOOLTIP_TEXT_MAX = 300
export const TOOLTIP_KEYS_MAX = 5
/** Longest name of one keycap: four characters hold « Ctrl » away from macOS (shared with `acceleratorKeys`, which decides what a tooltip may draw). */
export const TOOLTIP_KEY_MAX = 4

/** Reads a request from a UI surface; anything that is not a short label at a finite point is refused (null). */
export function parseTooltip(raw: unknown): TooltipRequest | null {
  const r = raw as Partial<TooltipRequest> | null
  if (!r || typeof r.text !== 'string' || r.text.length === 0 || r.text.length > TOOLTIP_TEXT_MAX) return null
  if (typeof r.x !== 'number' || typeof r.y !== 'number' || !Number.isFinite(r.x) || !Number.isFinite(r.y)) return null
  if (r.detail !== undefined && (typeof r.detail !== 'string' || r.detail.length === 0 || r.detail.length > TOOLTIP_TEXT_MAX)) return null
  if (r.keys !== undefined && (!Array.isArray(r.keys) || r.keys.length > TOOLTIP_KEYS_MAX || r.keys.some((k) => typeof k !== 'string' || k.length === 0 || k.length > TOOLTIP_KEY_MAX))) return null
  // The only variant is the media player's bubble; any other name would be a surface asking for a look it does not have.
  if (r.variant !== undefined && r.variant !== 'media') return null
  if (r.side !== undefined && r.side !== 'left' && r.side !== 'right' && r.side !== 'under' && r.side !== 'above') return null
  if (r.top !== undefined && (typeof r.top !== 'number' || !Number.isFinite(r.top))) return null
  return { text: r.text, ...(r.detail ? { detail: r.detail } : {}), ...(r.keys ? { keys: r.keys } : {}), x: r.x, y: r.y, ...(r.variant ? { variant: r.variant } : {}), ...(r.side ? { side: r.side } : {}), ...(r.top !== undefined ? { top: r.top } : {}) }
}
