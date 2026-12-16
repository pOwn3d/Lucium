// A button that opens a menu of actions (design handoff § 4.5), where a native <select> used to stand as a list of actions under a title entry
// (« Effacer une période… »): a drop-down chooses a value (Select.tsx); this one does something, so it is a menu button of WAI-ARIA.
// The menu takes the focus on its first entry when it opens (Menu.tsx) and gives it back to the button when it closes.

import { useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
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
  /** The menu is open when the button first appears (the panel was opened by the right click that names it). */
  openAtStart?: boolean
}

export function MenuButton({ children, label, buttonLabel, className, entries, onChoose, variant = 'secondary', disabled, above, openAtStart = false }: MenuButtonProps) {
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(openAtStart)
  const onKeyDown = (event: KeyboardEvent): void => {
    if (open || disabled || !['ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    setOpen(true)
  }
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
