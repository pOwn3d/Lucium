// @vitest-environment happy-dom
// The menu of a page drawn by Lucium, in its view (DrawnMenuSurface.tsx): the interface's menu at the pointer, an entry chosen answers its id, and a click
// beside the menu, a right click beside it or Escape closes it. What the main process does with the answer: shell/drawn-menu.test.ts.

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DrawnMenuSurface } from './DrawnMenuSurface'
import { MENU_GLYPHS, type DrawnMenuMessage } from '@shared/page-menu'
import { iconShapes } from './ui/Icon'

vi.mock('./api', () => ({ api: () => ({ tooltip: () => undefined }) }))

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

const MENU: DrawnMenuMessage = { token: 3, x: 40, y: 60, label: 'Menu de la page', entries: [{ id: 'e0', label: 'Copier' }, { id: 'e1', type: 'separator' }, { id: 'e2', label: 'Inspecter l’élément' }] }

function mount() {
  const choose = vi.fn()
  const close = vi.fn()
  act(() => root.render(createElement(DrawnMenuSurface, { menu: MENU, choose, close })))
  return { choose, close, cover: host.querySelector<HTMLElement>('.drawn-menu-cover')!, menu: host.querySelector<HTMLElement>('[role="menu"]')! }
}

describe('the drawn menu in its view', () => {
  it('is the interface’s menu, named for screen readers, at the pointer, with the keyboard on its first entry', () => {
    const { menu } = mount()
    expect(menu.getAttribute('aria-label')).toBe('Menu de la page')
    expect([...menu.querySelectorAll('[role="menuitem"]')].map((row) => row.textContent)).toEqual(['Copier', 'Inspecter l’élément'])
    expect((document.activeElement as HTMLElement | null)?.dataset.entry).toBe('e0')
    const box = host.querySelector<HTMLElement>('.drawn-menu-box')!
    expect([box.style.left, box.style.top]).toEqual(['40px', '60px'])
  })

  it('passes on that the menu goes above its button (the foot of the sidebar)', () => {
    // happy-dom measures 0: the box is given a size, as a real one has.
    const measured = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 200, height: 100 } as DOMRect)
    act(() => root.render(createElement(DrawnMenuSurface, { menu: { ...MENU, y: 300, above: true }, choose: vi.fn(), close: vi.fn() })))
    measured.mockRestore()
    expect(host.querySelector<HTMLElement>('.drawn-menu-box')!.style.top).toBe('200px')
  })

  it('draws the picture of an entry with its check at the right, and dims the picture while the entry is off (extensions pinned to the bar)', () => {
    const icon = 'data:image/png;base64,iVBORw0KGgo='
    const entries = [{ id: 'p0', type: 'checkbox' as const, checked: true, label: 'Alpha', iconUrl: icon }, { id: 'p1', type: 'checkbox' as const, checked: false, label: 'Beta', iconUrl: icon }, { id: 'p2', type: 'checkbox' as const, checked: true, label: 'Gamma' }]
    act(() => root.render(createElement(DrawnMenuSurface, { menu: { ...MENU, entries }, choose: vi.fn(), close: vi.fn() })))
    const row = (id: string) => host.querySelector<HTMLElement>(`[data-entry="${id}"]`)!
    expect([row('p0'), row('p1')].map((one) => [one.getAttribute('aria-checked'), one.querySelector('.lu-menu-img') !== null, one.querySelector('.lu-menu-tick svg') !== null, one.classList.contains('off')])).toEqual([['true', true, true, false], ['false', true, false, true]])
    // An entry with no picture keeps its check in the first column.
    expect([row('p2').querySelector('.lu-menu-mark svg') !== null, row('p2').querySelector('.lu-menu-tick')]).toEqual([true, null])
  })

  it('draws an action with its icon, its help line and each key apart, and the foot as text that takes no focus (the capture menu, K01)', () => {
    const entries = [
      { id: 'a0', label: 'Capturer une zone', help: 'Choisissez un rectangle à la souris.', icon: 'capture-area', shortcut: '⇧⌘2' },
      { id: 'a1', label: 'Capturer la page entière', help: 'Indisponible sur cette page (PDF).', icon: 'capture-page', shortcut: '⌥⇧⌘S', disabled: true },
      { id: 'a2', type: 'separator' as const },
      { id: 'a3', label: 'Ouvrir le dossier des captures', icon: 'folder' },
      { id: 'a4', type: 'foot' as const, label: 'Ensuite : copier, annoter ou enregistrer.' }
    ]
    act(() => root.render(createElement(DrawnMenuSurface, { menu: { ...MENU, entries }, choose: vi.fn(), close: vi.fn() })))
    const menu = host.querySelector<HTMLElement>('[role="menu"]')!
    expect(menu.classList.contains('actions')).toBe(true)
    const zone = host.querySelector<HTMLElement>('[data-entry="a0"]')!
    expect([zone.querySelector('.lu-menu-label')!.textContent, zone.querySelector('.lu-menu-help')!.textContent]).toEqual(['Capturer une zone', 'Choisissez un rectangle à la souris.'])
    expect([...zone.querySelectorAll('.lu-menu-key')].map((key) => key.textContent)).toEqual(['⇧', '⌘', '2'])
    expect(zone.querySelector('.lu-menu-keys')!.getAttribute('aria-label')).toBe('⇧⌘2')
    expect(zone.querySelector('.lu-menu-badge svg')).not.toBeNull()
    // The help line describes the action for screen readers.
    expect(document.getElementById(zone.getAttribute('aria-describedby')!)!.textContent).toBe('Choisissez un rectangle à la souris.')
    // The greyed-out action keeps its reason on screen and takes no focus; the foot is text.
    const pdf = host.querySelector<HTMLElement>('[data-entry="a1"]')!
    expect([pdf.getAttribute('aria-disabled'), pdf.querySelector('.lu-menu-help')!.textContent]).toEqual(['true', 'Indisponible sur cette page (PDF).'])
    expect(menu.querySelector('.lu-menu-foot')!.textContent).toBe('Ensuite : copier, annoter ou enregistrer.')
    expect(menu.querySelector('.lu-menu-foot')!.hasAttribute('data-entry')).toBe(false)
    // The keys go from the first action to the folder, over the greyed-out one and the foot.
    const key = (name: string) => act(() => void (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true })))
    key('ArrowDown')
    expect((document.activeElement as HTMLElement).dataset.entry).toBe('a3')
    key('ArrowDown')
    expect((document.activeElement as HTMLElement).dataset.entry).toBe('a0')
  })

  it('answers the id of the entry chosen', () => {
    const { choose, close } = mount()
    act(() => host.querySelector<HTMLElement>('[data-entry="e2"]')!.click())
    expect(choose).toHaveBeenCalledWith('e2')
    expect(close).not.toHaveBeenCalled()
  })

  it('closes on a click or a right click beside the menu, and on Escape, but not on a click in it', () => {
    const { close, cover } = mount()
    act(() => void host.querySelector<HTMLElement>('[data-entry="e0"]')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))
    expect(close).not.toHaveBeenCalled()
    act(() => void cover.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))
    expect(close).toHaveBeenCalledTimes(1)
    const right = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    act(() => void cover.dispatchEvent(right))
    expect(close).toHaveBeenCalledTimes(2)
    expect(right.defaultPrevented).toBe(true)
    act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(close).toHaveBeenCalledTimes(3)
  })
})

