// The line of the command bar chosen with the arrows stays the highlighted one when lines come in around it (the suggestions of the search engine and
// the history answer after the bar is drawn): the highlight is a place in the list, and without this Enter ran whatever had taken that place.

import { useLayoutEffect, useRef } from 'react'

/**
 * `ids` are the lines on screen, in order, `selected` the highlighted place, `picked` whether it was chosen with the arrows (or Home and End), and
 * `listedFor` what the lines answer to: a line chosen for another text is not brought back. A line that left the list leaves the place as it is.
 */
export function useHeldSelection(ids: readonly string[], selected: number, setSelected: (at: number) => void, picked: boolean, listedFor: string): void {
  const held = useRef<{ listedFor: string; id: string; lines: string } | null>(null)
  // A layout effect: the highlight is put back before the new list is painted, so that no key lands on it in between.
  useLayoutEffect(() => {
    const kept = held.current
    const lines = ids.join('\n')
    // Only when the lines or their order changed: a highlight that moves on a list that stays is the person's own move.
    if (picked && kept?.listedFor === listedFor && kept.lines !== lines) {
      const at = ids.indexOf(kept.id)
      if (at >= 0 && at !== selected) return setSelected(at)
    }
    const id = ids[selected]
    held.current = id === undefined ? null : { listedFor, id, lines }
  })
}
