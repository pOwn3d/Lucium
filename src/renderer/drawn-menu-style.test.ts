// @vitest-environment happy-dom
// The look of the menus Lucium draws (drawn-menu.css over ui/ui.css), measured on the styles the cascade applies to a real menu in the DOM: nothing opens a
// window (AGENTS.md § 1). The tokens are given distinct plain values here, so that the colour an entry wears says which token it took.

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ui from './ui/ui.css?raw'
import drawn from './drawn-menu.css?raw'
import { DrawnMenuSurface } from './DrawnMenuSurface'
import type { DrawnEntry, DrawnMenuMessage } from '@shared/page-menu'

vi.mock('./api', () => ({ api: () => ({ tooltip: () => undefined }) }))

const TOKENS = ':root { --accent: rgb(10, 20, 200); --sur-accent: rgb(255, 255, 255); --survol: rgb(1, 1, 1); --accent-doux: rgb(9, 9, 9); --presse: rgb(2, 2, 2); --texte: rgb(3, 3, 3); --texte-2: rgb(4, 4, 4); --texte-3: rgb(5, 5, 5); --danger: rgb(6, 6, 6); --sur-danger: rgb(7, 7, 7); --surface: rgb(8, 8, 8); --ligne-menu: 26px; --icone: 16px; --r-petit: 6px; }'
const PNG = 'data:image/png;base64,iVBORw0KGgo='

let host: HTMLElement
let root: Root
let style: HTMLStyleElement

beforeEach(() => {
  vi.useFakeTimers()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  style = document.head.appendChild(document.createElement('style'))
  style.textContent = `${TOKENS}\n${ui}\n${drawn}`
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => {
  vi.useRealTimers()
  act(() => root.unmount())
  host.remove()
  style.remove()
})

function show(entries: DrawnEntry[]): void {
  const menu: DrawnMenuMessage = { token: 1, x: 10, y: 10, label: 'Menu', entries }
  act(() => root.render(createElement(DrawnMenuSurface, { menu, choose: vi.fn(), close: vi.fn() })))
}
const row = (id: string): HTMLElement => host.querySelector<HTMLElement>(`[data-entry="${id}"]`)!
const fill = (element: HTMLElement): string => getComputedStyle(element).backgroundColor

const ACCENT = 'rgb(10, 20, 200)'
const SOFT = 'rgb(9, 9, 9)'
const TEXT = 'rgb(3, 3, 3)'
const key = (name: string): void => act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })))
const hover = (id: string): void => act(() => void row(id).dispatchEvent(new PointerEvent('pointerover', { bubbles: true })))
const colour = (element: Element): string => getComputedStyle(element).color

describe('the entry chosen in a menu Lucium draws', () => {
  it('shows no entry chosen when the menu opens under the pointer, though the first one has the focus', () => {
    show([{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }])
    expect(document.activeElement).toBe(row('a'))
    expect(fill(row('a'))).toBe('transparent')
    expect(colour(row('a'))).toBe(TEXT)
  })

  it('takes the soft accent of the command bar, and not the filled accent, once the pointer is on it', () => {
    show([{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }])
    hover('b')
    expect(document.activeElement).toBe(row('b'))
    expect([fill(row('b')), colour(row('b'))]).toEqual([SOFT, TEXT])
    expect(fill(row('b'))).not.toBe(ACCENT)
  })

  it('takes the same ground when a key moves to it, the first entry included', () => {
    show([{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }])
    key('ArrowDown')
    expect([document.activeElement, fill(row('b'))]).toEqual([row('b'), SOFT])
    key('ArrowUp')
    expect([document.activeElement, fill(row('a'))]).toEqual([row('a'), SOFT])
  })

  it('leaves the entry that opened a submenu chosen while the keys are in the submenu', () => {
    show([{ id: 'a', label: 'Alpha' }, { id: 'p', label: 'Épingler', submenu: [{ id: 's', label: 'Sous' }] }])
    hover('p')
    act(() => void vi.advanceTimersByTime(0))
    key('ArrowRight')
    expect(row('p').getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).not.toBe(row('p'))
    expect(fill(row('p'))).toBe(SOFT)
  })
})

