// @vitest-environment happy-dom
// The popover of proportions of a split view of two (SPEC § 18.5), mounted: 240 px, the four choices with the one the panes are on, « Inverser les
// côtés », what each control dispatches, and that it closes itself when the split view it sets is gone.

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import uiSheet from './ui/ui.css?raw'

const dispatch = vi.fn()
const closeOverlay = vi.fn()
let snapshot: { state: ReturnType<typeof createInitialState> } | null = null
vi.mock('./api', () => ({ api: () => ({ dispatch, closeOverlay, tooltip: () => undefined }), useSnapshot: () => snapshot }))

const { SplitRatios } = await import('./SplitRatios')

let n = 0
const ctx = { now: 0, newId: () => `id${++n}` }
const opened = ['https://a.fr/', 'https://b.fr/', 'https://c.fr/'].reduce((state, url) => reduce(state, { type: 'tab/open', url }, ctx), createInitialState(ctx))
const [a, b, c] = opened.tabs.map((tab) => tab.id) as [string, string, string]
const run = (...actions: Action[]) => actions.reduce((state, action) => reduce(state, action, ctx), opened)
const two = run({ type: 'split/create', tabId: a, withTabId: b })
const splitId = two.splits[0]!.id
const anchor = { x: 600, y: 300, width: 10, height: 24 }

let host: HTMLElement
let root: Root
beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setLanguage('fr')
  dispatch.mockClear()
  closeOverlay.mockClear()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const mount = (): void => act(() => root.render(createElement(SplitRatios, { splitId, anchor })))

describe('the popover of proportions of a split view', () => {
  it('is as wide as its content and offers 33/67, 50/50, 60/40 and 70/30, each drawn, the shares of now chosen', () => {
    snapshot = { state: two }
    mount()
    expect(host.querySelector('.lu-popover')!.classList.contains('narrow')).toBe(true)
    // The width the class gives, read from the sheet of the components (happy-dom lays nothing out): one rule, 240 px.
    expect(uiSheet).toContain('.lu-popover.narrow:has(.split-ratios) { width: max-content; }')
    expect(host.querySelector('.split-ratios [role="radiogroup"]')).not.toBeNull()
    const segments = [...host.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
    expect(segments.map((segment) => segment.textContent)).toEqual(['33/67', '50/50', '60/40', '70/30'])
    expect(segments.map((segment) => segment.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false'])
    expect(host.querySelector('[role="radiogroup"]')!.getAttribute('aria-label')).toBe('Proportions des volets')
  })

  // At a fixed width the four choices overran the card on Linux (wider font): the card takes the width of its content, and no segment shrinks.
  it('cuts none of the four choices: no segment shrinks, and each draws its own share', () => {
    expect(uiSheet).toMatch(/\.split-ratios \.lu-segmented button \{ flex: 1 0 auto;/)
    for (const [index, part] of [[1, '33%'], [3, '60%'], [4, '70%']] as const) expect(uiSheet).toContain(`.split-ratios button:nth-child(${index})::before { --part: ${part}; }`)
  })

  it('sets the shares of a choice, and swaps the sides', () => {
    snapshot = { state: two }
    mount()
    act(() => host.querySelectorAll<HTMLButtonElement>('[role="radio"]')[3]!.click())
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'split/ratios', id: splitId, ratios: [0.7, expect.closeTo(0.3)] })
    const swap = host.querySelector<HTMLButtonElement>('[data-action="split-swap-sides"]')!
    expect(swap.textContent).toBe('Inverser les côtés')
    act(() => swap.click())
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'split/move', tabId: a, direction: 1 })
  })

  it('closes itself when the split view took a third pane, and draws nothing', () => {
    snapshot = { state: run({ type: 'split/create', tabId: a, withTabId: b }, { type: 'split/create', tabId: a, withTabId: c }) }
    mount()
    expect(host.querySelector('.lu-popover')).toBeNull()
    expect(closeOverlay).toHaveBeenCalled()
  })
})
