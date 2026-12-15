// @vitest-environment happy-dom
// The drop-down of § 8.3, mounted: its roles and name, what each key does with the list open or closed, what a disabled control or option refuses,
// and that Escape closes the list without closing the sheet around it.

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listPlacement, Select, type SelectProps } from './Select'

let host: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const OPTIONS = [
  { value: 'auto', label: 'Automatique' },
  { value: 'light', label: 'Clair' },
  { value: 'gone', label: 'Grisé', disabled: true },
  { value: 'dark', label: 'Sombre' }
] as const
type Look = (typeof OPTIONS)[number]['value']

function mount(props: Partial<SelectProps<Look>> = {}) {
  const onChange = vi.fn()
  act(() => root.render(createElement(Select<Look>, { label: 'Apparence', options: OPTIONS, value: 'light', onChange, ...props })))
  const button = host.querySelector<HTMLButtonElement>('[role="combobox"]')!
  act(() => button.focus())
  return { onChange, button, list: host.querySelector<HTMLElement>('[role="listbox"]')! }
}
const press = (key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  act(() => void document.activeElement!.dispatchEvent(event))
  return event
}
const activeLabel = (button: HTMLElement): string | null => {
  const id = button.getAttribute('aria-activedescendant')
  return id ? document.getElementById(id)!.textContent : null
}