describe('the shape of a menu Lucium draws (refonte, T12 and T15)', () => {
  it('has a corner of 10 px and filets set in from the sides', () => {
    show([{ id: 'a', label: 'Alpha' }, { id: 'x', type: 'separator' }, { id: 'b', label: 'Beta' }])
    expect(getComputedStyle(host.querySelector('.lu-menu')!).borderRadius).toBe('10px')
    expect(getComputedStyle(host.querySelector('.lu-menu-sep')!).margin).toBe('5px 10px')
  })

  // Card 1826: at the 320 px of ui.css, French and Spanish lost words (« Déplacer l’onglet vers le … »). The longest of them needs about 400 px.
  it('is wide enough for the longest names, and never wider than the window', () => {
    show([{ id: 'a', label: 'Restablecer todas las pestañas fijadas de este espacio' }])
    expect(getComputedStyle(host.querySelector('.lu-menu')!).maxWidth).toBe(`min(480px, calc(${window.innerWidth}px - 8px))`)
  })

  it('writes an entry that cannot be chosen in the quiet ink, without fading it', () => {
    show([{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Coller', disabled: true }])
    const style = getComputedStyle(row('b'))
    expect([style.color, style.opacity]).toEqual(['rgb(5, 5, 5)', '1'])
  })
})

describe('the menu of the extensions', () => {
  const ENTRIES: DrawnEntry[] = [
    { id: 't', type: 'title', label: 'Extensions' },
    { id: 'a', label: 'Alpha', iconUrl: PNG },
    { id: 'b', type: 'checkbox', checked: false, label: 'Beta', iconUrl: PNG },
    { id: 'c', type: 'checkbox', checked: true, label: 'Gamma', iconUrl: PNG },
    { id: 'x', type: 'separator' },
    { id: 'g', label: 'Gérer les extensions…', icon: 'settings' }
  ]

  it('names its block with a quiet line that takes no focus and that the keys pass over', () => {
    show(ENTRIES)
    const title = host.querySelector<HTMLElement>('.lu-menu-title')!
    expect([title.textContent, colour(title), title.hasAttribute('tabindex'), title.hasAttribute('data-entry')]).toEqual(['Extensions', 'rgb(5, 5, 5)', false, false])
    expect(host.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"]')).toHaveLength(4)
    key('ArrowUp')
    expect(document.activeElement).toBe(row('g'))
  })

  it('draws its pictures larger than the icons, in one column with the marks, on a taller line', () => {
    show(ENTRIES)
    const size = (selector: string): string => getComputedStyle(host.querySelector(selector)!).width
    expect(host.querySelector('.lu-menu')!.classList.contains('pictures')).toBe(true)
    expect([size('.lu-menu-img'), size('.lu-menu-mark')]).toEqual(['calc(16px + 4px)', 'calc(16px + 4px)'])
    expect(getComputedStyle(row('a')).height).toBe('calc(26px + 6px)')
  })

  it('keeps a quiet check at the right, and a quieter name for an extension that is off', () => {
    show(ENTRIES)
    expect(colour(row('c').querySelector('.lu-menu-tick')!)).toBe('rgb(4, 4, 4)')
    expect([colour(row('b').querySelector('.lu-menu-label')!), colour(row('c').querySelector('.lu-menu-label')!)]).toEqual(['rgb(4, 4, 4)', TEXT])
  })

  it('cuts a long name with an ellipsis instead of pushing the check out of the menu', () => {
    show([{ id: 'a', type: 'checkbox', checked: true, label: 'A very long name of an extension that does not fit in the menu', iconUrl: PNG }])
    const label = getComputedStyle(row('a').querySelector('.lu-menu-label')!)
    expect([label.overflow, label.textOverflow, label.minWidth]).toEqual(['hidden', 'ellipsis', '0'])
  })

  it('leaves the menus without pictures at the height they had', () => {
    show([{ id: 'a', label: 'Alpha' }])
    expect(host.querySelector('.lu-menu')!.classList.contains('pictures')).toBe(false)
    expect(getComputedStyle(row('a')).height).toBe('26px')
  })
})

describe('the sheet of the drawn menu', () => {
  const code = drawn.replace(/\/\*[\s\S]*?\*\//g, '')

  it('fades the menu in without a slide, and writes no colour of its own', () => {
    expect(code).toMatch(/animation:\s*drawn-menu-in /)
    expect(code).toMatch(/@keyframes drawn-menu-in\s*\{\s*from\s*\{\s*opacity:\s*0;\s*\}\s*\}/)
    expect(code).not.toMatch(/translate|scale|#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })

  it('keeps the red of a dangerous entry as its text on the chosen ground, with a weight above the rule of ui.css that fills it', () => {
    // happy-dom does not weigh these two rules as a browser does, so their weights are counted here: classes, attributes and pseudo-classes of the selector.
    const weight = (selector: string): number => (selector.match(/[.:[](?!not\b)/g) ?? []).length
    const own = '.drawn-menu-box .lu-menu .lu-menu-row.danger:focus'
    const filled = '.lu .lu-menu-row.danger:focus'
    expect(code).toContain(`${own} {\n    color: var(--danger);`)
    expect(ui).toContain(`${filled} {`)
    expect(weight(own)).toBeGreaterThan(weight(filled))
  })

  it('leaves forced colours to the rules of forced-colors.css: the chosen ground is not drawn there', () => {
    expect(code).toMatch(/@media not \(forced-colors: active\)\s*\{[^@]*--accent-doux/)
  })
})
