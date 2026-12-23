// @vitest-environment happy-dom
// The bar over a pane of a split view (SPEC § 18.5), drawn for real: 28 px, the icon and the domain of the site, « Agrandir ce volet », « Plus d'actions » and
// « Fermer ce volet ». The other controls of the strip a pane had are in the menu of « Plus » (main/shell/context-menus.test.ts, « the menu Plus »).

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeState, SplitView, TabItem } from '@shared/model'
import { setLanguage } from '@shared/i18n'
import { frenchSpaces } from '@shared/french-typography'
import { PANE_BAR_HEIGHT } from '@shared/ipc'
import { SPLIT_MIN_RATIO } from '@shared/split'
import paneBarCss from './pane-bar.css?raw'

const calls = vi.hoisted(() => ({ menus: [] as unknown[], dispatched: [] as unknown[], overlays: [] as unknown[] }))
vi.mock('./api', () => ({
  api: () => ({ showMenu: (target: unknown) => void calls.menus.push(target), dispatch: (action: unknown) => Promise.resolve(void calls.dispatched.push(action)), openOverlay: (request: unknown) => void calls.overlays.push(request) }),
  useSnapshot: () => null
}))
vi.mock('./Sidebar', () => ({ FLOATING: false, Sidebar: () => null }))

import { PaneBar } from './PaneBar'
import { SplitDividers } from './App'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const tab = (id: string): TabItem => ({ id, spaceId: 's', url: `https://${id}.exemple.fr/page`, title: id, pinned: false, createdAt: 1, lastActiveAt: 2 })
const runtime: RuntimeState = { tabs: {}, canGoBack: true, canGoForward: false }
const split: SplitView = { id: 'v', spaceId: 's', tabIds: ['a', 'b'], orientation: 'horizontal', ratios: [0.5, 0.5] }

const unmounts: Array<() => void> = []
function mount(element: ReturnType<typeof createElement>): HTMLElement {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  act(() => root.render(element))
  unmounts.push(() => act(() => root.unmount()))
  return host
}
const labels = (bar: Element): string[] => [...bar.querySelectorAll('button')].map((button) => button.getAttribute('aria-label') ?? '')

beforeEach(() => {
  setLanguage('fr')
  calls.menus.length = 0
  calls.dispatched.length = 0
  calls.overlays.length = 0
})
afterEach(() => {
  while (unmounts.length > 0) unmounts.pop()!()
  document.body.innerHTML = ''
})

