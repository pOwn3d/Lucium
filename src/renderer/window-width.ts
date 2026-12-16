import { useSyncExternalStore } from 'react'
import { drawnSidebarWidth, floatingSidebarWidth } from '@shared/frame-layout'

const onResize = (changed: () => void): (() => void) => {
  if (typeof window.addEventListener !== 'function') return () => {}
  window.addEventListener('resize', changed)
  return () => window.removeEventListener('resize', changed)
}

/** The width of the window of this surface, followed: what is docked in a narrow window is drawn narrower (shared/frame-layout.ts). */
export const useWindowWidth = (): number => useSyncExternalStore(onResize, () => window.innerWidth, () => 0)

/** The width the sidebar is drawn at. The floating copy is in a view of its own, which the shell already sized from the window. */
export function useSidebarWidth(wanted: number, floating: boolean, margin: number): number {
  const width = useWindowWidth()
  return floating ? floatingSidebarWidth(wanted, width) : drawnSidebarWidth(wanted, width, margin)
}
