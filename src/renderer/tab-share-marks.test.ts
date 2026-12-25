// The mark of a tab shared with a call, on its row, in the bar above the page and in the bar of a pane: it names the site, and it is gone once the
// capture stopped. Rendered to markup (no window); the click is tested in the bar of a pane, mounted for real.

// @vitest-environment happy-dom

import { act, createElement, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeState, TabItem, TabRuntime } from '@shared/model'
import { t } from '@shared/i18n'
import { defaultTheme } from '@shared/theme'

const calls = vi.hoisted(() => ({ dispatched: [] as unknown[] }))
vi.mock('./api', () => ({ api: () => ({ dispatch: (action: unknown) => Promise.resolve(void calls.dispatched.push(action)) }), useSnapshot: () => null }))
vi.mock('./Sidebar', () => ({ FLOATING: false, Sidebar: () => null }))

import { PaneBar } from './PaneBar'
import { SidebarUiContext, TabRow, type SidebarUi } from './SidebarRows'
import { Toolbar } from './Toolbar'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const noop = (): void => undefined
const tab: TabItem = { id: 'notes', spaceId: 's', url: 'https://notes.example/page', title: 'Notes', pinned: false, createdAt: 1, lastActiveAt: 2 }
const quiet: TabRuntime = { loading: false, audible: false, muted: false, awake: true }
const shared: TabRuntime = { ...quiet, sharedWith: { site: 'meet.example', tabId: 'meet' } }
const runtimeOf = (info: TabRuntime): RuntimeState => ({ tabs: { notes: info }, canGoBack: false, canGoForward: false })
const label = (): string => t('share-picker.onglet-partage-avec', { site: 'meet.example' })

const ui: SidebarUi = { selected: new Set(), dragging: new Set(), mark: null, developerHosts: [], containers: [], badges: true, clickRow: noop, menuRow: noop, dragStartRow: noop, dragStartFolder: noop, dragEnd: noop, clearSelection: noop, hoverStart: noop, hoverEnd: noop }
const PLACES: Array<[string, (info: TabRuntime) => ReactElement]> = [
  ['the row of the tab', (info) => createElement(SidebarUiContext.Provider, { value: ui }, createElement(TabRow, { tab, active: false, inSplit: false, runtime: runtimeOf(info) }))],
  ['the bar above the page', (info) => createElement(Toolbar, { space: { id: 's', name: 'Travail', emoji: '💼', theme: defaultTheme(), profileId: 'default' } as never, current: tab, runtime: runtimeOf(info), sidebarVisible: true, fullUrl: false, draggable: false, badges: true })],
  ['the bar of a pane', (info) => createElement(PaneBar, { tab, runtime: runtimeOf(info), focused: true, style: {}, onSelect: noop, onClose: noop, onExpand: noop })]
]

afterEach(() => {
  calls.dispatched.length = 0
  document.body.innerHTML = ''
})

describe.each(PLACES)('%s of a shared tab', (_name, draw) => {
  it('says with which site it is shared, and says nothing once it is not', () => {
    vi.stubGlobal('window', Object.assign(window, { lucium: {} }))
    expect(renderToStaticMarkup(draw(shared))).toContain(`aria-label="${label()}"`)
    expect(renderToStaticMarkup(draw(quiet))).not.toContain(label())
  })

  it('goes back to the call on a click, where the sharing is stopped', () => {
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    act(() => root.render(draw(shared)))
    act(() => host.querySelector<HTMLButtonElement>(`[aria-label="${label()}"]`)!.click())
    expect(calls.dispatched).toContainEqual({ type: 'tab/select', id: 'meet' })
    act(() => root.unmount())
  })
})
