// @vitest-environment happy-dom
// The menu bar drawn in the window (Linux, refonte T16): its titles, what a click asks of main, the arrow keys.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ asked: [] as unknown[] }))
vi.mock('./api', () => ({ api: () => ({ showAppMenu: (request: unknown) => void holder.asked.push(request) }) }))

import { menuBarMove, takesText, WindowMenuBar } from './WindowMenuBar'

let mounted: Mounted | null = null
const titles = (): HTMLButtonElement[] => Array.from(mounted!.container.querySelectorAll<HTMLButtonElement>('[role="menubar"] [role="menuitem"]'))

beforeEach(() => {
  setLanguage('fr')
  holder.asked = []
  mounted = mount(createElement(WindowMenuBar))
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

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

  it('knows a text field from the rest', () => {
    expect(takesText({ tagName: 'INPUT' })).toBe(true)
    expect(takesText({ tagName: 'TEXTAREA' })).toBe(true)
    expect(takesText({ tagName: 'DIV', isContentEditable: true })).toBe(true)
    expect(takesText({ tagName: 'BUTTON' })).toBe(false)
    expect(takesText(null)).toBe(false)
  })
})
