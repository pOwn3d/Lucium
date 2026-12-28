// A favourite goes with no question (context menu, star of the sidebar): the notice gives it back where it was.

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
