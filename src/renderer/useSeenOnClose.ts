import { useEffect, useRef } from 'react'

/**
 * For a note that is said once: calls `markSeen` when the surface that showed it closes. Not while it is still on screen, or marking it would take it
 * away under the eyes of the one reading it.
 */
export function useSeenOnClose(shown: boolean, markSeen: () => void): void {
  const seen = useRef(false)
  const mark = useRef(markSeen)
  mark.current = markSeen
  useEffect(() => {
    if (shown) seen.current = true
  }, [shown])
  useEffect(
    () => () => {
      if (seen.current) mark.current()
    },
    []
  )
}
