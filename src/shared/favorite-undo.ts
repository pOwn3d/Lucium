// A favourite goes with no question (context menu, star of the address field): the notice gives it back where it was. One that is added says so, with the way back.

import { t } from './i18n'
import type { Favorite } from './model'
import type { Action } from './sidebar-actions'

export function favoriteRemovedUndo(before: { favorites: readonly Favorite[] }, after: { favorites: readonly Favorite[] }, action: Action): { notice: string; undo: Action } | undefined {
  if (action.type !== 'favorite/remove') return undefined
  const index = before.favorites.findIndex((f) => f.id === action.id)
  const favorite = before.favorites[index]
  if (!favorite || after.favorites.some((f) => f.id === favorite.id)) return undefined
  return { notice: t('browser.favori-retire', { name: favorite.title || favorite.url }), undo: { type: 'favorite/restore', favorite, index } }
}

/** A drop puts the tile under the eyes of the person (`toIndex`): only the star, the menus and the shortcut say that it arrived. */
export function favoriteAddedUndo(before: { favorites: readonly Favorite[] }, after: { favorites: readonly Favorite[] }, action: Action): { notice: string; undo: Action } | undefined {
  if (action.type !== 'favorite/add' || action.toIndex !== undefined) return undefined
  const added = after.favorites.find((f) => f.url === action.url && !before.favorites.some((b) => b.id === f.id))
  return added && { notice: t('browser.ajoute-aux-favoris'), undo: { type: 'favorite/remove', id: added.id } }
}
