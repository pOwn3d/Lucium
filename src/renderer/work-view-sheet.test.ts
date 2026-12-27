// @vitest-environment happy-dom
// The whole sheet of a work view (WorkViewSheet.tsx): the three arrangements as cards, the preview and its separator, the sites reordered and added,
// « Où l'ouvrir » folded. The arithmetic of the hand: shared/work-view-edit.test.ts.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { frenchSpaces } from '@shared/french-typography'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { WorkViewSheet } from './WorkViewSheet'
import { button, choose, click, installBridge, mount, type, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => (window as unknown as { lucium: unknown }).lucium, useSnapshot: () => holder.snapshot }))

let mounted: Mounted | null = null
let dispatched: Action[] = []

function open(): HTMLElement {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  let state = createInitialState(ctx)
  state = reduce(state, { type: 'tab/open', url: 'https://docs.example/guide', background: true }, ctx)
  state = { ...state, tabs: state.tabs.map((tab) => ({ ...tab, title: 'Documentation' })) }
  holder.snapshot = { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, platform: 'darwin' }
  mounted = mount(createElement(WorkViewSheet, {}))
  return mounted.container
}
const all = <E extends Element = HTMLElement>(root: ParentNode, selector: string): E[] => [...root.querySelectorAll<E & HTMLElement>(selector)]
const fields = (root: ParentNode) => all<HTMLInputElement>(root, '.wv-site input')
const names = (root: ParentNode) => all(root, '.wv-pane-name').map((each) => each.textContent!.replace(/\u00a0|\u202f/g, ' '))
const press = (target: Element, key: string, more: KeyboardEventInit = {}) => act(() => void target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more })))

beforeEach(() => {
  setLanguage('fr')
  dispatched = []
  installBridge({ dispatch: async (action: Action) => void dispatched.push(action), closeOverlay: () => undefined })
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the whole sheet of a work view', () => {
  it('draws the arrangements as cards and says why the grid is off', () => {
    const root = open()
    expect(all(root, '.wv-card')).toHaveLength(3)
    expect(root.querySelector('.wv-card[data-arrangement="grid"] small')!.textContent).toBe('3 sites ou plus')
    expect(root.querySelector<HTMLInputElement>('.wv-card[data-arrangement="grid"] input')!.disabled).toBe(true)
    expect(root.querySelector<HTMLDetailsElement>('.wv-where')!.open).toBe(false)
    expect(root.querySelector('.wv-where-now')!.textContent).toBe(frenchSpaces('· Dans l’espace affiché'))
    expect(root.querySelector('input[type="number"]')).toBeNull()
  })

  it('moves the separator with the arrows, never under 12 %', () => {
    const root = open()
    const separator = () => root.querySelector('[role="separator"]')!
    press(separator(), 'ArrowRight', { shiftKey: true })
    expect(separator().getAttribute('aria-valuenow')).toBe('60')
    expect(names(root)).toEqual(['Site 1 · 60 %', 'Site 2 · 40 %'])
    for (let i = 0; i < 8; i += 1) press(separator(), 'ArrowRight', { shiftKey: true })
    expect(separator().getAttribute('aria-valuenow')).toBe('88')
  })

  it('adds an open tab to the first empty field, and saves it with the shares of the preview', async () => {
    const root = open()
    const tab = (holder.snapshot as { state: { tabs: Array<{ id: string }> } }).state.tabs[0]!
    await choose(root, 'Ajouter un onglet ouvert ou une adresse', tab.id)
    expect(fields(root).map((field) => field.value)).toEqual(['https://docs.example/guide', ''])
    act(() => type(fields(root)[1]!, 'carnet.example'))
    press(root.querySelector('[role="separator"]')!, 'ArrowRight', { shiftKey: true })
    expect(names(root)).toEqual(['Documentation · 60 %', 'carnet.example · 40 %'])
    await click(button(root, 'Enregistrer'))
    expect(dispatched).toMatchObject([{ type: 'view/create', view: { ratios: [0.6, 0.4], panes: [{ url: 'https://docs.example/guide', title: 'Documentation' }, { url: 'https://carnet.example' }] } }])
  })

  it('adds a field for a typed address', async () => {
    const root = open()
    await choose(root, 'Ajouter un onglet ouvert ou une adresse', 'address')
    expect(fields(root)).toHaveLength(3)
  })

  it('reorders the sites with ⌥↓, their shares with them, and the focus follows', () => {
    const root = open()
    act(() => type(fields(root)[0]!, 'a.example'))
    act(() => type(fields(root)[1]!, 'b.example'))
    press(root.querySelector('[role="separator"]')!, 'ArrowRight', { shiftKey: true })
    press(fields(root)[0]!, 'ArrowDown', { altKey: true })
    expect(fields(root).map((field) => field.value)).toEqual(['b.example', 'a.example'])
    expect(names(root)).toEqual(['b.example · 40 %', 'a.example · 60 %'])
    expect(document.activeElement).toBe(fields(root)[1])
  })

  it('reorders them by dragging a grip onto another row', () => {
    const root = open()
    act(() => type(fields(root)[0]!, 'a.example'))
    const rows = all(root, '.wv-site')
    act(() => void all(root, '.wv-grip')[0]!.dispatchEvent(new Event('dragstart', { bubbles: true })))
    act(() => void rows[1]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true })))
    expect(fields(root).map((field) => field.value)).toEqual(['', 'a.example'])
  })
})
