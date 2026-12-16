// @vitest-environment happy-dom
// Renaming on the row (planche A13): the field and the one line of help under it, for a tab and for the space on its header.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState, reduce } from '@shared/sidebar'
import { mount, settle, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, actions: [] as unknown[] }))
vi.mock('./api', () => ({
  api: () => new Proxy({}, { get: (_, name) => (name === 'dispatch' ? (action: unknown) => (holder.actions.push(action), Promise.resolve()) : name.toString().startsWith('on') ? () => () => undefined : () => Promise.resolve(undefined)) }),
  useSnapshot: () => holder.snapshot
}))

import { Sidebar } from './Sidebar'
import { SidebarUiContext, TabRow, type SidebarUi } from './SidebarRows'

const noop = (): void => undefined
const ui: SidebarUi = { selected: new Set(), dragging: new Set(), mark: null, developerHosts: [], containers: [], badges: false, clickRow: noop, menuRow: noop, dragStartRow: noop, dragStartFolder: noop, dragEnd: noop, clearSelection: noop, hoverStart: noop, hoverEnd: noop }
let ids = 0
const ctx = { now: 1, newId: () => `id-${++ids}` }
let mounted: Mounted | null = null
const dblclick = (element: Element) => settle(() => void element.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true })))
const key = (element: Element, name: string) => settle(() => void element.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })))

beforeEach(() => {
  setLanguage('fr')
  holder.actions.length = 0
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('renaming on the row', () => {
  it('says under the field of a tab how to keep, drop and give the title of the site back', async () => {
    const state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://a.example/' }, ctx)
    mounted = mount(createElement(SidebarUiContext.Provider, { value: ui }, createElement(TabRow, { tab: state.tabs.at(-1)!, active: false, inSplit: false, runtime: { tabs: {} } as never })))
    await dblclick(mounted.container.querySelector('.tab')!)
    const field = mounted.container.querySelector('input.tab-input')!
    const help = mounted.container.querySelector(`[id="${field.getAttribute('aria-describedby')}"]`)
    expect(help?.textContent).toBe(t('sidebar.aide-renommer-onglet'))
  })

  it('types the name of the space on its header, keeps it with Enter and leaves it on Escape', async () => {
    const first = createInitialState(ctx)
    const state = reduce(first, { type: 'space/header', id: first.activeSpaceId, visible: true }, ctx)
    const space = state.spaces[0]!
    const snapshot = { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], windows: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: false } as unknown as UiSnapshot
    holder.snapshot = snapshot
    mounted = mount(createElement(SidebarUiContext.Provider, { value: ui }, createElement(Sidebar, { snapshot, space })))
    for (const [name, typed] of [['Escape', 'Jeté'], ['Enter', 'Boulot']] as const) {
      await dblclick(mounted.container.querySelector(`.space-header[data-space-id="${space.id}"]`)!)
      const field = mounted.container.querySelector<HTMLInputElement>('.space-header.editing input')!
      expect(field.getAttribute('aria-label')).toBe(t('sidebar.nom-de-l-espace'))
      field.value = typed
      await key(field, name)
    }
    expect(holder.actions.filter((action) => (action as { type: string }).type === 'space/update')).toEqual([{ type: 'space/update', id: space.id, patch: { name: 'Boulot' } }])
  })
})
