// The tab on screen can always be found in the sidebar: when its own row is not drawn (a closed folder, a folded branch of the tab tree),
// the row that hides it wears the grey of the row of the tab on screen. Drawn with the real sidebar, no window.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Folder, RuntimeState, SidebarState, TabItem } from '@shared/model'
import { createInitialState } from '@shared/sidebar'

vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => undefined }), useSnapshot: () => null }))

import { Sidebar } from './Sidebar'

const runtime: RuntimeState = { tabs: {}, canGoBack: false, canGoForward: false }
const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
const base = createInitialState(ctx)
const spaceId = base.activeSpaceId

const tab = (id: string, more: Partial<TabItem> = {}): TabItem => ({ id, spaceId, url: `https://example.com/${id}`, title: id, pinned: false, createdAt: 1, lastActiveAt: 2, ...more })
const folder = (id: string, collapsed: boolean, parentId?: string): Folder => ({ id, spaceId, name: id, collapsed, ...(parentId ? { parentId } : {}) })

interface Drawn {
  tabs: TabItem[]
  active: string
  folders?: Folder[]
  splits?: SidebarState['splits']
  tabTree?: boolean
}

function draw({ tabs, active, folders = [], splits = [], tabTree = false }: Drawn): string {
  const state: SidebarState = { ...base, tabs, folders, splits, activeTabBySpace: { [spaceId]: active }, settings: { ...base.settings, tabTree } }
  const snapshot = { state, runtime, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: false } as unknown as UiSnapshot
  return renderToStaticMarkup(createElement(Sidebar, { snapshot, space: state.spaces[0]! }))
}

/** The opening tag of the row of a folder, or of a tab. */
const folderRow = (html: string, id: string): string => new RegExp(`<button class="folder-title[^>]*data-id="${id}"[^>]*>`).exec(html)?.[0] ?? ''
const tabRow = (html: string, id: string): string => new RegExp(`<div class="tab [^>]*data-id="${id}"[^>]*>`).exec(html)?.[0] ?? ''
const marked = (row: string): boolean => /class="[^"]*\bholds-active\b/.test(row)

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, lucium: {} })
  vi.stubGlobal('location', { hash: '' })
  setLanguage('fr')
})
afterEach(() => vi.unstubAllGlobals())

describe('the tab on screen inside closed folders', () => {
  const inside = tab('inside', { pinned: true, folderId: 'child' })

  it('marks the closed folder whose row is drawn, for the eye and for a screen reader', () => {
    const html = draw({ tabs: [inside], active: 'inside', folders: [folder('parent', true), folder('child', true, 'parent'), folder('other', true)] })
    expect(tabRow(html, 'inside')).toBe('')
    expect(marked(folderRow(html, 'parent'))).toBe(true)
    expect(folderRow(html, 'parent')).toContain('aria-current="true"')
    expect(folderRow(html, 'other')).not.toBe('')
    expect(marked(folderRow(html, 'other'))).toBe(false)
  })

  it('marks the closed folder inside an open one, not the open one', () => {
    const html = draw({ tabs: [inside], active: 'inside', folders: [folder('parent', false), folder('child', true, 'parent')] })
    expect(marked(folderRow(html, 'child'))).toBe(true)
    expect(marked(folderRow(html, 'parent'))).toBe(false)
  })

  it('marks no folder when the row of the tab is drawn', () => {
    const html = draw({ tabs: [inside], active: 'inside', folders: [folder('parent', false), folder('child', false, 'parent')] })
    expect(tabRow(html, 'inside')).not.toBe('')
    expect(html).not.toContain('holds-active')
  })

  it('marks no folder that only holds other tabs', () => {
    const html = draw({ tabs: [inside, tab('today')], active: 'today', folders: [folder('parent', true), folder('child', true, 'parent')] })
    expect(html).not.toContain('holds-active')
  })

  it('marks the folder where the row of a split view stands, when the tab on screen is its other pane', () => {
    const html = draw({ tabs: [inside, tab('today')], active: 'today', folders: [folder('parent', true), folder('child', true, 'parent')], splits: [{ id: 'split', spaceId, tabIds: ['inside', 'today'], orientation: 'horizontal', ratios: [0.5, 0.5] }] })
    expect(html).not.toContain('class="split-row')
    expect(marked(folderRow(html, 'parent'))).toBe(true)
  })
})

describe('the tab on screen under a folded branch of the tab tree', () => {
  const tabs = [tab('root', { treeCollapsed: true }), tab('middle', { parentId: 'root', treeCollapsed: true }), tab('leaf', { parentId: 'middle' })]

  it('marks the folded row that is drawn', () => {
    const html = draw({ tabs, active: 'leaf', tabTree: true })
    expect(tabRow(html, 'leaf')).toBe('')
    expect(marked(tabRow(html, 'root'))).toBe(true)
  })

  it('marks the split view row when the folded row is one of its panes', () => {
    const html = draw({ tabs: [...tabs, tab('beside')], active: 'leaf', tabTree: true, splits: [{ id: 'split', spaceId, tabIds: ['root', 'beside'], orientation: 'horizontal', ratios: [0.5, 0.5] }] })
    expect(html).toContain('class="split-row current')
  })

  it('marks nothing when the tab tree is off', () => {
    const html = draw({ tabs, active: 'leaf' })
    expect(html).not.toContain('holds-active')
  })
})

describe('the drawing of the mark', () => {
  const sheet = (name: string): string => readFileSync(new URL(name, import.meta.url), 'utf8')

  it('is the grey of the row of the tab on screen, and an outline in forced colors', () => {
    expect(sheet('./sidebar.css')).toContain('.sidebar .folder-title.holds-active, .sidebar .tab.holds-active { background: var(--row-active); }')
    expect(sheet('./forced-colors.css')).toMatch(/\.sidebar \.folder-title\.holds-active,\s*\.sidebar \.tab\.holds-active,/)
  })
})
