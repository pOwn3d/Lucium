// What the system asks of the window itself (macOS « Réduire la transparence » and « Augmenter le contraste »), followed as it changes.
// The two media queries are the ones Chromium answers from those switches; the window is drawn opaque while either one matches (shared/window-look.ts).

import { useEffect, useState } from 'react'
import type { SystemLook } from '@shared/window-look'

const QUERIES = { reduceTransparency: '(prefers-reduced-transparency: reduce)', highContrast: '(prefers-contrast: more)' } as const

const read = (): SystemLook => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return {}
  return { reduceTransparency: window.matchMedia(QUERIES.reduceTransparency).matches, highContrast: window.matchMedia(QUERIES.highContrast).matches }
}

/** The system's two preferences that force an opaque window; both false where there is no window to ask (the static render of a test). */
export function useSystemLook(): SystemLook {
  const [look, setLook] = useState(read)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const lists = Object.values(QUERIES).map((query) => window.matchMedia(query))
    const listen = () => setLook((was) => { const next = read(); return was.reduceTransparency === next.reduceTransparency && was.highContrast === next.highContrast ? was : next })
    listen()
    for (const list of lists) list.addEventListener('change', listen)
    return () => { for (const list of lists) list.removeEventListener('change', listen) }
  }, [])
  return look
}