describe('the entry of an extension', () => {
  it('wears the icon of the extension at 16 px, in the column of the marks, hidden from screen readers', () => {
    const PNG = 'data:image/png;base64,iVBORw0KGgo='
    act(() => root.render(createElement(DrawnMenuSurface, { menu: { ...MENU, entries: [{ id: 'e0', label: 'Traduire la page', iconUrl: PNG }, { id: 'e1', label: 'Copier' }] }, choose: vi.fn(), close: vi.fn() })))
    const images = [...host.querySelectorAll<HTMLImageElement>('img.lu-menu-img')]
    expect(images.map((image) => [image.getAttribute('src'), image.getAttribute('width'), image.getAttribute('height'), image.getAttribute('alt')])).toEqual([[PNG, '16', '16', '']])
    expect(images[0]!.closest('.lu-menu-mark')).not.toBeNull()
  })
})

describe('the icons an entry may ask for', () => {
  it('all exist in the family, so that the view never throws on a name the main process sent', () => {
    for (const name of MENU_GLYPHS) expect(iconShapes(name).length, name).toBeGreaterThan(0)
  })

  it('draws the icon of an entry in the column of the marks, and a title as a line that is no entry', () => {
    const entries = [{ id: 't', type: 'title' as const, label: 'Extensions' }, { id: 'p', label: 'Épingler', icon: 'pin' }, { id: 'g', label: 'Gérer', icon: 'settings' }]
    act(() => root.render(createElement(DrawnMenuSurface, { menu: { ...MENU, entries }, choose: vi.fn(), close: vi.fn() })))
    expect([...host.querySelectorAll('.lu-menu-mark svg')]).toHaveLength(2)
    const title = host.querySelector<HTMLElement>('.lu-menu-title')!
    expect([title.textContent, title.getAttribute('role'), host.querySelectorAll('[role="menuitem"]').length]).toEqual(['Extensions', 'presentation', 2])
  })
})

