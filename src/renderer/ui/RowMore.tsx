// The « ⋯ » of a row (design planches C): a button that shows the other actions of the row in a small card beside it. The actions are ordinary
// buttons that stay in the document while the card is closed, so a row keeps one place for each of its commands; the card is placed with
// `position: fixed`, so the scrolling body of a sheet does not cut it.

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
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

  useLayoutEffect(() => {
    if (!open || !button.current || !card.current) return
    const at = button.current.getBoundingClientRect()
    const height = card.current.offsetHeight
    const under = at.bottom + 4
    setPlace({ top: under + height > window.innerHeight - MARGIN ? Math.max(MARGIN, at.top - height - 4) : under, right: Math.max(MARGIN, window.innerWidth - at.right) })
  }, [open])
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
    event.stopPropagation()
    event.preventDefault()
    const items = reachable(card.current)
    const at = items.indexOf(document.activeElement as HTMLElement)
    items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }

  return (
    <span ref={root} className="lu lu-more" onKeyDown={onKeyDown}>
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
        // An action that was chosen closes the card; a drop-down inside it (its button and its rows) does not.
        onClick={(event) => (event.target as HTMLElement).closest('button:not([role="combobox"])') && setOpen(false)}
      >
        {children}
      </span>
    </span>
  )
}
