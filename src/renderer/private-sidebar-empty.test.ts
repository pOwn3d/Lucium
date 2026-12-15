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
  it('says « Aucun onglet du jour » and where the archived ones are, in a normal window', () => {
    const markup = draw(false)
    expect(markup).toContain('Aucun onglet du jour')
    expect(markup).toContain('Les onglets archivés restent dans l’archive')
  })

  it('says neither in a private window, where nothing is archived', () => {
    const markup = draw(true)
    expect(markup).not.toContain('Aucun onglet du jour')
    expect(markup).not.toContain('archivés restent')
    expect(markup).not.toContain('today-empty')
  })
})
