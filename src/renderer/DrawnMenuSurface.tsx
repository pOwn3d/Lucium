// The menu of a page drawn by Lucium, in its view (drawn-menu.tsx): a cover over the whole window, and the interface's menu (ui/Menu.tsx) at the place of
// the pointer, moved so that it is never cut. A click beside the menu, or Escape, closes it.

import { useLayoutEffect, useRef, useState } from 'react'
import { Menu } from './ui/Menu'
import { placeMenu, type DrawnMenuMessage, type Point } from '@shared/page-menu'

export function DrawnMenuSurface({ menu, choose, close }: { menu: DrawnMenuMessage; choose: (id: string) => void; close: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<Point>({ x: menu.x, y: menu.y })
  // Measured before the first paint: the menu never shows where it does not fit.
  useLayoutEffect(() => {
    const rect = box.current?.getBoundingClientRect()
    if (rect) setAt(placeMenu({ x: menu.x, y: menu.y }, { width: rect.width, height: rect.height }, { width: window.innerWidth, height: window.innerHeight }))
  }, [menu])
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
      <div ref={box} className="drawn-menu-box" style={{ left: at.x, top: at.y }}>
        <Menu entries={menu.entries} label={menu.label} onChoose={choose} onClose={close} />
      </div>
    </div>
  )
}
