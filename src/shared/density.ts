// The density and the shape of the interface (canvas X02): two settings, six combinations. « standard » and « round » are the interface as it has
// always been and set nothing: every rule of renderer/density-shape.css is gated by an attribute of the root that only the other values put there.
// The pages of the web are not touched.

import type { AttributeHost } from './accessibility'
import { SPLIT_RING, pageRadius } from './split'

export const DENSITIES = ['compact', 'standard', 'airy'] as const
export type Density = (typeof DENSITIES)[number]
export const SHAPES = ['round', 'sharp'] as const
export type Shape = (typeof SHAPES)[number]

export const DENSITY_DEFAULT: Density = 'standard'
export const SHAPE_DEFAULT: Shape = 'round'

/** The corners of a page's card when the shape is sharp. */
export const PAGE_RADIUS_SHARP = 5

export const cleanDensity = (value: unknown): Density => DENSITIES.find((density) => density === value) ?? DENSITY_DEFAULT
export const cleanShape = (value: unknown): Shape => SHAPES.find((shape) => shape === value) ?? SHAPE_DEFAULT

/** Puts `data-density` and `data-shape` on the root for a value that is not the default, and takes them off otherwise. Idempotent. */
export function applyDensityShape(root: AttributeHost, look: { density?: unknown; shape?: unknown }): void {
  const density = cleanDensity(look.density)
  const shape = cleanShape(look.shape)
  if (density === DENSITY_DEFAULT) root.removeAttribute('data-density')
  else root.setAttribute('data-density', density)
  if (shape === SHAPE_DEFAULT) root.removeAttribute('data-shape')
  else root.setAttribute('data-shape', shape)
}

/** The corners of a page's card, inside the ring of a focused pane when `ringed` (the sharp card is 5, so its page inside the ring is 3). */
export function cardRadius(shape: Shape, ringed: boolean): number {
  if (shape !== 'sharp') return pageRadius(ringed)
  return ringed ? Math.max(0, PAGE_RADIUS_SHARP - SPLIT_RING) : PAGE_RADIUS_SHARP
}
