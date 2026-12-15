// « Aperçu mobile »: the page of one tab is given the room of a phone, in the middle of its pane. It is the native view that is made smaller,
// so the page lays itself out for that width (media queries included) through every navigation, with nothing sent to the page and nothing to
// undo in it. Not `enableDeviceEmulation`: Electron applies it to the widget of the current main frame only, so a new renderer would likely lose it.
// The pixel density, the touch screen and the identity of the browser stay those of the computer (docs/limites-web.md).

import type { Box } from './frame-layout'
import type { TabRuntime } from './model'

/** The phone, in CSS pixels of the page. */
export const PHONE_PREVIEW = { width: 390, height: 844 } as const

/**
 * The zoom of the page the note beside the phone is drawn for, in a single page as in each pane of a split view; undefined where there is no
 * note: a tab not in preview, one whose page is elsewhere (floating video, call window), or a locked space.
 */
export function phoneNoteZoom(runtime: TabRuntime | undefined, spaceLocked: boolean): number | undefined {
  if (spaceLocked || runtime?.floating === true || runtime?.callOut !== undefined) return undefined
  return runtime?.phonePreview?.zoom
}

/**
 * The width the phone takes, in CSS pixels of the interface: what the note beside it has to leave free. `ui` is the zoom of the interface
 * (shared/ui-scale.ts), whose pixels are that many points.
 */
export function phoneRoomWidth(zoom: number, ui: number): number {
  return Math.round(PHONE_PREVIEW.width * zoom) / ui
}

/**
 * Where the page goes in its pane: the phone centred in it, cut to the pane where the pane is smaller. A page zoomed by `zoom` needs that
 * many times more points to see the same width.
 */
export function phoneBounds(pane: Box, zoom: number): Box {
  const width = Math.min(pane.width, phoneRoomWidth(zoom, 1))
  const height = Math.min(pane.height, Math.round(PHONE_PREVIEW.height * zoom))
  return { x: pane.x + Math.floor((pane.width - width) / 2), y: pane.y + Math.floor((pane.height - height) / 2), width, height }
}
