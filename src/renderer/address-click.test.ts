// @vitest-environment happy-dom
// The whole field of the address opens the entry, not the host text alone: in the bar of the window and in the bar of a pane. The buttons of the field
// keep their own action, and the field is no window drag region (a drag region swallows the click before the page sees it).

import { readFileSync } from 'node:fs'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Space, TabItem } from '@shared/model'
import { setLanguage } from '@shared/i18n'

const calls = vi.hoisted(() => ({ overlays: 0, copies: 0 }))
vi.mock('./api', () => ({
  api: () => ({ openOverlay: () => void calls.overlays++, copyUrl: () => void calls.copies++, nav: () => undefined, showMenu: () => undefined, dispatch: () => Promise.resolve() }),
  useSnapshot: () => null
}))
vi.mock('./ExtensionActions', () => ({ ExtensionActions: () => null }))

import { PaneBar } from './PaneBar'
import { Toolbar } from './Toolbar'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const tab: TabItem = { id: 't', spaceId: 's', url: 'http://exemple.fr/page', title: 'Page', pinned: false, private: true, createdAt: 1, lastActiveAt: 2 }
const space = { id: 's', profileId: 'p' } as Space
const runtime = { tabs: {}, canGoBack: false, canGoForward: false }

const unmounts: Array<() => void> = []
function mount(element: ReturnType<typeof createElement>): HTMLElement {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  act(() => root.render(element))
  unmounts.push(() => act(() => root.unmount()))
  return host
}
const click = (host: HTMLElement, selector: string): void => act(() => host.querySelector<HTMLElement>(selector)!.click())
const sheet = (name: string): string => readFileSync(`src/renderer/${name}`, 'utf8')

beforeEach(() => {
  setLanguage('fr')
  calls.overlays = 0
  calls.copies = 0
})
afterEach(() => {
  while (unmounts.length > 0) unmounts.pop()!()
  document.body.innerHTML = ''
})

describe('the field of the address in the bar of the window', () => {
  const bar = (): HTMLElement => mount(createElement(Toolbar, { space, current: tab, runtime, sidebarVisible: false, fullUrl: false, draggable: true }))

  it.each(['.tb-address-inner', '.tb-chip', '.tb-conn', '.tb-insecure', '.tb-url', '.tb-host'])('opens the entry once from %s', (selector) => {
    click(bar(), selector)
    expect(calls.overlays).toBe(1)
  })

  it('leaves « Copier l’adresse » to its own action', () => {
    click(bar(), '.tb-link')
    expect(calls).toEqual({ overlays: 0, copies: 1 })
  })

  it('is no window drag region', () => {
    expect(sheet('toolbar.css')).toMatch(/\.page-toolbar\.draggable \.tb-address-inner[^{}]*\{ -webkit-app-region: no-drag; \}/)
  })
})

describe('the address in the bar of a pane', () => {
  const bar = (): HTMLElement =>
    mount(createElement(PaneBar, { tab, runtime, focused: true, style: {}, draggable: true, onSelect: () => undefined, onClose: () => undefined, onExpand: () => undefined }))

  it.each(['.pb-address', '.tb-insecure', '.pb-domain'])('opens the entry once from %s', (selector) => {
    click(bar(), selector)
    expect(calls.overlays).toBe(1)
  })

  it('leaves the buttons of the pane to their own action', () => {
    click(bar(), '[data-action="pane-close"]')
    expect(calls.overlays).toBe(0)
  })

  it('is a visible field that is no window drag region', () => {
    const rule = /\n\.pb-address \{([^}]*)\}/.exec(sheet('pane-bar.css'))?.[1] ?? ''
    expect(rule).toMatch(/border: 1px solid/)
    expect(rule).toMatch(/-webkit-app-region: no-drag/)
  })

  // In a split view the bars of the panes are the only grip at the top of the window: the field must not take the free room of the bar.
  it('keeps a wide grip: the field never grows and its width is bounded', () => {
    const rule = /\n\.pb-address \{([^}]*)\}/.exec(sheet('pane-bar.css'))?.[1] ?? ''
    expect(rule).toMatch(/flex: 0 1 40%/)
    expect(rule).toMatch(/max-width: 320px/)
    expect(sheet('pane-bar.css')).toMatch(/\n\.pane-bar\.draggable \{ -webkit-app-region: drag; \}/)
  })
})
