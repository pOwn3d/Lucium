// ⌥↑ / ⌥↓ on a focused favourite tile move it one place, as they move a focused tab row: the keyboard's equivalent of the drag and drop.
// Not a shortcut of the menu bar, which would take those keys from the text of the pages.

import { useEffect, useRef, type KeyboardEvent } from 'react'
import { api } from './api'

/**
 * The key handler of the favourite tiles; `ids` is their order on screen. It answers true when the press was its own.
 * The tile keeps the focus once the new order is drawn: the list may take it out of the document to put it back, which drops the focus.
 */
export function useFavoriteMoveKeys(ids: readonly string[]): (event: KeyboardEvent<HTMLButtonElement>, id: string) => boolean {
  const order = ids.join()
  const moved = useRef<{ tile: HTMLElement; from: string; until: number } | null>(null)
  useEffect(() => {
    const wanted = moved.current
    if (!wanted) return
    // A move that never comes (first or last tile) is forgotten after a second.
    if (Date.now() > wanted.until) moved.current = null
    else if (order !== wanted.from) {
      moved.current = null
      wanted.tile.focus()
    }
  })
  return (event, id) => {
    if ((event.key !== 'ArrowUp' && event.key !== 'ArrowDown') || !event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return false
    event.preventDefault()
    moved.current = { tile: event.currentTarget, from: order, until: Date.now() + 1000 }
    void api().dispatch({ type: 'favorite/move', id, direction: event.key === 'ArrowUp' ? -1 : 1 })
    return true
  }
}
