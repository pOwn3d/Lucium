// A menu drawn by Lucium, in its view (drawn-menu.tsx): a cover over the whole window, and the interface's menu (ui/Menu.tsx) at the place of the pointer,
// moved so that it is never cut. A click beside the menu, or Escape, closes it. A menu taller than the window scrolls, with an arrow at the top and one at
// the bottom (SPEC § 4.5, MENUS.md § 4): the pointer resting on one scrolls that way.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Menu } from './ui/Menu'
import { Icon } from './ui/Icon'
import { MENU_MARGIN, MENU_SCROLL_STEP, placeMenu, scrollArrows, type DrawnMenuMessage, type Point } from '@shared/page-menu'

/** How often the menu scrolls while the pointer rests on an arrow. */
const SCROLL_EVERY_MS = 16

export function DrawnMenuSurface({ menu, choose, close }: { menu: DrawnMenuMessage; choose: (id: string) => void; close: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<Point>({ x: menu.x, y: menu.y })
  const [arrows, setArrows] = useState({ up: false, down: false })
  const scrolling = useRef<ReturnType<typeof setInterval>>(undefined)
  const list = (): HTMLElement | null => box.current?.querySelector<HTMLElement>(':scope > .lu-menu') ?? null
  const measure = (): void => {
    const element = list()
    const next = element ? scrollArrows(element.scrollTop, element.scrollHeight, element.clientHeight) : { up: false, down: false }
    setArrows((was) => (was.up === next.up && was.down === next.down ? was : next))
  }
  /** The way the menu is scrolling while the pointer rests on an arrow: -1 up, 1 down, 0 not at all. */
  const way = useRef<-1 | 0 | 1>(0)
  const stop = (): void => {
    clearInterval(scrolling.current)
    way.current = 0
  }
  const start = (direction: -1 | 1) => (): void => {
    stop()
    way.current = direction
    scrolling.current = setInterval(() => list()?.scrollBy({ top: direction * MENU_SCROLL_STEP }), SCROLL_EVERY_MS)
  }
  // Measured before the first paint: the menu never shows where it does not fit.
  useLayoutEffect(() => {
    const rect = box.current?.getBoundingClientRect()
    if (rect) setAt(placeMenu({ x: menu.x, y: menu.y, align: menu.align, above: menu.above }, { width: rect.width, height: rect.height }, { width: window.innerWidth, height: window.innerHeight }, MENU_MARGIN, menu.within))
    measure()
  }, [menu])
  // The arrows follow what the menu holds, and what scrolled it. A submenu opens beside its menu (out of its flow): it neither makes it taller nor scrolls with it.
  useEffect(() => {
    const element = list()
    if (!element) return
    const watcher = new MutationObserver(measure)
    watcher.observe(element, { childList: true, subtree: true })
    element.addEventListener('scroll', measure)
    window.addEventListener('resize', measure)
    return () => {
      stop()
      watcher.disconnect()
      element.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [menu])
  // The end is reached: its arrow goes (the pointer never leaves it) and the scrolling stops with it.
  useEffect(() => {
    if ((way.current === -1 && !arrows.up) || (way.current === 1 && !arrows.down)) stop()
  }, [arrows])
  return (
    <div
      className="drawn-menu-cover"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        if (event.target === event.currentTarget) close()
      }}
    >
      {/* A menu taller than its page scrolls inside it: the height it may take, read by drawn-menu.css. */}
      <div ref={box} className="drawn-menu-box" style={{ left: at.x, top: at.y, ...(menu.within ? { '--menu-room': `${menu.within.bottom - menu.within.top - 2 * MENU_MARGIN}px` } : {}) }}>
        <Menu entries={menu.entries} label={menu.label} onChoose={choose} onClose={close} />
        {/* The keys scroll the menu by themselves (the entry that takes the focus comes into view): the arrows are for the pointer, and hidden from screen readers. */}
        {arrows.up && (
          <div className="lu drawn-menu-arrow up" aria-hidden="true" onPointerEnter={start(-1)} onPointerLeave={stop}>
            <Icon name="chevron-up" />
          </div>
        )}
        {arrows.down && (
          <div className="lu drawn-menu-arrow down" aria-hidden="true" onPointerEnter={start(1)} onPointerLeave={stop}>
            <Icon name="chevron" />
          </div>
        )}
      </div>
    </div>
  )
}
