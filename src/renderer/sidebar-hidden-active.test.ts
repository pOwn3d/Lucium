// The tab on screen can always be found in the sidebar: under a closed folder or a folded branch of the tab tree its row is drawn anyway (alone,
// nothing else opens), and what hides it wears the grey of the row of the tab on screen. Drawn with the real sidebar, no window.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Folder, RuntimeState, SidebarState, TabItem } from '@shared/model'
import { createInitialState, visibleTabOrder } from '@shared/sidebar'
import { tabOfItem } from '@shared/sidebar-items'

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

const stateOf = ({ tabs, active, folders = [], splits = [], tabTree = false }: Drawn): SidebarState => ({ ...base, tabs, folders, splits, activeTabBySpace: { [spaceId]: active }, settings: { ...base.settings, tabTree } })

function draw(drawn: Drawn): string {
  const state = stateOf(drawn)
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

  it('draws the row of the tab under the closed folder, which stays closed and grey', () => {
    const drawn = { tabs: [inside, tab('sibling', { pinned: true, folderId: 'parent' })], active: 'inside', folders: [folder('parent', true), folder('child', true, 'parent'), folder('other', true)] }
    const before = structuredClone(stateOf(drawn).folders)
    const html = draw(drawn)
    expect(marked(folderRow(html, 'parent'))).toBe(true)
    expect(folderRow(html, 'parent')).toContain('aria-expanded="false"')
    // The row says it is the current one, not the folder as well.
    expect(folderRow(html, 'parent')).not.toContain('aria-current')
    expect(html.match(/data-id="inside"/g)).toHaveLength(1)
    expect(html.indexOf('data-id="parent"')).toBeLessThan(html.indexOf('data-id="inside"'))
    expect(html.indexOf('data-id="inside"')).toBeLessThan(html.indexOf('data-id="other"'))
    // Nothing else opens, and the state is not touched.
    expect(tabRow(html, 'sibling')).toBe('')
    expect(folderRow(html, 'child')).toBe('')
    expect(stateOf(drawn).folders).toEqual(before)
    expect(folderRow(html, 'other')).not.toBe('')
    expect(marked(folderRow(html, 'other'))).toBe(false)
  })

  it('gives that row what every row has: the click, the close, the keys and the drag', () => {
    const html = draw({ tabs: [inside], active: 'inside', folders: [folder('parent', true), folder('child', true, 'parent')] })
    expect(tabRow(html, 'inside')).toContain('class="tab pinned active')
    expect(tabRow(html, 'inside')).toContain('draggable="true"')
    expect(tabRow(html, 'inside')).toContain('data-drop="tab"')
    expect(html).toContain('<button type="button" class="tab-main" tabindex="0" aria-label="inside')
    expect(html).toContain('tab-close')
  })

  it('counts that row among the rows one can click, extend a selection to and reach with a shortcut', () => {
    const state = stateOf({ tabs: [inside, tab('sibling', { pinned: true, folderId: 'child' }), tab('today')], active: 'inside', folders: [folder('parent', true), folder('child', true, 'parent')] })
    expect(visibleTabOrder(state, spaceId).map((t) => t.id)).toEqual(['inside', 'today'])
    expect(tabOfItem(state, 1)?.id).toBe('inside')
    expect(tabOfItem(state, 2)?.id).toBe('today')
  })

  it('marks the closed folder inside an open one, not the open one', () => {
    const html = draw({ tabs: [inside], active: 'inside', folders: [folder('parent', false), folder('child', true, 'parent')] })
    expect(tabRow(html, 'inside')).not.toBe('')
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
    expect(html).toContain('class="split-row current')
    expect(html.match(/class="split-pill/g)).toHaveLength(2)
    expect(marked(folderRow(html, 'parent'))).toBe(true)
  })
})

describe('the tab on screen under a folded branch of the tab tree', () => {
  const tabs = [tab('root', { treeCollapsed: true }), tab('middle', { parentId: 'root', treeCollapsed: true }), tab('leaf', { parentId: 'middle' })]

  it('draws the row of the tab under the folded row, which stays folded and grey', () => {
    const html = draw({ tabs: [...tabs, tab('other', { parentId: 'root' })], active: 'leaf', tabTree: true })
    expect(marked(tabRow(html, 'root'))).toBe(true)
    expect(tabRow(html, 'leaf')).toContain('class="tab tree-child active')
    // One level under the row that hides it: the rows between are not drawn.
    expect(tabRow(html, 'leaf')).toContain('--tree-depth:1')
    expect(tabRow(html, 'middle')).toBe('')
    expect(tabRow(html, 'other')).toBe('')
    expect(html.match(/aria-current="true"/g)).toHaveLength(1)
    expect(html).toContain('aria-expanded="false"')
  })

  it('gives that row no fold button of its own, its branch staying hidden', () => {
    const html = draw({ tabs, active: 'middle', tabTree: true })
    expect(tabRow(html, 'middle')).not.toBe('')
    expect(tabRow(html, 'leaf')).toBe('')
    expect(html.match(/tree-toggle/g)).toHaveLength(1)
  })

  it('counts that row among the rows a shortcut reaches', () => {
    const state = stateOf({ tabs, active: 'leaf', tabTree: true })
    expect(visibleTabOrder(state, spaceId).map((t) => t.id)).toEqual(['root', 'leaf'])
    expect(tabOfItem(state, 2)?.id).toBe('leaf')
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
