// The mark of a version that waits on the buttons of the sidebar, drawn with the real components, no window.

import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { RuntimeState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { elementsOf } from './render.test-support'

vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => undefined }), useSnapshot: () => null }))

import { Sidebar } from './Sidebar'
import { SidebarUiContext, type SidebarUi } from './SidebarRows'
import { Toolbar } from './Toolbar'

const noop = (): void => undefined
const runtime: RuntimeState = { tabs: {}, canGoBack: false, canGoForward: false }
const ui: SidebarUi = { selected: new Set(), dragging: new Set(), mark: null, developerHosts: [], containers: [], badges: false, clickRow: noop, menuRow: noop, dragStartRow: noop, dragStartFolder: noop, dragEnd: noop, clearSelection: noop, hoverStart: noop, hoverEnd: noop }
const SAID = 'Lucium 1.1.32 est disponible.'

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, lucium: {} })
  vi.stubGlobal('location', { hash: '' })
  setLanguage('fr')
})
afterEach(() => vi.unstubAllGlobals())

describe('the button of the sidebar', () => {
  it.each([['1.1.32', 1], [undefined, 0]] as const)('carries the mark while a version waits (%s)', (waiting, marked) => {
    const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
    const state = reduce(createInitialState(ctx), { type: 'settings/update', patch: { updateNotices: { version: '', shown: 0, ...(waiting ? { waiting } : {}) } } }, ctx)
    const snapshot = { state, runtime, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: false } as unknown as UiSnapshot
    const buttons = elementsOf(createElement(Sidebar, { snapshot, space: state.spaces[0]! }), undefined, (probe: ReactElement) => createElement(SidebarUiContext.Provider, { value: ui }, probe)).filter((element) => element.type === 'button' && element.props['aria-description'] === SAID)
    expect(buttons).toHaveLength(marked)
  })

  it.each([false, true])('carries it on the button that shows the sidebar, on either side (at the right: %s)', (sidebarRight) => {
    const bar = (updateSaid?: string): string => renderToStaticMarkup(createElement(Toolbar, { space: { profileId: 'default' } as never, current: undefined, runtime, sidebarVisible: false, sidebarRight, fullUrl: false, draggable: false, ...(updateSaid ? { updateSaid } : {}) }))
    expect(bar(SAID)).toMatch(new RegExp(`class="tb-button[^"]*update-waiting" aria-description="${SAID}"`))
    expect(bar()).not.toContain('update-waiting')
  })
})
