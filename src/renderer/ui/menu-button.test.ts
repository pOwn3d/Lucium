// @vitest-environment happy-dom
// The button that opens a menu of actions, mounted: it says it has a menu, opens it with a click or ↓, does the action of the entry chosen, and gives
// the focus back to itself when Escape closes the menu, and closes when the focus leaves it and its menu.

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MenuButton } from './MenuButton'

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

const ENTRIES = [
  { id: 'hour', label: 'La dernière heure' },
  { id: 'day', label: 'Les dernières 24 heures' }
]
function mount(disabled = false) {
  const onChoose = vi.fn()
  act(() => root.render(createElement(MenuButton, { entries: ENTRIES, onChoose, disabled, variant: 'text-danger', children: 'Effacer une période…' })))
  return { onChoose, button: host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')! }
}
const press = (key: string): void => act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))
const menu = (): HTMLElement | null => host.querySelector('[role="menu"]')

describe('MenuButton', () => {
  it('opens its menu, named by its text, with a click, and does the action of the entry chosen', () => {
    const { button, onChoose } = mount()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(menu()).toBeNull()
    act(() => button.click())
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(menu()!.getAttribute('aria-label')).toBe('Effacer une période…')
    expect([...menu()!.querySelectorAll('[role="menuitem"]')].map((entry) => entry.textContent)).toEqual(['La dernière heure', 'Les dernières 24 heures'])
    act(() => menu()!.querySelector<HTMLElement>('[data-entry="day"]')!.click())
    expect(onChoose).toHaveBeenCalledWith('day')
    expect(menu()).toBeNull()
  })

  it('opens with ↓ on the first entry, and Escape closes it with the focus back on the button and nothing done', () => {
    const { button, onChoose } = mount()
    act(() => button.focus())
    press('ArrowDown')
    expect(document.activeElement?.getAttribute('data-entry')).toBe('hour')
    press('ArrowDown')
    press('Escape')
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(button)
    expect(onChoose).not.toHaveBeenCalled()
  })

  it('stays open while the focus moves between the button and its menu, and closes when the focus goes elsewhere', () => {
    const { button, onChoose } = mount()
    const elsewhere = host.appendChild(document.createElement('button'))
    act(() => button.focus())
    press('ArrowDown')
    expect(document.activeElement?.getAttribute('data-entry')).toBe('hour')
    act(() => button.focus())
    expect(menu()).not.toBeNull()
    act(() => menu()!.querySelector<HTMLElement>('[data-entry="hour"]')!.focus())
    act(() => elsewhere.focus())
    expect(menu()).toBeNull()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(onChoose).not.toHaveBeenCalled()
  })

  it('stays closed when it is off', () => {
    const { button } = mount(true)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    act(() => button.click())
    act(() => button.focus())
    press('ArrowDown')
    expect(menu()).toBeNull()
  })

  // The right click on the history button opens the panel with this menu already open (« Effacer une période… », MENUS.md § 1.11).
  it('opens at once when asked to (openAtStart), and stays closed otherwise', () => {
    act(() => root.render(createElement(MenuButton, { entries: ENTRIES, onChoose: vi.fn(), openAtStart: true, children: 'Effacer une période…' })))
    expect(menu()).not.toBeNull()
    expect(host.querySelector('button[aria-haspopup="menu"]')!.getAttribute('aria-expanded')).toBe('true')
    act(() => root.render(null))
    mount()
    expect(menu()).toBeNull()
  })
})

describe('MenuButton, where its menu is drawn', () => {
  // « Gérer les espaces » is 640 px wide and cuts what overflows: the menu of its last button must end at that button and be out of the panel's flow.
  it('ends at the right edge of its button when asked to, and is set in the window', () => {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return (this.tagName === 'BUTTON' ? { left: 596, right: 628, top: 100, bottom: 128 } : { left: 0, right: 0, top: 0, bottom: 0 }) as DOMRect
    })
    const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200)
    act(() => root.render(createElement(MenuButton, { entries: ENTRIES, onChoose: vi.fn(), end: true, children: '⋯' })))
    act(() => host.querySelector<HTMLButtonElement>('button')!.click())
    expect(menu()!.style.position).toBe('fixed')
    expect(menu()!.style.left).toBe('428px')
    expect(menu()!.style.top).toBe('132px')
    rect.mockRestore()
    width.mockRestore()
  })
})
