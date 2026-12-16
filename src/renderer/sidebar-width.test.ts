// @vitest-environment happy-dom
// The width the interface draws the sidebar at follows the window: the same rule as the shell's (shared/frame-layout.ts `drawnSidebarWidth`).

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { FLOATING_INSET, PAGE_MARGIN } from '@shared/ipc'
import { FLOAT_SHADOW } from '@shared/frame-layout'
import { useSidebarWidth } from './window-width'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const resize = (width: number): void => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  window.dispatchEvent(new Event('resize'))
}

function drawn(floating: boolean, margin = PAGE_MARGIN): { read: () => number; done: () => void } {
  let seen = 0
  const Probe = (): null => {
    seen = useSidebarWidth(420, floating, margin)
    return null
  }
  const root = createRoot(document.createElement('div'))
  act(() => root.render(createElement(Probe)))
  return { read: () => seen, done: () => act(() => root.unmount()) }
}

describe('the width of the sidebar in the interface', () => {
  it('follows the window as it narrows and widens again', () => {
    resize(1440)
    const probe = drawn(false)
    expect(probe.read()).toBe(420)
    act(() => resize(600))
    expect(probe.read()).toBe(300)
    act(() => resize(1024))
    expect(probe.read()).toBe(420)
    probe.done()
  })

  it('leaves the window border that is set on both sides of a docked panel', () => {
    resize(600)
    const probe = drawn(false, 20)
    expect(probe.read()).toBe(280)
    probe.done()
  })

  it('is read from the view of the floating copy, which is not the window', () => {
    resize(300 + FLOATING_INSET + FLOAT_SHADOW)
    const probe = drawn(true)
    expect(probe.read()).toBe(300)
    probe.done()
  })
})
