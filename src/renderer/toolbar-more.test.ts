// @vitest-environment happy-dom
// « Plus d'actions » hangs from its button (T23): the click tells main where the button is. Without the anchor the menu would open at the pointer.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeState, TabItem } from '@shared/model'
import { setLanguage } from '@shared/i18n'
import { defaultTheme } from '@shared/theme'
import { mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ menus: [] as unknown[] }))
vi.mock('./api', () => ({
  api: () => ({ showMenu: (target: unknown) => void holder.menus.push(target), openOverlay: () => undefined, dispatch: () => undefined }),
  useSnapshot: () => null
}))
vi.mock('./tooltip', () => ({ hideTooltip: () => undefined, tipProps: () => ({}) }))
vi.mock('./ExtensionActions', () => ({ ExtensionActions: () => null }))

import { Toolbar } from './Toolbar'

const tab: TabItem = { id: 'a', spaceId: 's', url: 'https://a.example/', title: 'a', pinned: false, createdAt: 1, lastActiveAt: 2 }
const space = { id: 's', name: 'Travail', emoji: '💼', theme: defaultTheme(), profileId: 'default' } as never
const runtime: RuntimeState = { tabs: {}, canGoBack: true, canGoForward: true }

let mounted: Mounted | null = null

beforeEach(() => {
  setLanguage('fr')
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  holder.menus = []
  mounted = mount(createElement(Toolbar, { space, current: tab, runtime, sidebarVisible: true, fullUrl: false, draggable: false }))
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.unstubAllGlobals()
})

describe('the button « Plus d’actions »', () => {
  it('asks for its menu with the rectangle of the button, so that the menu hangs from it', () => {
    const button = mounted!.container.querySelector<HTMLButtonElement>('.tb-more')!
    button.getBoundingClientRect = () => ({ x: 900, y: 8, left: 900, top: 8, right: 930, bottom: 38, width: 30, height: 30, toJSON: () => ({}) }) as DOMRect
    act(() => void button.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(holder.menus).toEqual([{ kind: 'toolbar', id: 'more', anchor: { x: 900, y: 8, width: 30, height: 30 } }])
  })
})
