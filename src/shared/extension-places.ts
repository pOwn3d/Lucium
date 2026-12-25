// Where Lucium offers the button of an extension, besides the windows with tabs (which always do): mini windows and web application windows. Off for
// every extension until the person ticks it. It does NOT limit what an extension reads: the engine loads an extension for a whole profile, so its
// content scripts and its permissions hold in every page of that profile, whatever window shows it. Pure rules.

import { EXTENSION_ID } from './extension-overflow'
import { extensionRows, type ExtensionRow } from './extensions-popover'
import type { ExtensionInfo } from './ipc'
import { isRecord } from './record'

export const EXTENSION_PLACES = ['little', 'app'] as const
export type ExtensionPlace = (typeof EXTENSION_PLACES)[number]
/** For each extension id, the kinds of window that offer its button. */
export type ExtensionPlaces = Record<string, ExtensionPlace[]>

export const EXTENSION_PLACES_MAX = 200
/** Icons drawn in the header of such a window; the others are in the menu of the button. */
export const PLACE_PINNED_MAX = 2

export function cleanExtensionPlaces(raw: unknown): ExtensionPlaces {
  if (!isRecord(raw)) return {}
  const kept: ExtensionPlaces = {}
  let count = 0
  for (const [id, value] of Object.entries(raw)) {
    if (count >= EXTENSION_PLACES_MAX) break
    if (!EXTENSION_ID.test(id) || !Array.isArray(value)) continue
    const places = EXTENSION_PLACES.filter((place) => value.includes(place))
    if (places.length === 0) continue
    kept[id] = places
    count++
  }
  return kept
}

export function offeredIn(places: ExtensionPlaces | undefined, id: string, place: ExtensionPlace): boolean {
  return places?.[id]?.includes(place) === true
}

/** The setting after a tick or an untick. */
export function withPlace(places: ExtensionPlaces, id: string, place: ExtensionPlace, on: boolean): ExtensionPlaces {
  const now = places[id] ?? []
  const next = on ? [...now, place] : now.filter((one) => one !== place)
  return cleanExtensionPlaces({ ...places, [id]: next })
}

/** The rows a window of this kind offers: switched on in the profile of its page, and ticked for this kind. Pinned first, then by name. */
export function placeRows(extensions: readonly Pick<ExtensionInfo, 'id' | 'name' | 'enabled' | 'profileId'>[], profileId: string, places: ExtensionPlaces | undefined, place: ExtensionPlace, unpinned: readonly string[]): ExtensionRow[] {
  return extensionRows(extensions, profileId, unpinned).filter((row) => row.enabled && offeredIn(places, row.id, place))
}

/** The icons the header draws. */
export function placePinned(rows: readonly ExtensionRow[]): string[] {
  return rows.filter((row) => row.pinned).slice(0, PLACE_PINNED_MAX).map((row) => row.id)
}
