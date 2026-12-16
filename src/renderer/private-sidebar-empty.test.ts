// The sidebar of a private window with no tab says nothing of an archive: nothing is archived there (SPEC § 20.6). A normal window keeps its sentence.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => Promise.resolve(undefined) }), useSnapshot: () => holder.snapshot }))

import { Sidebar } from './Sidebar'
import { SidebarUiContext, type SidebarUi } from './SidebarRows'

const noop = (): void => undefined
const rowsUi: SidebarUi = { selected: new Set(), dragging: new Set(), mark: null, developerHosts: [], containers: [], badges: false, clickRow: noop, menuRow: noop, dragStartRow: noop, dragStartFolder: noop, dragEnd: noop, clearSelection: noop, hoverStart: noop, hoverEnd: noop }

const draw = (privateWindow: boolean): string => {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const snapshot = { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], windows: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: privateWindow } as unknown as UiSnapshot
  holder.snapshot = snapshot
  return renderToStaticMarkup(createElement(SidebarUiContext.Provider, { value: rowsUi }, createElement(Sidebar, { snapshot, space: state.spaces[0]! })))
}

beforeEach(() => {
  vi.stubGlobal('window', { lucium: {}, matchMedia: () => ({ matches: false }) })
  setLanguage('fr')
})
afterEach(() => vi.unstubAllGlobals())

describe('the sidebar without a tab', () => {
  it('says it in two facts, with the shortcut of the archive', () => {
    const markup = draw(false)
    expect(markup).toContain('<div class="today-empty"><span>Aucun onglet aujourd’hui.</span><span>⌥⌘A ouvre l’archive.</span></div>')
    expect(markup).not.toContain('private-note')
  })

  it('says the same in a private window, under the card that says what it does not keep', () => {
    const markup = draw(true)
    expect(markup).toContain('<div class="today-empty">')
    expect(markup).toContain('Navigation privée</b>')
    expect(markup.indexOf('private-note')).toBeLessThan(markup.indexOf('today-empty'))
  })
})