describe('a menu taller than the window', () => {
  /** The heights the layout would give the menu: happy-dom lays nothing out. */
  function tall(menu: HTMLElement, scrollHeight: number, clientHeight: number): void {
    Object.defineProperty(menu, 'scrollHeight', { configurable: true, get: () => scrollHeight })
    Object.defineProperty(menu, 'clientHeight', { configurable: true, get: () => clientHeight })
  }
  const arrows = (): string[] => [...host.querySelectorAll('.drawn-menu-arrow')].map((arrow) => (arrow.classList.contains('up') ? 'up' : 'down'))

  it('shows an arrow at the bottom while more is below, one at the top once it has scrolled, and hides both from screen readers', () => {
    const { menu } = mount()
    expect(arrows()).toEqual([])
    tall(menu, 900, 600)
    act(() => void menu.dispatchEvent(new Event('scroll')))
    expect(arrows()).toEqual(['down'])
    Object.defineProperty(menu, 'scrollTop', { configurable: true, get: () => 300 })
    act(() => void menu.dispatchEvent(new Event('scroll')))
    expect(arrows()).toEqual(['up'])
    for (const arrow of host.querySelectorAll('.drawn-menu-arrow')) expect(arrow.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('a submenu', () => {
  const WITH_SUBMENU: DrawnMenuMessage = {
    ...MENU,
    entries: [{ id: 'e0', label: 'Copier' }, { id: 'e1', label: 'Vue scindée avec…', submenu: [{ id: 's0', label: 'Perso' }, { id: 's1', label: 'ACSEO' }] }]
  }

  afterEach(() => void vi.useRealTimers())

  function open(): { parent: HTMLElement; sub: HTMLElement } {
    vi.useFakeTimers()
    act(() => root.render(createElement(DrawnMenuSurface, { menu: WITH_SUBMENU, choose: vi.fn(), close: vi.fn() })))
    act(() => void host.querySelector<HTMLElement>('[data-entry="e1"]')!.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })))
    act(() => void vi.advanceTimersByTime(150))
    return { parent: host.querySelector<HTMLElement>('.lu-menu:not(.nested)')!, sub: host.querySelector<HTMLElement>('.lu-menu.nested')! }
  }

  it('opens after 150 ms beside its menu, not inside it: a menu that scrolls would cut it, and in its flow it falls under the last entry', () => {
    const { parent, sub } = open()
    expect([...sub.querySelectorAll('[role="menuitem"]')].map((row) => row.textContent)).toEqual(['Perso', 'ACSEO'])
    expect(parent.contains(sub)).toBe(false)
    expect(sub.parentElement).toBe(parent.parentElement)
    expect(sub.dataset.submenuOf).toBe('e1')
  })

  it('is placed by the measure of the window before it shows: never left to the flow, never hidden', () => {
    const { sub } = open()
    expect(sub.style.visibility).not.toBe('hidden')
    expect(sub.style.left).toMatch(/px$/)
    expect(sub.style.top).toMatch(/px$/)
    expect(sub.style.maxHeight).toMatch(/px$/)
  })

  it('takes the keyboard on the right arrow, and gives it back on the left arrow', () => {
    const { parent } = open()
    act(() => void host.querySelector<HTMLElement>('[data-entry="e1"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })))
    expect((document.activeElement as HTMLElement).dataset.entry).toBe('s0')
    act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })))
    expect(host.querySelector('.lu-menu.nested')).toBeNull()
    expect(parent.isConnected).toBe(true)
  })
})
