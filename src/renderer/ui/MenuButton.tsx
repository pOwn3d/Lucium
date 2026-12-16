// A button that opens a menu of actions (design handoff § 4.5), where a native <select> used to stand as a list of actions under a title entry
// (« Effacer une période… »): a drop-down chooses a value (Select.tsx); this one does something, so it is a menu button of WAI-ARIA.
// The menu takes the focus on its first entry when it opens (Menu.tsx) and gives it back to the button when it closes.

import { useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { menuPlacement } from '@shared/ui-logic'
import type { ButtonVariant } from './controls'
import { Menu, type MenuEntry } from './Menu'
import './ui.css'

export interface MenuButtonProps {
  /** The text of the button; it also names the menu, unless `label` does. */
  children: string
  /** The name of the menu when the text of the button is shorter than what the menu does (« Autre langue… » → « Traduire dans une autre langue »). */
  label?: string
  /** The name of the button itself when its text is a mark (« ⋯ »). */
  buttonLabel?: string
  /** Extra classes on the root, for the place the screen gives it. */
  className?: string
  entries: readonly MenuEntry[]
  onChoose: (id: string) => void
  variant?: ButtonVariant
  disabled?: boolean
  /** The menu opens above the button (a foot of a sheet). */
  above?: boolean
  /** The menu ends at the right edge of its button (a button at the end of a row). */
  end?: boolean
  /** The menu is open when the button first appears (the panel was opened by the right click that names it). */
  openAtStart?: boolean
}

export function MenuButton({ children, label, buttonLabel, className, entries, onChoose, variant = 'secondary', disabled, above, end, openAtStart = false }: MenuButtonProps) {
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(openAtStart)
  const onKeyDown = (event: KeyboardEvent): void => {
    if (open || disabled || !['ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    setOpen(true)
  }
  // The menu is set in the window, not in the box of its button: a list that scrolls or a panel that cuts what overflows would hide its entries. It
  // follows its button while something scrolls under it.
  useLayoutEffect(() => {
    if (!open) return
    const place = (): void => {
      const button = root.current?.querySelector<HTMLElement>(':scope > button')
      const menu = root.current?.querySelector<HTMLElement>(':scope > .lu-menu')
      if (!button || !menu) return
      // At the origin first: what a fixed box is placed from is not the window under a transformed ancestor (a sheet that is still appearing).
      Object.assign(menu.style, { position: 'fixed', left: '0px', top: '0px', right: 'auto', bottom: 'auto', maxHeight: '' })
      const origin = menu.getBoundingClientRect()
      const spot = menuPlacement(button.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }, { width: menu.offsetWidth, height: menu.scrollHeight }, { above, end })
      Object.assign(menu.style, { left: `${spot.left - origin.left}px`, top: `${spot.top - origin.top}px`, maxHeight: `${spot.maxHeight}px`, overflowY: 'auto' })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, above, end])
  // The focus leaving the button and its menu (Tab, a click elsewhere) closes the menu.
  const onBlur = (event: FocusEvent): void => {
    if (!root.current?.contains(event.relatedTarget as Node | null)) setOpen(false)
  }
  return (
    <div ref={root} className={`lu lu-menu-button${above ? ' above' : ''}${className ? ` ${className}` : ''}`} onKeyDown={onKeyDown} onBlur={onBlur}>
      <button type="button" className={`lu-btn ${variant}`} aria-haspopup="menu" aria-expanded={open} aria-disabled={disabled || undefined} aria-label={buttonLabel} title={buttonLabel} onClick={() => !disabled && setOpen(!open)}>
        {children}
      </button>
      {open && (
        <Menu
          entries={entries}
          label={label ?? buttonLabel ?? children}
          onChoose={(id) => {
            setOpen(false)
            onChoose(id)
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}
