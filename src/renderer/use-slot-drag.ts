// The pointer drag of a toolbar button (boards PB01 and PB02), for the bar and for the sheet. The container marks what moves with `data-slot` and
// what takes no drop with `data-fixed`. Nothing is saved before the release; Escape gives the button back.

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { DRAG_MIN_PX, LIFT_MS, dropTarget, placeSlot, type DropTarget } from '@shared/toolbar-drag'
import { showButton, type ToolbarButton, type ToolbarLayout, type ToolbarSlot } from '@shared/toolbar-layout'
import { dragAnnouncement } from './toolbar-words'

/** The way back of a cancelled drag (board PB01, 5); the stylesheet animates it. */
export const RETURN_MS = 200

export interface SlotDrag {
  slot: ToolbarSlot
  x: number
  y: number
  /** `home`: a button of the palette still over it, where it would take nothing away. */
  kind: DropTarget['kind'] | 'back' | 'home'
  /** The bar as a release here would leave it. */
  preview: ToolbarLayout
}

interface Options {
  root: RefObject<HTMLElement | null>
  layout: ToolbarLayout
  commit: (next: ToolbarLayout) => void
  say: (words: string) => void
  palette?: RefObject<HTMLElement | null>
}

export function useSlotDrag(options: Options): { drag: SlotDrag | null; press: (slot: ToolbarSlot, event: ReactPointerEvent) => void } {
  const [drag, setDrag] = useState<SlotDrag | null>(null)
  // The listeners of a drag outlive the render that started it: they read the options of the last one.
  const latest = useRef(options)
  latest.current = options
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  const press = (slot: ToolbarSlot, event: ReactPointerEvent) => {
    if (event.button !== 0 || event.ctrlKey) return
    stop.current?.()
    const origin = { x: event.clientX, y: event.clientY }
    const button = event.currentTarget.getBoundingClientRect()
    const home = { x: (button.left + button.right) / 2, y: (button.top + button.bottom) / 2 }
    let lifted = false
    let moved = false
    let last: SlotDrag = { slot, ...origin, kind: 'forbidden', preview: latest.current.layout }
    let returning: ReturnType<typeof setTimeout> | undefined

    const show = (next: SlotDrag) => {
      last = next
      setDrag(next)
    }
    const lift = () => {
      if (lifted) return
      lifted = true
      show({ ...last, preview: latest.current.layout })
      latest.current.say(dragAnnouncement('lifted', latest.current.layout, slot))
    }
    const held = setTimeout(lift, LIFT_MS)
    const unlisten = () => {
      clearTimeout(held)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', key, true)
    }
    const end = () => {
      unlisten()
      clearTimeout(returning)
      stop.current = null
      setDrag(null)
    }
    // The click that follows a drag is not a click on the button.
    const swallowClick = () => {
      const swallow = (e: Event) => {
        e.preventDefault()
        e.stopPropagation()
      }
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, true))
    }
    const back = () => {
      unlisten()
      show({ ...last, ...home, kind: 'back', preview: latest.current.layout })
      returning = setTimeout(end, RETURN_MS)
    }
    const move = (e: PointerEvent) => {
      if (!moved && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) <= DRAG_MIN_PX) return
      moved = true
      lift()
      const { root, palette, layout } = latest.current
      const container = root.current
      if (!container) return
      const marked = [...container.querySelectorAll<HTMLElement>('[data-slot]')]
      const target = dropTarget(
        {
          bar: container.getBoundingClientRect(),
          slots: marked.filter((el) => el.dataset['slot'] !== slot).map((el) => ({ slot: el.dataset['slot'] as ToolbarSlot, box: el.getBoundingClientRect() })),
          fixed: [...container.querySelectorAll('[data-fixed]')].map((el) => el.getBoundingClientRect()),
          palette: palette?.current?.getBoundingClientRect()
        },
        e.clientX,
        e.clientY
      )
      const preview = target.kind === 'place' ? placeSlot(layout, slot, target.before) : target.kind === 'remove' ? showButton(layout, slot as ToolbarSlot & ToolbarButton, false) : layout
      const kind = target.kind === 'remove' && (layout.hidden as readonly ToolbarSlot[]).includes(slot) ? 'home' : target.kind
      show({ slot, x: e.clientX, y: e.clientY, kind, preview })
    }
    const release = () => {
      if (!moved) {
        // Held and let go where it was: a click, and nothing is in hand any more.
        if (lifted) latest.current.say('')
        return end()
      }
      swallowClick()
      const { layout, commit, say } = latest.current
      if (last.kind === 'forbidden') {
        say(dragAnnouncement('cancelled', layout, slot))
        return back()
      }
      const changed = JSON.stringify(last.preview) !== JSON.stringify(layout)
      if (changed) {
        const wasHidden = (layout.hidden as readonly ToolbarSlot[]).includes(slot)
        say(dragAnnouncement(last.kind === 'remove' ? 'removed' : wasHidden ? 'added' : 'dropped', last.preview, slot))
        commit(last.preview)
      }
      end()
    }
    const cancel = () => {
      if (!lifted) return end()
      latest.current.say(dragAnnouncement('cancelled', latest.current.layout, slot))
      back()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // The sheet under the drag stays open.
      e.preventDefault()
      e.stopPropagation()
      // The button is still held: its click comes with the release, later.
      if (moved) window.addEventListener('pointerup', swallowClick, { once: true })
      cancel()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', key, true)
    stop.current = end
  }

  return { drag, press }
}
