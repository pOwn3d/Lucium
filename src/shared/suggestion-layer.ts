// Where the suggestion « Do the panels look too small? » is drawn (SPEC § 19.5): at the bottom centre of the page area, the area the sheets are centred on
// (§ 19.6), and not at the foot of the sidebar where it covered the bottom bar. It is a small layer of its own, so that the page stays usable around it.

/** The layer, in CSS pixels: the notice (480 px wide, two lines and its button) with the margin its shadow is drawn in, and its distance from the bottom edge of the page area. */
export const SUGGESTION_LAYER = { width: 520, height: 120, bottom: 12 }

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/**
 * The layer over a page area `stage` (points), at the scale `k` of the interface: centred on the area, its bottom edge `bottom` above the area's, and never
 * wider or taller than the area.
 */
export function suggestionBounds(stage: Box, k: number): Box {
  const width = Math.min(Math.round(SUGGESTION_LAYER.width * k), stage.width)
  const height = Math.min(Math.round(SUGGESTION_LAYER.height * k), stage.height)
  return {
    x: stage.x + Math.round((stage.width - width) / 2),
    y: stage.y + stage.height - height - Math.round(SUGGESTION_LAYER.bottom * k),
    width,
    height
  }
}
