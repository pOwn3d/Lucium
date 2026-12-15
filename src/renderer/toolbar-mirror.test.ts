// @vitest-environment happy-dom
// The bar of a window whose sidebar is at the right: the button that brings the sidebar back stands on that side, at the very end of the bar.

import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultTheme } from '@shared/theme'
import { Toolbar } from './Toolbar'
import { installBridge, mount, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

function buttonsOfTheEnd(sidebarRight: boolean): Element[] {
  installBridge({ tooltip: vi.fn() })
  const space = { id: 's', name: 'Travail', emoji: '💼', theme: defaultTheme(), profileId: 'default' } as never
  mounted = mount(createElement(Toolbar, { space, current: undefined, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, sidebarVisible: false, sidebarRight, fullUrl: false, draggable: false }))
  return [...mounted.container.querySelectorAll('.tb-right button')]
}

describe('the button of a hidden sidebar in the bar above the page', () => {
  it('ends the bar when the sidebar is at the right', () => {
    const buttons = buttonsOfTheEnd(true)
    expect(buttons.length).toBeGreaterThan(1)
    expect(buttons.at(-1)!.classList.contains('show-sidebar')).toBe(true)
  })

  it('is not at the end of the bar when the sidebar is at the left', () => {
    expect(buttonsOfTheEnd(false).some((b) => b.classList.contains('show-sidebar'))).toBe(false)
  })
})
