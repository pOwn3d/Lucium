// @vitest-environment happy-dom
// Alt+F or F10 (Windows, Linux): the main process asks, the interface presses the ☰ it draws, so the menu opens under it.

import { act, createElement } from 'react'
import { expect, it, vi } from 'vitest'
import * as dom from './dom.test-support'
import { AppMenuButton, useAppMenuKey } from './AppMenuButton'

function Window() {
  useAppMenuKey()
  return createElement(AppMenuButton, { className: 'tb-button' })
}

it('opens the menu under the button ☰, short as a click opens it, and stops listening with the window', () => {
  let asked: (() => void) | null = null
  const showAppMenu = vi.fn(async () => {})
  dom.installBridge({ showAppMenu, onOpenAppMenu: (listener: () => void) => ((asked = listener), () => (asked = null)) })
  const mounted = dom.mount(createElement(Window))
  act(() => asked!())
  expect(showAppMenu).toHaveBeenCalledWith(expect.objectContaining({ short: true }))
  mounted.unmount()
  expect(asked).toBeNull()
})

function Bare() {
  useAppMenuKey()
  return createElement('div', { className: 'window-menu-titles' }, createElement('button', { onClick: firstTitle }, 'Lucium'))
}
const firstTitle = vi.fn()

it('presses the first title of the menu bar drawn in the window when there is no ☰, and opens the menu itself when there is neither', () => {
  let asked: (() => void) | null = null
  const showAppMenu = vi.fn(async () => {})
  dom.installBridge({ showAppMenu, onOpenAppMenu: (listener: () => void) => ((asked = listener), () => (asked = null)) })
  const bar = dom.mount(createElement(Bare))
  act(() => asked!())
  expect(firstTitle).toHaveBeenCalledTimes(1)
  expect(showAppMenu).not.toHaveBeenCalled()
  bar.unmount()
  const none = dom.mount(createElement(function Nothing() {
    useAppMenuKey()
    return null
  }))
  act(() => asked!())
  expect(showAppMenu).toHaveBeenCalledWith({ x: 8, y: 8, short: true })
  none.unmount()
})
