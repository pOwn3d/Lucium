// The « ⋯ » of a row (design planches C): a button that shows the other actions of the row in a small card beside it. The actions are ordinary
// buttons that stay in the document while the card is closed, so a row keeps one place for each of its commands; the card is placed with
// `position: fixed`, so the scrolling body of a sheet does not cut it.

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { tipProps } from '../tooltip'
import { Icon } from './Icon'
import './ui.css'
import './rows.css'

const MARGIN = 8

/** The buttons of the card that the arrows go through. */
const reachable = (card: HTMLElement | null): HTMLElement[] => Array.from(card?.querySelectorAll<HTMLElement>('button:not(:disabled):not([aria-disabled="true"])') ?? [])

export function RowMore({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<CSSProperties>()
  const root = useRef<HTMLSpanElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLSpanElement>(null)
  const id = useId()

  // The card follows its button: a scroll of the sheet, or a row that moved, takes it along.
  const follow = useCallback((): void => {
    if (!button.current || !card.current) return
    const at = button.current.getBoundingClientRect()
    const height = card.current.offsetHeight
    const under = at.bottom + 4
    const top = under + height > window.innerHeight - MARGIN ? Math.max(MARGIN, at.top - height - 4) : under
    const right = Math.max(MARGIN, window.innerWidth - at.right)
    setPlace((held) => (held?.top === top && held.right === right ? held : { top, right }))
  }, [])
  useLayoutEffect(() => {
    if (open) follow()
  })
  useEffect(() => {
    if (!open) return
    // Scroll does not bubble: it is heard on the way down, whatever box scrolled.
    document.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    return () => {
      document.removeEventListener('scroll', follow, true)
      window.removeEventListener('resize', follow)
    }
  }, [open, follow])
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent): void => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [open])

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!open) return
    // Escape closes the card alone, not the sheet around it; the arrows stay in the card, not in the rows of the list.
    if (event.key === 'Escape') {
      event.stopPropagation()
      event.preventDefault()
      setOpen(false)
      button.current?.focus()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    // A drop-down of the card opens and walks its own list with the arrows.
    if ((event.target as HTMLElement).closest('[role="combobox"]')) return event.stopPropagation()
    event.stopPropagation()
    event.preventDefault()
    const items = reachable(card.current)
    const at = items.indexOf(document.activeElement as HTMLElement)
    items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }

  // An action that was chosen closes the card and gives the focus back to « ⋯ » (an action that opens a field takes it after). A drop-down (its button
  // and its rows) does not, nor a move, which is often made again.
  const onChoice = (event: MouseEvent): void => {
    const chosen = (event.target as HTMLElement).closest('button:not([role="combobox"])')
    if (!chosen || chosen.matches('[data-action^="move-"]')) return
    setOpen(false)
    if (card.current?.contains(document.activeElement)) button.current?.focus()
  }
  // Tab out of the card closes it. No « where to » (a row moved in the document, a click on nothing) leaves it: the pointer has its own rule above.
  const onBlur = (event: FocusEvent): void => {
    if (event.relatedTarget instanceof Node && !root.current?.contains(event.relatedTarget)) setOpen(false)
  }

  return (
    <span ref={root} className="lu lu-more" onKeyDown={onKeyDown} onBlur={onBlur}>
      <button
        ref={button}
        type="button"
        className="lu-icon-btn"
        data-action="more"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        {...tipProps(label)}
        onClick={() => setOpen(!open)}
      >
        <Icon name="more" />
      </button>
      <span
        ref={card}
        id={id}
        className="lu-more-card"
        role="group"
        aria-label={label}
        hidden={!open}
        style={place}
        onClick={onChoice}
      >
        {children}
      </span>
    </span>
  )
}
