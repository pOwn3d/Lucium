// The Chrome Web Store drawn inside the tab « Boutique » of the Extensions page: a native view laid over the page by the main process
// (shell/store-view.ts). What the page asks, where the view goes and what it may show are decided here.

import { STORE_ORIGIN } from './web-store'

/** A rectangle: in the CSS pixels of the page as it asks, in points of the window once placed. */
export interface StoreViewRect {
  x: number
  y: number
  width: number
  height: number
}

export const STORE_VIEW_URL = `${STORE_ORIGIN}/`

/** Google's consent screen, which stands before the store on a first visit from the European Union. Without it the store never shows. */
const CONSENT_ORIGIN = 'https://consent.google.com'

const SIDE_MAX = 20_000

/** What the page sent: a rectangle, null to close the view, undefined for anything else. */
export function cleanStoreViewRect(raw: unknown): StoreViewRect | null | undefined {
  if (raw === null) return null
  if (typeof raw !== 'object') return undefined
  if (Object.keys(raw).sort().join(',') !== 'height,width,x,y') return undefined
  const { x, y, width, height } = raw as Record<string, unknown>
  const side = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= SIDE_MAX
  return side(x) && side(y) && side(width) && side(height) ? { x, y, width, height } : undefined
}

/**
 * The view stays on the store (and the consent screen before it): the address bar says « Extensions », so nothing else may be browsed in there.
 * Any other address opens in a tab, with its own address bar; a sign-in too.
 */
export function storeViewShows(url: string): boolean {
  try {
    const { origin } = new URL(url)
    return origin === STORE_ORIGIN || origin === CONSENT_ORIGIN
  } catch {
    // Not an address: not the store's.
    return false
  }
}

/** Where the view goes: `rect` (points, from the corner of the page) cut to the room of the page, so that it never covers the rest of the window. Null: no room. */
export function storeViewBounds(page: StoreViewRect, rect: StoreViewRect): StoreViewRect | null {
  const x = Math.round(Math.min(rect.x, page.width))
  const y = Math.round(Math.min(rect.y, page.height))
  const width = Math.round(Math.min(rect.width, page.width - x))
  const height = Math.round(Math.min(rect.height, page.height - y))
  return width > 0 && height > 0 ? { x: page.x + x, y: page.y + y, width, height } : null
}
