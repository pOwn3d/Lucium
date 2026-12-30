// @vitest-environment happy-dom
// A menu of a button of the foot of the sidebar stands above that button: the right click, and the menu key, say where the button is.

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'

const showMenu = vi.fn()
vi.mock('./api', () => ({
  api: () => ({ showMenu, spaceBackgroundMedia: async () => ({ ok: false }), tooltip: () => undefined }),
  useSnapshot: () => null
}))

const { Sidebar } = await import('./Sidebar')

let host: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setLanguage('fr')
  showMenu.mockClear()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  let n = 0
  const state = createInitialState({ now: 1, newId: () => `id${++n}` })
  const snapshot = { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin' } as unknown as UiSnapshot
  act(() => root.render(createElement(Sidebar, { snapshot, space: state.spaces[0]! })))
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const rightClick = (selector: string): void => {
  const button = host.querySelector<HTMLElement>(selector)!
  button.getBoundingClientRect = () => ({ x: 12, y: 700, width: 26, height: 26 }) as DOMRect
  act(() => void button.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
}

describe('the menus of the foot of the sidebar', () => {
  it('say where their button is', () => {
    for (const [selector, id] of [['.footer-library', 'library'], ['.footer-downloads', 'downloads'], ['.footer-new-space', 'newspace']] as const) {
      showMenu.mockClear()
      rightClick(selector)
      expect(showMenu).toHaveBeenCalledExactlyOnceWith({ kind: 'part', id, anchor: { x: 12, y: 700, width: 26, height: 26 } })
    }
  })

  it('say it from the menu key too, which names no pointer', () => {
    const button = host.querySelector<HTMLElement>('.footer-library')!
    button.getBoundingClientRect = () => ({ x: 12, y: 700, width: 26, height: 26 }) as DOMRect
    act(() => void button.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true })))
    expect(showMenu).toHaveBeenCalledExactlyOnceWith({ kind: 'part', id: 'library', anchor: { x: 12, y: 700, width: 26, height: 26 } })
  })

  it('open the places of « Bibliothèque » from a press, over its button', () => {
    const button = host.querySelector<HTMLElement>('.footer-library')!
    button.getBoundingClientRect = () => ({ x: 12, y: 700, width: 26, height: 26 }) as DOMRect
    showMenu.mockClear()
    act(() => button.click())
    expect(showMenu).toHaveBeenCalledExactlyOnceWith({ kind: 'part', id: 'places', anchor: { x: 12, y: 700, width: 26, height: 26 } })
  })
})
