// @vitest-environment happy-dom
// The drop-down drawn without React (§ 8.3), for the pages that are plain HTML: the same roles, name and keys as ui/Select.tsx (select.test.ts), the
// same markup, so that ui.css draws it the same way.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDomSelect, type DomSelect } from './select-dom'

const OPTIONS = [
  { value: 'auto', label: 'Automatique' },
  { value: 'light', label: 'Clair' },
  { value: 'gone', label: 'Grisé', disabled: true },
  { value: 'dark', label: 'Sombre' }
]

let host: HTMLElement
let select: DomSelect
let onChange: ReturnType<typeof vi.fn<(value: string) => void>>

beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'))
  onChange = vi.fn()
  select = createDomSelect({ id: 'look', label: 'Apparence', onChange })
  host.append(select.element)
  select.setOptions(OPTIONS)
  select.setValue('light')
  select.button.focus()
})
afterEach(() => host.remove())

const press = (key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  document.activeElement!.dispatchEvent(event)
  return event
}
const activeLabel = (): string | null => {
  const id = select.button.getAttribute('aria-activedescendant')
  return id ? document.getElementById(id)!.textContent : null
}
const option = (value: string): HTMLElement => select.list.querySelector<HTMLElement>(`[data-value="${value}"]`)!

describe('the drop-down without React (§ 8.3)', () => {
  it('is a combobox named by its label that shows the value, with its list hidden until it opens', () => {
    const { button, list } = select
    expect(button.id).toBe('look')
    expect(button.getAttribute('role')).toBe('combobox')
    expect(button.getAttribute('aria-label')).toBe('Apparence')
    expect(button.getAttribute('aria-haspopup')).toBe('listbox')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.getAttribute('aria-controls')).toBe(list.id)
    expect(button.querySelector('.lu-select-value')!.textContent).toBe('Clair')
    expect(list.getAttribute('role')).toBe('listbox')
    expect(list.getAttribute('aria-label')).toBe('Apparence')
    expect(list.hidden).toBe(true)
    const options = [...list.querySelectorAll('[role="option"]')]
    expect(options.map((o) => `${o.getAttribute('data-value')}:${o.getAttribute('aria-selected')}`)).toEqual(['auto:false', 'light:true', 'gone:false', 'dark:false'])
    expect(options[2]!.getAttribute('aria-disabled')).toBe('true')
    // The check is on the chosen one only, drawn with the icon of the family.
    expect(list.querySelectorAll('.lu-menu-mark svg').length).toBe(1)
    expect(option('light').querySelector('.lu-menu-mark svg')).not.toBeNull()
  })

  it('takes its name from a visible label when it has none of its own', () => {
    const named = createDomSelect({ labelledBy: 'caption' })
    expect(named.button.getAttribute('aria-labelledby')).toBe('caption')
    expect(named.list.getAttribute('aria-labelledby')).toBe('caption')
    expect(named.button.hasAttribute('aria-label')).toBe(false)
  })

  it('opens on the chosen option with ↓, moves past a disabled one and chooses with Enter', () => {
    press('ArrowDown')
    expect(select.button.getAttribute('aria-expanded')).toBe('true')
    expect(select.list.hidden).toBe(false)
    expect(activeLabel()).toBe('Clair')
    press('ArrowDown')
    expect(activeLabel()).toBe('Sombre')
    press('Enter')
    expect(onChange).toHaveBeenCalledWith('dark')
    expect(select.value).toBe('dark')
    expect(select.list.hidden).toBe(true)
    expect(document.activeElement).toBe(select.button)
  })

  it('goes to the first and last option with Home and End, and by a letter, accents aside', () => {
    press(' ')
    press('End')
    expect(activeLabel()).toBe('Sombre')
    press('ArrowDown')
    expect(activeLabel()).toBe('Automatique')
    press('s')
    expect(activeLabel()).toBe('Sombre')
    press(' ')
    expect(onChange).toHaveBeenCalledWith('dark')
  })

  it('closes on Escape without changing the value, and the window around it does not hear the key', () => {
    const around = vi.fn()
    const listener = (event: KeyboardEvent): void => void (event.key === 'Escape' && around())
    document.addEventListener('keydown', listener)
    press('ArrowDown')
    press('ArrowDown')
    const escape = press('Escape')
    expect(select.list.hidden).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
    expect(around).not.toHaveBeenCalled()
    expect(escape.defaultPrevented).toBe(true)
    // Closed, Escape is the window's again.
    press('Escape')
    expect(around).toHaveBeenCalledTimes(1)
    document.removeEventListener('keydown', listener)
  })

  it('closes on Tab and on losing the focus, the value unchanged', () => {
    press('ArrowDown')
    press('ArrowDown')
    expect(press('Tab').defaultPrevented).toBe(false)
    expect(select.list.hidden).toBe(true)
    press('ArrowDown')
    select.button.blur()
    expect(select.list.hidden).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
    expect(select.value).toBe('light')
  })

  it('opens and chooses with the pointer; a disabled option and the chosen one change nothing', () => {
    select.button.click()
    expect(select.list.hidden).toBe(false)
    option('gone').click()
    expect(select.list.hidden).toBe(false)
    option('light').click()
    expect(onChange).not.toHaveBeenCalled()
    select.button.click()
    option('auto').click()
    expect(onChange).toHaveBeenCalledWith('auto')
    expect(select.button.querySelector('.lu-select-value')!.textContent).toBe('Automatique')
    select.button.click()
    select.button.click()
    expect(select.list.hidden).toBe(true)
  })

  it('holds the first option when it is given a list, keeps the value while a new list still has it, and shows nothing for an empty list', () => {
    const fresh = createDomSelect({ label: 'Fenêtre' })
    expect([fresh.value, fresh.count]).toEqual(['', 0])
    fresh.setOptions([{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }])
    expect([fresh.value, fresh.count]).toEqual(['a', 2])
    fresh.setValue('b')
    fresh.setOptions([{ value: 'c', label: 'C' }, { value: 'b', label: 'B' }])
    expect(fresh.value).toBe('b')
    fresh.setOptions([{ value: 'c', label: 'C' }])
    expect(fresh.value).toBe('c')
    fresh.setOptions([])
    expect([fresh.value, fresh.count, fresh.button.querySelector('.lu-select-value')!.textContent]).toEqual(['', 0, ''])
    expect(fresh.list.querySelectorAll('[role="option"]').length).toBe(0)
  })
})
