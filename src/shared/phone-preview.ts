// « Aperçu mobile »: the page of one tab is given the room of a phone, in the middle of its pane. It is the native view that is made smaller,
// so the page lays itself out for that width (media queries included) through every navigation, with nothing sent to the page and nothing to
// undo in it. Not `enableDeviceEmulation`: Electron applies it to the widget of the current main frame only, so a new renderer would likely lose it.
// The pixel density, the touch screen and the identity of the browser stay those of the computer (docs/limites-web.md).

import type { Box } from './frame-layout'
import type { TabRuntime } from './model'

/** The phone, in CSS pixels of the page. */
export const PHONE_PREVIEW = { width: 390, height: 844 } as const

/** The phones the bar of the preview offers, in CSS pixels of the page held upright. The first one is the phone a preview starts with. */
export const PHONE_DEVICES = [
  { id: 'iphone-14', name: 'iPhone 14', ...PHONE_PREVIEW },
  { id: 'iphone-15', name: 'iPhone 15', width: 393, height: 852 },
  { id: 'iphone-se', name: 'iPhone SE', width: 375, height: 667 },
  { id: 'iphone-15-pro-max', name: 'iPhone 15 Pro Max', width: 430, height: 932 },
  { id: 'pixel-8', name: 'Pixel 8', width: 412, height: 915 }
] as const

/** What was chosen for a tab in preview. Kept in memory only, as the preview itself. */
export interface PhonePreview {
  device: string
  landscape: boolean
}

/** The height of the bar above a single page in preview (phone-bar.css has the same), and the corners of the phone (planche A08). */
export const PHONE_BAR_HEIGHT = 48
export const PHONE_RADIUS = 40

/** The choice an interface message carries, rebuilt field by field, or null when it is not one. */
export function parsePhonePreview(value: unknown): PhonePreview | null {
  const raw = value as Partial<PhonePreview> | null
  if (!raw || typeof raw.landscape !== 'boolean' || !PHONE_DEVICES.some((each) => each.id === raw.device)) return null
  return { device: raw.device!, landscape: raw.landscape }
}

/** The size of the page for a choice: the phone's, on its side when it is turned. An unknown phone is the first one. */
export function phoneSize(choice?: { device?: string; landscape?: boolean }): { width: number; height: number } {
  const { width, height } = PHONE_DEVICES.find((each) => each.id === choice?.device) ?? PHONE_DEVICES[0]
  return choice?.landscape === true ? { width: height, height: width } : { width, height }
}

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
export function phoneRoomWidth(zoom: number, ui: number, width: number = PHONE_PREVIEW.width): number {
  return Math.round(width * zoom) / ui
}

/**
 * Where the page goes in its pane: the phone centred in it, cut to the pane where the pane is smaller. A page zoomed by `zoom` needs that
 * many times more points to see the same width.
 */
export function phoneBounds(pane: Box, zoom: number, size: { width: number; height: number } = PHONE_PREVIEW): Box {
  const width = Math.min(pane.width, phoneRoomWidth(zoom, 1, size.width))
  const height = Math.min(pane.height, Math.round(size.height * zoom))
  return { x: pane.x + Math.floor((pane.width - width) / 2), y: pane.y + Math.floor((pane.height - height) / 2), width, height }
}
