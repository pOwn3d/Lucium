// The drop-down of § 8.3 for the pages that are not drawn by React (the command window of the window share is plain HTML and a script): the same
// markup, classes, roles and keys as ui/Select.tsx, built with the DOM. It chooses one value, so it is the select-only combobox of WAI-ARIA: a button of
// role combobox whose list is a listbox drawn as the menu of § 4.5. The focus stays on the button; the option the keys reach is its
// aria-activedescendant. The list is always in the page, hidden while closed, so that aria-controls names it.

import { listPlacement, nextMenuEntry, selectKeyOutcome } from '@shared/ui-logic'
import { iconShapes } from './Icon'
import './ui.css'

export interface DomSelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface DomSelectConfig {
  /** The id of the button, so that a check can find it. */
  id?: string
  /** The name of the control and of its list, for screen readers. */
  label?: string
  /** In place of `label`: the id of the visible label that names the control and its list. */
  labelledBy?: string
  /** Called with the value chosen, never for the value already held. */
  onChange?: (value: string) => void
}

export interface DomSelect {
  element: HTMLElement
  button: HTMLButtonElement
  list: HTMLElement
  /** The value held, `''` while there is no option. */
  readonly value: string
  readonly count: number
  /** Replaces the options. The value held stays when an option still has it; otherwise the first option is held, as a native select does. */
  setOptions(options: readonly DomSelectOption[]): void
  setValue(value: string): void
}

let sequence = 0
const SVG = 'http://www.w3.org/2000/svg'

/** An icon of the family, as the `Icon` component of React draws it. */
function icon(name: string): HTMLSpanElement {
  const holder = document.createElement('span')
  holder.className = 'lu-icon'
  holder.dataset['size'] = '16'
  const svg = document.createElementNS(SVG, 'svg')
  for (const [key, value] of Object.entries({ width: '16', height: '16', viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(key, value)
  for (const { tag, props } of iconShapes(name)) {
    const shape = document.createElementNS(SVG, tag)
    for (const [key, value] of Object.entries(props)) shape.setAttribute(key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`), value)
    svg.append(shape)
  }
  holder.append(svg)
  return holder
}

export function createDomSelect({ id, label, labelledBy, onChange }: DomSelectConfig): DomSelect {
  const base = `lu-select-${++sequence}`
  const listId = `${base}-list`
  const optionId = (index: number): string => `${base}-option-${index}`

  const element = document.createElement('div')
  element.className = 'lu lu-select'
  const button = document.createElement('button')
  button.type = 'button'
  if (id) button.id = id
  button.setAttribute('role', 'combobox')
  button.className = 'lu-select-btn'
  if (label) button.setAttribute('aria-label', label)
  if (labelledBy) button.setAttribute('aria-labelledby', labelledBy)
  button.setAttribute('aria-haspopup', 'listbox')
  button.setAttribute('aria-expanded', 'false')
  button.setAttribute('aria-controls', listId)
  const shown = document.createElement('span')
  shown.className = 'lu-select-value'
  button.append(shown, icon('chevron'))
  const list = document.createElement('div')
  list.id = listId
  list.setAttribute('role', 'listbox')
  list.className = 'lu-menu lu-select-list'
  if (label) list.setAttribute('aria-label', label)
  else if (labelledBy) list.setAttribute('aria-labelledby', labelledBy)
  list.hidden = true
  // A press in the list must not take the focus from the button: the list would close before the click lands.
  list.addEventListener('mousedown', (event) => event.preventDefault())
  element.append(button, list)

  let options: readonly DomSelectOption[] = []
  let value = ''
  let open = false
  let active = -1

  const chosen = (): number => options.findIndex((option) => option.value === value)
  const reachable = (): boolean[] => options.map((option) => !option.disabled)
  const rows = (): HTMLElement[] => [...list.querySelectorAll<HTMLElement>('[role="option"]')]

  const paint = (): void => {
    const held = chosen()
    shown.textContent = options[held]?.label ?? ''
    button.dataset['value'] = value
    button.setAttribute('aria-expanded', String(open))
    if (open && active >= 0) button.setAttribute('aria-activedescendant', optionId(active))
    else button.removeAttribute('aria-activedescendant')
    list.hidden = !open
    rows().forEach((row, index) => {
      row.setAttribute('aria-selected', String(index === held))
      row.className = index === active ? 'lu-menu-row active' : 'lu-menu-row'
      row.firstElementChild!.replaceChildren(...(index === held ? [icon('check')] : []))
    })
    if (open && active >= 0) rows()[active]?.scrollIntoView?.({ block: 'nearest' })
  }

  const show = (index: number): void => {
    const rect = button.getBoundingClientRect()
    const place = listPlacement(rect, { width: window.innerWidth, height: window.innerHeight }, { width: Math.max(220, rect.width), height: Math.min(options.length * 26 + 10, 320) })
    list.classList.toggle('above', place.above)
    list.classList.toggle('end', place.end)
    list.style.maxHeight = `${place.maxHeight}px`
    active = index
    open = true
    paint()
  }
  const close = (): void => {
    open = false
    active = -1
    paint()
  }
  const choose = (index: number): void => {
    const option = options[index]
    if (!option || option.disabled) return
    close()
    if (option.value !== value) {
      value = option.value
      paint()
      onChange?.(value)
    }
  }

  button.addEventListener('click', () => {
    if (open) close()
    else show(chosen() >= 0 && reachable()[chosen()] ? chosen() : nextMenuEntry(-1, reachable(), 'ArrowDown'))
  })
  button.addEventListener('blur', close)
  button.addEventListener('keydown', (event) => {
    const outcome = selectKeyOutcome({ open, active, chosen: chosen(), reachable: reachable(), labels: options.map((option) => option.label), key: event.key, altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey })
    if (outcome.action === 'open') show(outcome.index)
    else if (outcome.action === 'move') {
      active = outcome.index
      paint()
    } else if (outcome.action === 'choose') choose(outcome.index)
    else if (outcome.action === 'close') close()
    // Escape closes the list only: the window around it, which closes on Escape, does not hear the key.
    if (outcome.stop) event.stopPropagation()
    if (outcome.prevent) event.preventDefault()
  })

  const setOptions = (next: readonly DomSelectOption[]): void => {
    options = next
    if (!options.some((option) => option.value === value)) value = options[0]?.value ?? ''
    list.replaceChildren(
      ...options.map((option, index) => {
        const row = document.createElement('div')
        row.id = optionId(index)
        row.setAttribute('role', 'option')
        row.dataset['value'] = option.value
        if (option.disabled) row.setAttribute('aria-disabled', 'true')
        const mark = document.createElement('span')
        mark.className = 'lu-menu-mark'
        const text = document.createElement('span')
        text.className = 'lu-menu-label'
        text.textContent = option.label
        row.append(mark, text)
        row.addEventListener('pointerenter', () => {
          if (option.disabled) return
          active = index
          paint()
        })
        row.addEventListener('click', () => choose(index))
        return row
      })
    )
    open = false
    active = -1
    paint()
  }

  setOptions([])
  return {
    element,
    button,
    list,
    get value() {
      return value
    },
    get count() {
      return options.length
    },
    setOptions,
    setValue(next: string) {
      if (options.some((option) => option.value === next)) {
        value = next
        paint()
      }
    }
  }
}
