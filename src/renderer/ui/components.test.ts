// @vitest-environment happy-dom
// The components of the new interface, mounted: what the keyboard does in them, what a disabled control refuses and where the focus starts.

import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Button, Field, IconButton, SearchField, Segmented, Switch } from './controls'
import { Menu, SUBMENU_DELAY_MS, type MenuEntry } from './Menu'
import { Dialog, ListRow, Message, Messages, Popover, Sheet, type SheetProps } from './surfaces'

vi.mock('../api', () => ({ api: () => ({ tooltip: () => undefined }) }))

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
  vi.useRealTimers()
})

const mount = (element: ReactElement): void => act(() => root.render(element))
const one = (selector: string): HTMLElement => host.querySelector<HTMLElement>(selector)!
const press = (key: string): void => act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))
const click = (element: HTMLElement): void => act(() => element.click())
/** The pointer goes from one element to another (null: from outside the window), as React reads enter and leave. */
const move = (from: HTMLElement | null, to: HTMLElement): void =>
  act(() => void (from ?? to).dispatchEvent(new MouseEvent(from ? 'pointerout' : 'pointerover', { bubbles: true, relatedTarget: from ? to : null })))
const wait = (ms: number): void => act(() => void vi.advanceTimersByTime(ms))

const sheets = import.meta.glob('./ui.css', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

/** What the cascade of ui.css gives `property` on `element` when the pseudo-classes of `states` hold: a test DOM has no pointer and no keyboard focus. */
function cascaded(element: Element, property: string, states: readonly string[]): string | undefined {
  let best = { weight: -1, value: undefined as string | undefined }
  for (const [, selectors, body] of sheets['./ui.css']!.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const value = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`).exec(body!)?.[1]?.trim()
    if (value === undefined || selectors!.includes('@') || selectors!.includes('::')) continue
    for (const selector of selectors!.split(',')) {
      // A state that does not hold makes the selector match nothing; one that holds is taken out, outside `:not()`.
      const plain = states.reduce((rest, state) => rest.replaceAll(`:${state}`, ''), selector.trim())
      if (/:(hover|active|focus|focus-visible|focus-within)\b/.test(plain) || !element.matches(plain)) continue
      const weight = (selector.replace(/:(not|where)\(/g, ' (').match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g)?.length ?? 0) * 100 + (selector.match(/(^|[\s>+~])[a-z]+/g)?.length ?? 0)
      if (weight >= best.weight) best = { weight, value }
    }
  }
  return best.value
}

describe('buttons and switches', () => {
  it('a disabled or busy button stays reachable and does nothing', () => {
    const onClick = vi.fn()
    mount(createElement('div', null, createElement(Button, { disabled: true, onClick, children: 'Off' }), createElement(Button, { busy: true, onClick, children: 'Busy' })))
    for (const button of host.querySelectorAll('button')) {
      expect(button.disabled).toBe(false)
      click(button)
    }
    expect(onClick).not.toHaveBeenCalled()
    expect(one('button[aria-disabled="true"]').textContent).toBe('Off')
    expect(one('button[aria-busy="true"]').textContent).toBe('Busy')
  })

  it('a disabled switch does not turn', () => {
    const onChange = vi.fn()
    mount(createElement(Switch, { label: 'Veille', checked: false, disabled: true, onChange }))
    click(one('[role="switch"]'))
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('the segmented selector', () => {
  it('is one stop for Tab, and the arrows choose and move the focus', () => {
    const onChange = vi.fn()
    const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]
    mount(createElement(Segmented<string>, { label: 'Theme', options, value: 'a', onChange }))
    expect([...host.querySelectorAll<HTMLElement>('[role="radio"]')].map((radio) => radio.tabIndex)).toEqual([0, -1])
    act(() => one('[aria-checked="true"]').focus())
    press('ArrowRight')
    expect(onChange).toHaveBeenCalledWith('b')
    expect(document.activeElement!.textContent).toBe('B')
  })
})

describe('the menu', () => {
  const entries: MenuEntry[] = [
    { id: 'open', label: 'Open' },
    { id: 'sep', type: 'separator' },
    { id: 'off', label: 'Off', disabled: true },
    { id: 'move', label: 'Move', submenu: [{ id: 'work', label: 'Work' }] }
  ]

  it('starts on its first entry, skips what cannot be chosen, and chooses with Return', () => {
    const onChoose = vi.fn()
    mount(createElement(Menu, { entries, label: 'Tab', onChoose, onClose: vi.fn() }))
    expect(document.activeElement!.textContent).toBe('Open')
    press('ArrowDown')
    expect(document.activeElement!.textContent).toBe('Move')
    press('Home')
    press('Enter')
    expect(onChoose).toHaveBeenCalledWith('open')
  })

  it('goes to the entry a letter starts, skipping a greyed one, and stays put for a letter no entry starts', () => {
    const onChoose = vi.fn()
    mount(createElement(Menu, { entries, label: 'Tab', onChoose, onClose: vi.fn() }))
    press('m')
    expect(document.activeElement!.textContent).toBe('Move')
    press('o')
    expect(document.activeElement!.textContent).toBe('Open')
    press('x')
    expect(document.activeElement!.textContent).toBe('Open')
    expect(onChoose).not.toHaveBeenCalled()
  })

  it('opens a submenu with the right arrow; the left arrow closes it and not the menu', () => {
    const onClose = vi.fn()
    mount(createElement(Menu, { entries, label: 'Tab', onChoose: vi.fn(), onClose }))
    press('End')
    press('ArrowRight')
    expect(document.activeElement!.textContent).toBe('Work')
    press('ArrowLeft')
    expect(host.querySelectorAll('[role="menu"]')).toHaveLength(1)
    expect(document.activeElement!.textContent).toBe('Move')
    expect(onClose).not.toHaveBeenCalled()
    press('Escape')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('a submenu under the pointer', () => {
  const entries: MenuEntry[] = [
    { id: 'move', label: 'Move', submenu: [{ id: 'work', label: 'Work' }] },
    { id: 'copy', label: 'Copy' }
  ]
  const row = (id: string): HTMLElement => one(`[data-entry="${id}"]`)
  const hoverOpen = (): void => {
    vi.useFakeTimers()
    mount(createElement(Menu, { entries, label: 'Tab', onChoose: vi.fn(), onClose: vi.fn() }))
    move(null, row('move'))
    wait(SUBMENU_DELAY_MS)
    expect(row('work')).not.toBeNull()
  }

  it.each(['ArrowRight', 'Enter'])('gets the focus from %s after the pointer opened it', (key) => {
    hoverOpen()
    expect(document.activeElement).toBe(row('move'))
    press(key)
    expect(document.activeElement).toBe(row('work'))
  })

  it('stays open when the pointer reaches it across another entry', () => {
    hoverOpen()
    move(row('move'), row('copy'))
    wait(50)
    move(row('copy'), row('work'))
    wait(SUBMENU_DELAY_MS * 2)
    expect(host.querySelectorAll('[role="menu"]')).toHaveLength(2)
  })
})

describe('the initial focus of a sheet', () => {
  const sheet = (parts: Partial<SheetProps>): ReactElement =>
    createElement(Sheet, {
      icon: 'history',
      title: 'History',
      onCancel: vi.fn(),
      actions: [createElement(Button, { key: 'cancel', children: 'Cancel' }), createElement(Button, { key: 'save', variant: 'primary', children: 'Save' })],
      ...parts
    })
  const search = createElement(SearchField, { label: 'Search', value: '', onChange: vi.fn() })
  const info = createElement(IconButton, { icon: 'info', label: 'About' })
  const field = createElement(Field, { label: 'Name', value: '', onChange: vi.fn() })
  const focused = (): string => document.activeElement!.getAttribute('aria-label') ?? document.activeElement!.textContent!

  it('is the first field, before the search of the header', () => {
    mount(sheet({ tools: search, children: field }))
    expect(document.activeElement).toBe(one('.lu-field input'))
  })

  it('is the search when the body has no field', () => {
    mount(sheet({ tools: search }))
    expect(focused()).toBe('Search')
  })

  it('is the main button when there is neither, not the info button', () => {
    mount(sheet({ tools: info }))
    expect(focused()).toBe('Save')
  })

  it('is "Close" when it is alone at the foot', () => {
    mount(sheet({ tools: info, footStart: createElement(Button, { variant: 'text', children: 'Export' }), actions: createElement(Button, { children: 'Close' }) }))
    expect(focused()).toBe('Close')
  })
})

describe('the states of the stylesheet', () => {
  it('a disabled icon button keeps its colour under the pointer', () => {
    mount(createElement('div', null, createElement(IconButton, { icon: 'info', label: 'On' }), createElement(IconButton, { icon: 'info', label: 'Off', disabled: true })))
    const on = one('[aria-label="On"]')
    const off = one('[aria-label="Off"]')
    expect(cascaded(on, 'color', ['hover'])).not.toBe(cascaded(on, 'color', []))
    expect(cascaded(off, 'color', ['hover'])).toBe(cascaded(off, 'color', []))
  })

  it('a field in error shows whether it has the keyboard focus, and stays marked as wrong', () => {
    mount(createElement(Field, { label: 'Name', value: '', error: 'Required', onChange: vi.fn() }))
    const input = one('input')
    const focus = ['focus-visible']
    expect(cascaded(input, 'outline', focus)).not.toBe(cascaded(input, 'outline', []))
    expect(cascaded(input, 'border-color', focus)).toBe('var(--danger)')
    expect(cascaded(input, 'outline', [])).toContain('var(--danger)')
  })
})

describe('the dialog', () => {
  const dialog = (gravity: 'danger' | 'info', onCancel = vi.fn()): ReactElement => createElement(Dialog, { gravity, title: 'Delete?', cancelLabel: 'Cancel', confirmLabel: 'Delete', onCancel, onConfirm: vi.fn() })

  it('starts on "Cancel" when it destroys, and Escape cancels', () => {
    const onCancel = vi.fn()
    mount(dialog('danger', onCancel))
    expect(document.activeElement!.textContent).toBe('Cancel')
    press('Escape')
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('starts on the main action otherwise', () => {
    mount(dialog('info'))
    expect(document.activeElement!.textContent).toBe('Delete')
  })

  // § 4.8: the dialog of a web page says who asks above the text the page wrote, which is the title.
  it('puts the line of who asks above the title', () => {
    mount(createElement(Dialog, { gravity: 'info', title: 'Vider le panier ?', from: 'boutique.example demande :', confirmLabel: 'OK', onCancel: vi.fn(), onConfirm: vi.fn() }))
    const from = one('.lu-dialog-from')
    expect(from.textContent).toBe('boutique.example demande :')
    expect(from.compareDocumentPosition(one('.lu-dialog h2')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(host.querySelectorAll('.lu-dialog footer .lu-btn')).toHaveLength(1)
  })
})

describe('the popover of a request', () => {
  const popover = (props: object = {}): ReactElement =>
    createElement(Popover, { anchor: { x: 0, y: -4, width: 392, height: 4 }, wide: true, title: 'exemple.org veut connaître votre position', onClose: vi.fn(), ...props }, createElement('p', null, 'Aide'))

  it('is 340 px wide, shows its icon before the title, and starts on what asks for the focus', () => {
    mount(popover({ icon: 'location', foot: createElement(Button, { autoFocus: true, children: 'Refuser' }) }))
    expect(one('.lu-popover').classList.contains('wide')).toBe(true)
    expect(one('.lu-popover-head').firstElementChild!.classList.contains('lu-icon')).toBe(true)
    expect(document.activeElement!.textContent).toBe('Refuser')
  })

  it('has no icon unless it is given one, and leaves on Escape and on a press outside', () => {
    const onClose = vi.fn()
    mount(popover({ onClose }))
    expect(host.querySelector('.lu-popover-head .lu-icon')).toBeNull()
    act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
    expect(onClose).toHaveBeenCalledTimes(1)
    act(() => one('.lu-popover').focus())
    press('Escape')
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})

describe('a message', () => {
  it('leaves after its time, which waits while the focus is on it', () => {
    vi.useFakeTimers()
    const onClose = vi.fn()
    mount(createElement(Message, { message: { id: 'm', text: 'Up to date' }, closeLabel: 'Close', onClose }))
    act(() => one('button').focus())
    act(() => void vi.advanceTimersByTime(60_000))
    expect(onClose).not.toHaveBeenCalled()
    act(() => one('button').blur())
    act(() => void vi.advanceTimersByTime(5000))
    expect(onClose).toHaveBeenCalledWith('m')
  })
})

describe('the stack of messages', () => {
  it('shows the three newest, whatever it is handed', () => {
    const messages = ['a', 'b', 'c', 'd'].map((id) => ({ id, text: id }))
    mount(createElement(Messages, { messages, closeLabel: 'Close', onClose: vi.fn() }))
    expect([...host.querySelectorAll('.lu-message-text')].map((line) => line.textContent)).toEqual(['b', 'c', 'd'])
  })
})

describe('a list row', () => {
  it('shows its action on the chosen row only', () => {
    const action = createElement('button', { className: 'go' }, 'Open')
    mount(createElement(ListRow, { title: 'A', action, onSelect: vi.fn() }))
    expect(host.querySelector('.go')).toBeNull()
    mount(createElement(ListRow, { title: 'A', action, selected: true, onSelect: vi.fn() }))
    expect(one('.go').textContent).toBe('Open')
  })
})
