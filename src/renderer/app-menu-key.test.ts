// @vitest-environment happy-dom
// Alt on Windows: the main process asks, the interface presses the ☰ it draws, so the menu opens under it.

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