describe('the bar of a pane', () => {
  const bar = (focused: boolean, handlers: { onSelect?: () => void; onClose?: () => void; onExpand?: () => void } = {}) =>
    mount(createElement(PaneBar, { tab: tab('a'), runtime, focused, style: {}, onSelect: handlers.onSelect ?? (() => undefined), onClose: handlers.onClose ?? (() => undefined), onExpand: handlers.onExpand ?? (() => undefined) })).querySelector('.pane-bar')!

  it('holds the domain, « Agrandir ce volet », « Plus d’actions » and « Fermer ce volet », and nothing more', () => {
    const root = bar(true)
    expect(root.querySelector('.pb-domain')?.textContent).toBe('a.exemple.fr')
    expect(labels(root)).toEqual(['Modifier l’adresse, a.exemple.fr', 'Agrandir ce volet', 'Plus d’actions', 'Fermer ce volet'])
    expect(root.querySelectorAll('.pb-button')).toHaveLength(3)
    expect(root.getAttribute('aria-label')).toBe(frenchSpaces('Volet : a.exemple.fr'))
  })

  it('has the same buttons whether its pane has the focus or not: only their showing differs (the stylesheet)', () => {
    expect(labels(bar(false))).toEqual(labels(bar(true)))
    expect(bar(true).classList.contains('focused')).toBe(true)
    expect(bar(false).classList.contains('focused')).toBe(false)
  })

  it('opens the menu of the pane from « Plus », hung from the button, giving the focus to its pane first', () => {
    const selected: string[] = []
    const root = bar(false, { onSelect: () => void selected.push('a') })
    act(() => root.querySelector<HTMLButtonElement>('[data-action="pane-more"]')!.click())
    expect(selected).toEqual(['a'])
    expect(calls.menus).toEqual([{ kind: 'split', id: 'a', anchor: expect.objectContaining({ x: expect.any(Number), width: expect.any(Number) }) }])
  })

  it('does not take the focus again for a pane that has it', () => {
    const selected: string[] = []
    const root = bar(true, { onSelect: () => void selected.push('a') })
    act(() => root.querySelector<HTMLButtonElement>('[data-action="pane-more"]')!.click())
    expect(selected).toEqual([])
    expect(calls.menus).toHaveLength(1)
  })

  it('opens the command bar on the address from the domain, closes and expands its pane from its buttons', () => {
    const done: string[] = []
    const root = bar(true, { onClose: () => void done.push('close'), onExpand: () => void done.push('expand') })
    act(() => root.querySelector<HTMLButtonElement>('.pb-domain')!.click())
    expect(calls.overlays).toEqual([{ panel: 'commandbar', mode: 'current', initial: 'https://a.exemple.fr/page' }])
    act(() => root.querySelector<HTMLButtonElement>('[data-action="pane-expand"]')!.click())
    act(() => root.querySelector<HTMLButtonElement>('[data-action="pane-close"]')!.click())
    expect(done).toEqual(['expand', 'close'])
  })

  it('keeps « Non sécurisé » for a page that came without encryption', () => {
    const plain = mount(createElement(PaneBar, { tab: { ...tab('a'), url: 'http://a.exemple.fr/' }, runtime, focused: false, style: {}, onSelect: () => undefined, onClose: () => undefined, onExpand: () => undefined }))
    expect(plain.querySelector('.tb-insecure')?.textContent).toBe('Non sécurisé')
  })
})

describe('the bars of the split layer', () => {
  const layer = (activeId = 'a') =>
    mount(createElement(SplitDividers, { split, tabs: [tab('a'), tab('b')], activeId, runtime, draggable: false, stageLeft: null, scrollSync: false, synced: false }))

  it('draws one bar of 32 px over each pane, at the foot of the row above the stage, the focused one marked', () => {
    expect(PANE_BAR_HEIGHT).toBe(32)
    const bars = [...layer().querySelectorAll<HTMLElement>('.pane-bar')]
    expect(bars).toHaveLength(2)
    expect(bars.map((el) => el.style.top)).toEqual([`-${PANE_BAR_HEIGHT}px`, `-${PANE_BAR_HEIGHT}px`])
    expect(bars.map((el) => el.classList.contains('focused'))).toEqual([true, false])
  })

  it('expands the pane of the bar with « Agrandir ce volet », as View › Agrandir la vue scindée actuelle does', () => {
    const bars = [...layer().querySelectorAll('.pane-bar')]
    act(() => bars[1]!.querySelector<HTMLButtonElement>('[data-action="pane-expand"]')!.click())
    expect(calls.dispatched).toEqual([{ type: 'split/ratios', id: 'v', ratios: [SPLIT_MIN_RATIO, 1 - SPLIT_MIN_RATIO] }])
  })

  it('leaves the bar of a pane under 28 px of its own in a stack: the page under each bar, the next bar after the gap', () => {
    const host = mount(createElement(SplitDividers, { split: { ...split, orientation: 'vertical' }, tabs: [tab('a'), tab('b')], activeId: 'a', runtime, draggable: false, stageLeft: null, scrollSync: false, synced: false }))
    const edges = [...host.querySelectorAll<HTMLElement>('.pane-edge')]
    const bars = [...host.querySelectorAll<HTMLElement>('.pane-bar')]
    // Each card (bar and page) starts where its bar starts.
    expect(edges.map((el) => el.style.top)).toEqual(bars.map((el) => el.style.top))
  })
})