describe('Select (§ 8.3)', () => {
  it('is a combobox named by its label that shows the value, with its list of options hidden until it opens', () => {
    const { button, list } = mount()
    expect(button.getAttribute('aria-label')).toBe('Apparence')
    expect(button.getAttribute('aria-haspopup')).toBe('listbox')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.getAttribute('aria-controls')).toBe(list.id)
    expect(button.textContent).toBe('Clair')
    expect(list.hidden).toBe(true)
    expect(list.getAttribute('aria-label')).toBe('Apparence')
    const options = [...list.querySelectorAll('[role="option"]')]
    expect(options.map((o) => `${o.getAttribute('data-value')}:${o.getAttribute('aria-selected')}`)).toEqual(['auto:false', 'light:true', 'gone:false', 'dark:false'])
    expect(options[2]!.getAttribute('aria-disabled')).toBe('true')
  })

  it('opens on the chosen option with ↓, moves past a disabled one and chooses with Enter', () => {
    const { button, list, onChange } = mount()
    press('ArrowDown')
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(list.hidden).toBe(false)
    expect(activeLabel(button)).toBe('Clair')
    press('ArrowDown')
    expect(activeLabel(button)).toBe('Sombre')
    press('Enter')
    expect(onChange).toHaveBeenCalledWith('dark')
    expect(list.hidden).toBe(true)
    expect(document.activeElement).toBe(button)
  })

  it('goes to the first and last option with Home and End, and from the end back to the top with ↓', () => {
    const { button } = mount()
    press(' ')
    press('End')
    expect(activeLabel(button)).toBe('Sombre')
    press('ArrowDown')
    expect(activeLabel(button)).toBe('Automatique')
    press('Home')
    expect(activeLabel(button)).toBe('Automatique')
    press('ArrowUp')
    expect(activeLabel(button)).toBe('Sombre')
  })

  it('goes to the option a letter starts, closed or open, accents aside', () => {
    const { button, onChange } = mount()
    press('s')
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(activeLabel(button)).toBe('Sombre')
    press('a')
    expect(activeLabel(button)).toBe('Automatique')
    press(' ')
    expect(onChange).toHaveBeenCalledWith('auto')
  })

  it('closes on Escape without changing the value, and the sheet around it does not hear the key', () => {
    const sheet = vi.fn()
    const { button, list, onChange } = mount()
    const listener = (event: KeyboardEvent): void => void (event.key === 'Escape' && sheet())
    document.body.addEventListener('keydown', listener)
    press('ArrowDown')
    press('ArrowDown')
    const escape = press('Escape')
    expect(list.hidden).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
    expect(sheet).not.toHaveBeenCalled()
    expect(escape.defaultPrevented).toBe(true)
    // Closed, Escape is the sheet's again.
    press('Escape')
    expect(sheet).toHaveBeenCalledTimes(1)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    document.body.removeEventListener('keydown', listener)
  })

  it('closes on Tab and on losing the focus, the value unchanged', () => {
    const { button, list, onChange } = mount()
    press('ArrowDown')
    press('ArrowDown')
    const tab = press('Tab')
    expect(tab.defaultPrevented).toBe(false)
    expect(list.hidden).toBe(true)
    press('ArrowDown')
    act(() => button.blur())
    expect(list.hidden).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('opens and chooses with the pointer; a disabled option and the chosen one change nothing', () => {
    const { button, list, onChange } = mount()
    act(() => button.click())
    expect(list.hidden).toBe(false)
    const option = (value: string) => list.querySelector<HTMLElement>(`[data-value="${value}"]`)!
    act(() => option('gone').click())
    expect(list.hidden).toBe(false)
    act(() => option('light').click())
    expect(onChange).not.toHaveBeenCalled()
    act(() => button.click())
    act(() => option('auto').click())
    expect(onChange).toHaveBeenCalledWith('auto')
    act(() => button.click())
    act(() => button.click())
    expect(list.hidden).toBe(true)
  })

  it('a disabled control stays reachable and opens nothing', () => {
    const { button, list, onChange } = mount({ disabled: true })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    act(() => button.click())
    press('ArrowDown')
    press('s')
    expect(list.hidden).toBe(true)
    act(() => list.querySelector<HTMLElement>('[data-value="dark"]')!.click())
    expect(onChange).not.toHaveBeenCalled()
  })

  it('carries numbers as numbers, and a value no option has shows no label', () => {
    const onChange = vi.fn()
    act(() => root.render(createElement(Select<number>, { label: 'Délai', options: [{ value: 5, label: '5 minutes' }, { value: 30, label: '30 minutes' }], value: 7, onChange })))
    const button = host.querySelector<HTMLButtonElement>('[role="combobox"]')!
    expect(button.dataset.value).toBe('7')
    expect(button.textContent).toBe('')
    act(() => button.focus())
    press('ArrowDown')
    expect(activeLabel(button)).toBe('5 minutes')
    press('Enter')
    expect(onChange).toHaveBeenCalledWith(5)
  })

  it('takes its name from a visible label when it has no label of its own', () => {
    act(() => root.render(createElement(Select<Look>, { labelledBy: 'look-label', id: 'look', options: OPTIONS, value: 'auto', onChange: () => undefined })))
    expect(host.querySelector('[role="combobox"]')!.getAttribute('aria-labelledby')).toBe('look-label')
    expect(host.querySelector('[role="combobox"]')!.id).toBe('look')
    expect(host.querySelector('[role="listbox"]')!.getAttribute('aria-labelledby')).toBe('look-label')
  })
})

describe('listPlacement', () => {
  const view = { width: 800, height: 600 }
  it('opens under the button while the list fits there', () => {
    expect(listPlacement({ top: 100, bottom: 128, left: 100, right: 254 }, view, { width: 220, height: 200 })).toEqual({ above: false, end: false, maxHeight: 464 })
  })
  it('opens above near the bottom of the window, and scrolls within the room it has', () => {
    expect(listPlacement({ top: 500, bottom: 528, left: 100, right: 254 }, view, { width: 220, height: 200 })).toEqual({ above: true, end: false, maxHeight: 492 })
  })
  it('stays under when the room above is smaller still, and is never shorter than 120 px', () => {
    expect(listPlacement({ top: 60, bottom: 88, left: 100, right: 254 }, { width: 800, height: 150 }, { width: 220, height: 200 })).toEqual({ above: false, end: false, maxHeight: 120 })
  })
  it('lines up with the right edge of a button near the right of the window', () => {
    expect(listPlacement({ top: 100, bottom: 128, left: 640, right: 794 }, view, { width: 220, height: 200 }).end).toBe(true)
  })
})
