// @vitest-environment happy-dom
// The floating copy of the sidebar is a view of its own: a place measured in it is not a place of the window, so its foot menus name none.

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

// Read once, as the module loads.
location.hash = '#float'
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
  it('open at the pointer in the floating copy', () => {
    for (const [selector, id] of [['.footer-archive', 'archive'], ['.footer-history', 'history'], ['.footer-library', 'library'], ['.footer-downloads', 'downloads'], ['.footer-new-space', 'newspace']] as const) {
      showMenu.mockClear()
      rightClick(selector)
      expect(showMenu).toHaveBeenCalledExactlyOnceWith({ kind: 'part', id })
    }
  })
})