describe('the sheet of the bar (SPEC § 18.5)', () => {
  const css = paneBarCss
  const rule = (selector: string): string => {
    const start = css.indexOf(`\n${selector} {`)
    return start < 0 ? '' : css.slice(start, css.indexOf('}', start))
  }

  it('is 32 px, the ground of the window at rest and the surface when focused, with a line of --ligne under it', () => {
    expect(rule('.pane-bar')).toMatch(/height: 32px/)
    expect(rule('.pane-bar')).toMatch(/background: var\(--fenetre\)/)
    expect(rule('.pane-bar')).toMatch(/box-shadow: inset 0 -1px 0 var\(--ligne\)/)
    expect(rule('.pane-bar.focused')).toMatch(/background: var\(--surface\)/)
  })

  it('writes the domain 12 px, semi-bold when focused, in --texte-2, cut, and the icon of the site 14 px', () => {
    expect(rule('.pb-domain')).toMatch(/font-size: 12px; font-weight: var\(--g-normal\)/)
    expect(rule('.pane-bar.focused .pb-domain')).toMatch(/font-weight: var\(--g-fort\)/)
    expect(rule('.pb-domain')).toMatch(/color: var\(--texte-2\)/)
    expect(rule('.pb-domain')).toMatch(/text-overflow: ellipsis/)
    expect(rule('.pb-icon')).toMatch(/width: 14px; height: 14px/)
  })

  it('has buttons of 26 px, shown under the pointer, with the keyboard in the bar and always in the focused pane, never out of the order of Tab', () => {
    expect(rule('.pb-button')).toMatch(/width: 26px; height: 26px/)
    expect(rule('.pb-actions')).toMatch(/opacity: 0/)
    expect(css).toMatch(/\.pane-bar:hover \.pb-actions, \.pane-bar:focus-within \.pb-actions, \.pane-bar\.focused \.pb-actions \{ opacity: 1; \}/)
    // Hidden by their opacity only: no `display: none` nor `visibility: hidden`, which would take them out of the order of Tab.
    expect(css).not.toMatch(/visibility: hidden|display: none/)
  })

  it('moves with no fade when fewer animations are asked for, and draws the strong line under more contrast', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.pb-actions \{ transition: none; \} \}/)
    expect(css).toMatch(/:root\[data-motion='reduce'\] \.pb-actions \{ transition: none; \}/)
    expect(css).toMatch(/@media \(prefers-contrast: more\) \{ \.pane-bar \{ box-shadow: inset 0 -1px 0 var\(--ligne-forte\); \} \}/)
    expect(css).toMatch(/:root\[data-contrast='more'\] \.pane-bar \{ box-shadow: inset 0 -1px 0 var\(--ligne-forte\); \}/)
  })
})

describe('« Vue scindée » on the bar of the focused pane (board TB02: a split view draws no toolbar)', () => {
  const bar = (focused: boolean, splitButton?: 'open' | 'full') =>
    mount(createElement(PaneBar, { tab: tab('a'), runtime, focused, style: {}, splitButton, onSelect: () => undefined, onClose: () => undefined, onExpand: () => undefined }))
  const button = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('.pb-split')

  it('is lit, said as on, and adds a pane', () => {
    const found = button(bar(true, 'open'))!
    expect([found.getAttribute('aria-label'), found.getAttribute('aria-pressed')]).toEqual(['Vue scindée', 'true'])
    act(() => found.click())
    expect(calls.overlays).toEqual([{ panel: 'commandbar', mode: 'split', initial: '' }])
  })

  it('is greyed at four panes, and drawn on no other pane nor when taken off the toolbar', () => {
    const found = button(bar(true, 'full'))!
    expect([found.disabled, found.getAttribute('aria-disabled')]).toEqual([false, 'true'])
    act(() => found.click())
    expect(calls.overlays).toEqual([])
    expect(button(bar(false, 'open'))).toBeNull()
    expect(button(bar(true))).toBeNull()
  })
})
