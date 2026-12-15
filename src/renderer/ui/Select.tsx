// The drop-down of the new interface, in place of the native <select> (design handoff § 8.3: « menu Lucium, même rendu que § 4.5, bouton 28 px »).
// It chooses one value, so it is the select-only combobox of WAI-ARIA: a button of role combobox whose list is a listbox, drawn as the menu of § 4.5
// (rows, check on the chosen one, accent on the one the keys or the pointer reach). The keyboard focus stays on the button; the option the keys
// reach is its aria-activedescendant. The list is always in the page, hidden while closed, so that aria-controls names it and a check can read it.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { menuEntryByLetter, nextMenuEntry } from '@shared/ui-logic'
import { Icon } from './Icon'
import './ui.css'

export interface SelectOption<T extends string | number> {
  value: T
  label: string
  disabled?: boolean
}

export interface SelectProps<T extends string | number> {
  /** The name of the control and of its list, for screen readers. */
  label?: string
  /** In place of `label`: the id of the visible label that names the control and its list. */
  labelledBy?: string
  describedBy?: string
  id?: string
  options: readonly SelectOption<T>[]
  value: T
  onChange: (value: T) => void
  /** The button stays reachable, so that a tooltip can say why; it opens nothing. */
  disabled?: boolean
  /** An icon of the family before the value. */
  icon?: string
  /** Extra classes on the root, for the width the screen gives it. */
  className?: string
  /** A stable name for the checks that drive the window. */
  dataField?: string
}

/** Rows a page key moves by. */
const PAGE = 8

/** Where the list opens: under the button, or above it when the room under it is short and the room above is larger; from the left edge of the
 *  button, or from its right edge when a list of `width` would leave the window. */
export function listPlacement(button: { top: number; bottom: number; left: number; right: number }, viewport: { width: number; height: number }, wanted: { width: number; height: number }): { above: boolean; end: boolean; maxHeight: number } {
  const below = viewport.height - button.bottom - 8
  const over = button.top - 8
  const above = below < wanted.height && over > below
  const end = button.left + wanted.width > viewport.width - 8 && button.right - wanted.width >= 8
  return { above, end, maxHeight: Math.max(120, Math.floor(above ? over : below)) }
}

export function Select<T extends string | number>({ label, labelledBy, describedBy, id, options, value, onChange, disabled, icon, className, dataField }: SelectProps<T>) {
  const base = useId()
  const listId = `${base}-list`
  const optionId = (index: number): string => `${base}-option-${index}`
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [place, setPlace] = useState<{ above: boolean; end: boolean; maxHeight?: number }>({ above: false, end: false })

  const chosen = options.findIndex((option) => option.value === value)
  const reachable = options.map((option) => !option.disabled)
  const labels = options.map((option) => option.label)

  const show = (index: number): void => {
    const rect = button.current?.getBoundingClientRect()
    if (rect) setPlace(listPlacement(rect, { width: window.innerWidth, height: window.innerHeight }, { width: Math.max(220, rect.width), height: Math.min(options.length * 26 + 10, 320) }))
    setActive(index)
    setOpen(true)
  }
  const close = (): void => {
    setOpen(false)
    setActive(-1)
  }
  const choose = (index: number): void => {
    const option = options[index]
    // A click on an option of a control that is off (a script, the list left in the page) changes nothing either.
    if (!option || option.disabled || disabled) return
    close()
    if (option.value !== value) onChange(option.value)
  }

  // The option the keys reach stays in sight in a list that scrolls.
  useEffect(() => {
    if (open && active >= 0) document.getElementById(`${base}-option-${active}`)?.scrollIntoView?.({ block: 'nearest' })
  }, [open, active, base])

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (disabled) return
    const { key } = event
    const start = chosen >= 0 && reachable[chosen] ? chosen : nextMenuEntry(-1, reachable, 'ArrowDown')
    if (!open) {
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') show(start)
      else if (key === 'Home' || key === 'End') show(nextMenuEntry(start, reachable, key))
      else {
        const byLetter = event.metaKey || event.ctrlKey || event.altKey ? -1 : menuEntryByLetter(start, labels, reachable, key)
        if (byLetter < 0) return
        show(byLetter)
      }
      event.preventDefault()
      return
    }
    if (key === 'Escape') {
      // Escape closes the list only: the sheet or the popover around it stays open.
      event.stopPropagation()
      close()
    } else if (key === 'Tab') {
      // Leaving with Tab changes nothing.
      close()
      return
    } else if (key === 'Enter' || key === ' ' || (key === 'ArrowUp' && event.altKey)) choose(active)
    else if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') setActive(nextMenuEntry(active, reachable, key))
    else if (key === 'PageDown' || key === 'PageUp') {
      let next = active
      for (let step = 0; step < PAGE; step++) {
        const moved = nextMenuEntry(next, reachable, key === 'PageDown' ? 'ArrowDown' : 'ArrowUp')
        if ((key === 'PageDown' && moved < next) || (key === 'PageUp' && moved > next)) break
        next = moved
      }
      setActive(next)
    } else {
      const byLetter = event.metaKey || event.ctrlKey || event.altKey ? -1 : menuEntryByLetter(active, labels, reachable, key)
      if (byLetter < 0) return
      setActive(byLetter)
    }
    event.preventDefault()
  }

  const shown = options[chosen]?.label ?? ''
  return (
    <div className={`lu lu-select${className ? ` ${className}` : ''}`}>
      <button
        ref={button}
        type="button"
        id={id}
        role="combobox"
        className="lu-select-btn"
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-disabled={disabled || undefined}
        data-value={String(value)}
        data-field={dataField}
        onClick={() => (disabled ? undefined : open ? close() : show(chosen >= 0 && reachable[chosen] ? chosen : nextMenuEntry(-1, reachable, 'ArrowDown')))}
        onKeyDown={onKeyDown}
        onBlur={close}
      >
        {icon && <Icon name={icon} />}
        <span className="lu-select-value">{shown}</span>
        <Icon name="chevron" />
      </button>
      <div
        id={listId}
        role="listbox"
        className={`lu-menu lu-select-list${place.above ? ' above' : ''}${place.end ? ' end' : ''}`}
        aria-label={label}
        aria-labelledby={label ? undefined : labelledBy}
        hidden={!open}
        style={open && place.maxHeight ? { maxHeight: place.maxHeight } : undefined}
        // A press in the list must not take the focus from the button: the list would close before the click lands.
        onMouseDown={(event) => event.preventDefault()}
      >
        {options.map((option, index) => (
          <div
            key={String(option.value)}
            id={optionId(index)}
            role="option"
            data-value={String(option.value)}
            aria-selected={index === chosen}
            aria-disabled={option.disabled || undefined}
            className={index === active ? 'lu-menu-row active' : 'lu-menu-row'}
            onPointerEnter={() => !option.disabled && setActive(index)}
            onClick={() => choose(index)}
          >
            <span className="lu-menu-mark">{index === chosen && <Icon name="check" />}</span>
            <span className="lu-menu-label">{option.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
