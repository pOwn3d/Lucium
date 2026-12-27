// « Fenêtre à taille arrondie » (Vie privée et sécurité): a site can read the exact size of the page, which helps to recognize a browser from one visit to the
// next. With the setting on, the page takes the room of the nearest size under its own, in steps of 200 x 100 of its own CSS pixels, centred, and the rest of
// its place is left as bands. Pure geometry, in points of the window.

import type { Box } from './frame-layout'

export const ROUND_STEP = { width: 200, height: 100 } as const

/** A room and the rounded page inside it, in the CSS pixels of the interface: what it draws the bands from. */
export interface RoundedRoom {
  room: Box
  page: Box
}

/** The page of a window whose interface is not scaled (mini window, application window), and the bands it leaves when it lost size. */
export function roundedPlace(room: Box, zoom: number): { page: Box; rounded?: RoundedRoom } {
  const page = roundedBounds(room, zoom)
  return page.width === room.width && page.height === room.height ? { page } : { page, rounded: { room, page } }
}

/** The page inside `pane`. `zoom` is the page's own (its CSS pixel in points). A side shorter than one step is kept as it is. */
export function roundedBounds(pane: Box, zoom: number): Box {
  const side = (points: number, step: number): number => {
    // The division of a size that is a whole number of steps must not fall one step short.
    const steps = Math.floor(points / zoom / step + 1e-6)
    return steps < 1 ? points : Math.min(points, Math.round(steps * step * zoom))
  }
  if (!(zoom > 0)) return pane
  const width = side(pane.width, ROUND_STEP.width)
  const height = side(pane.height, ROUND_STEP.height)
  return { x: pane.x + Math.floor((pane.width - width) / 2), y: pane.y + Math.floor((pane.height - height) / 2), width, height }
}
