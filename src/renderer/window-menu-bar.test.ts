// @vitest-environment happy-dom
// The menu bar drawn in the window (Linux, refonte T16): its titles, what a click asks of main, the arrow keys, the title whose menu is open,
// the button that keeps every menu in reach of the mouse in a narrow window, and the room the page leaves to the row.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { MENU_BAR_HEIGHT, TOOLBAR_BAR_HEIGHT } from '@shared/ipc'
import { mount, type Mounted } from './dom.test-support'

// The menu stays open until the test says it closed (`holder.close`), as main answers only then.
const holder = vi.hoisted(() => ({ asked: [] as unknown[], close: (): void => {}, resized: (): void => {} }))
vi.mock('./api', () => ({ api: () => ({ showAppMenu: (request: unknown) => (holder.asked.push(request), new Promise<void>((closed) => (holder.close = closed))) }) }))

import { menuBarMove, takesText, WindowMenuBar } from './WindowMenuBar'

let mounted: Mounted | null = null
const titles = (): HTMLButtonElement[] => Array.from(mounted!.container.querySelectorAll<HTMLButtonElement>('[role="menubar"] [role="menuitem"]'))

beforeEach(() => {
  setLanguage('fr')
  holder.asked = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly measure: () => void) {}
      // As the browser: a size is told only of what is observed.
      observe(): void {
        holder.resized = this.measure
      }
      disconnect(): void {}
    }
  )
  mounted = mount(createElement(WindowMenuBar))
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.unstubAllGlobals()
})

const click = (element: Element): void => act(() => void element.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const expanded = (): string[] => Array.from(mounted!.container.querySelectorAll('[aria-expanded="true"]'), (button) => button.textContent!)
const more = (): HTMLButtonElement | null => mounted!.container.querySelector<HTMLButtonElement>('[aria-label="Tous les menus"]')
/** The row of the titles is given `room` px for `titles` px of them, and says it changed size. */
function resize(titles: number, room: number): void {
  const row = mounted!.container.querySelector('.window-menu-titles')!
  Object.defineProperty(row, 'scrollWidth', { configurable: true, value: titles })
  Object.defineProperty(row, 'clientWidth', { configurable: true, value: room })
  act(() => holder.resized())
}

describe('the menu bar of the window', () => {
  it('has the twelve titles, one of them reachable by Tab', () => {
    expect(titles().map((button) => button.textContent)).toEqual(['Lucium', 'Fichier', 'Édition', 'Affichage', 'Espaces', 'Onglets', 'Page', 'Historique', 'Outils', 'Extensions', 'Fenêtre', 'Aide'])
    expect(titles().filter((button) => button.tabIndex === 0)).toHaveLength(1)
  })

  it('asks for the menu of the title clicked, under it', () => {
    const view = titles()[3]!
    view.getBoundingClientRect = () => ({ left: 120, bottom: 34 }) as DOMRect
    act(() => void view.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(holder.asked).toEqual([{ x: 120, y: 34, menu: 3, field: false }])
  })

  // Guard: the press would take the keyboard from the address field, and « Coller » would no longer know where to paste.
  it('does not let the press take the keyboard', () => {
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    act(() => void titles()[1]!.dispatchEvent(press))
    expect(press.defaultPrevented).toBe(true)
  })

  it('goes round with the arrows', () => {
    act(() => void titles()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })))
    expect(document.activeElement).toBe(titles()[11])
    expect(menuBarMove('ArrowRight', 11, 12)).toBe(0)
    expect(menuBarMove('a', 3, 12)).toBeNull()
  })

  it('marks the title whose menu is open, until the menu closes', async () => {
    expect(expanded()).toEqual([])
    click(titles()[3]!)
    expect(expanded()).toEqual(['Affichage'])
    await act(async () => holder.close())
    expect(expanded()).toEqual([])
  })

  // Twelve titles do not fit in a narrow window, and a mouse wheel does not scroll them sideways: every menu stays one click away.
  it('has a button for all the menus only when a title is out of sight', async () => {
    expect(more()).toBeNull()
    resize(800, 600)
    const button = more()!
    button.getBoundingClientRect = () => ({ left: 560, bottom: 34 }) as DOMRect
    click(button)
    // No menu named: main opens the whole bar, its twelve menus as submenus.
    expect(holder.asked).toEqual([{ x: 560, y: 34, field: false }])
    expect(expanded()).toEqual(['»'])
    await act(async () => holder.close())
    expect(expanded()).toEqual([])
    resize(600, 600)
    expect(more()).toBeNull()
  })

  // The page starts one row lower (shared/frame-layout.ts `stageTop`): the card of the interface leaves the same room, or the bar lies under it.
  it('leaves the row the height main leaves it', () => {
    const css = readFileSync(join(__dirname, 'window-menu-bar.css'), 'utf8')
    const rule = (selector: string): string => new RegExp(`(?:^|\\n)${selector.replaceAll('.', '\\.')} \\{([^}]*)\\}`).exec(css)?.[1]?.trim() ?? ''
    const margin = (height: number): string => `margin-top: calc(var(--window-border, 10px) + ${height}px);`
    expect(rule('.stage.has-menu-bar')).toBe(margin(MENU_BAR_HEIGHT))
    expect(rule('.shell .stage.with-toolbar.has-menu-bar')).toBe(margin(TOOLBAR_BAR_HEIGHT + MENU_BAR_HEIGHT))
  })

  // The bar and the toolbar are redrawn by their key on a change of language. They are siblings: with one key for both, React left the bar of the former
  // language under the new one (two menu bars on screen, one in English, one in French).
  it('has a key of its own, apart from the toolbar beside it', () => {
    const app = readFileSync(join(__dirname, 'App.tsx'), 'utf8')
    expect(app).toContain('<WindowMenuBar key={`menu-bar:${getLanguage()}`} />')
    expect(app).toContain('<Toolbar key={`toolbar:${getLanguage()}`}')
  })

  it('draws the marked title as the one under the pointer', () => {
    const css = readFileSync(join(__dirname, 'window-menu-bar.css'), 'utf8')
    expect(css).toMatch(/button\[aria-expanded='true'\] \{[^}]*\bbackground:/)
    // T16: the title of the open menu is also written heavier.
    expect(css).toMatch(/\n\.window-menu-bar button\[aria-expanded='true'\] \{\s*font-weight: 600;/)
  })

  // So that main gives the keyboard back to the title when the menu is left without a choice.
  it('says it had the keyboard when pressed from the keyboard, and not after a press with the pointer elsewhere', async () => {
    titles()[0]!.focus()
    click(titles()[0]!)
    await act(async () => holder.close())
    titles()[0]!.blur()
    click(titles()[1]!)
    expect((holder.asked as Array<{ title?: boolean }>).map((request) => request.title)).toEqual([true, undefined])
  })

  it('knows a text field from the rest', () => {
    expect(takesText({ tagName: 'INPUT' })).toBe(true)
    expect(takesText({ tagName: 'TEXTAREA' })).toBe(true)
    expect(takesText({ tagName: 'DIV', isContentEditable: true })).toBe(true)
    expect(takesText({ tagName: 'BUTTON' })).toBe(false)
    expect(takesText(null)).toBe(false)
  })
})
