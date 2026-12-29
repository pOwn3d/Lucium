// The cross at the end of the row of a split view, on pinned tabs: they stay in the list and in their view, so closing one must not select another pane
// of the same view, which would put the view back on screen and load again what was just closed. Drawn with the real row (no window); what the click
// dispatches goes through the real reducer.

import { createElement, type ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { RuntimeState, SidebarState } from '@shared/model'
import { createInitialState, reduce, splitFor, type Action } from '@shared/sidebar'
import { elementsOf } from './render.test-support'

const holder = vi.hoisted(() => ({ dispatched: [] as unknown[] }))
vi.mock('./api', () => ({ api: () => ({ dispatch: (action: unknown) => (holder.dispatched.push(action), Promise.resolve()) }) }))

import { SidebarUiContext, SplitRow, type SidebarUi } from './SidebarRows'

const noop = (): void => undefined
const ui: SidebarUi = { selected: new Set(), dragging: new Set(), mark: null, developerHosts: [], containers: [], badges: false, clickRow: noop, menuRow: noop, dragStartRow: noop, dragStartFolder: noop, dragEnd: noop, clearSelection: noop, hoverStart: noop, hoverEnd: noop }
const underUi = (probe: ReactElement): ReactElement => createElement(SidebarUiContext.Provider, { value: ui }, probe)

let clock = 0
let ids = 0
const act = (state: SidebarState, action: Action): SidebarState => reduce(state, action, { now: ++clock, newId: () => `id${++ids}` })
const activeOf = (state: SidebarState): string | null => state.activeTabBySpace[state.activeSpaceId] ?? null
const onScreen = (state: SidebarState): string[] => {
  const active = activeOf(state)
  return active === null ? [] : (splitFor(state, active)?.tabIds ?? [active])
}

/** A Today tab, and a split view of two tabs (pinned or not) used one after the other: the one used last is selected. */
function withSplit({ pinned, last, alone = false }: { pinned: boolean; last: 0 | 1; alone?: boolean }): { state: SidebarState; panes: [string, string] } {
  let state = createInitialState({ now: ++clock, newId: () => `id${++ids}` })
  const open = (url: string): string => {
    state = act(state, { type: 'tab/open', url })
    return activeOf(state)!
  }
  if (alone) state = { ...state, tabs: [] }
  else open('https://today.example/')
  const panes: [string, string] = [open('https://mail.example/'), open('https://contact.example/')]
  if (pinned) for (const id of panes) state = act(state, { type: 'tab/pin', id })
  state = act(state, { type: 'split/create', tabId: panes[0], withTabId: panes[1] })
  for (const id of [panes[1 - last]!, panes[last]!]) state = act(state, { type: 'tab/select', id })
  return { state, panes }
}

/** A click on the cross of the row: the state after each action it dispatches. */
function clickCross(state: SidebarState, panes: string[], detail = 1): Array<{ action: Action; state: SidebarState }> {
  const tabs = panes.map((id) => state.tabs.find((tab) => tab.id === id)!)
  const runtime: RuntimeState = { tabs: Object.fromEntries(panes.map((id) => [id, { loading: false, audible: false, muted: false, awake: true }])), canGoBack: false, canGoForward: false }
  const button = elementsOf(createElement(SplitRow, { tabs, anchor: panes[0]!, activeId: activeOf(state), runtime }), undefined, underUi).find((element) => element.type === 'button' && String(element.props['className']).includes('split-close'))
  expect(button, 'the row has a cross').toBeDefined()
  holder.dispatched.length = 0
  ;(button!.props['onClick'] as (event: { stopPropagation(): void; detail: number }) => void)({ stopPropagation: noop, detail })
  let current = state
  return (holder.dispatched as Action[]).map((action) => ({ action, state: (current = act(current, action)) }))
}

beforeEach(() => {
  vi.stubGlobal('window', { lucium: {} })
  setLanguage('fr')
})
afterEach(() => vi.unstubAllGlobals())

describe('the cross of a split view', () => {
  it.each([0, 1] as const)('closes both pinned tabs and leaves the view, whichever pane was used last (%i)', (last) => {
    const { state, panes } = withSplit({ pinned: true, last })
    expect(onScreen(state)).toEqual(panes)
    const steps = clickCross(state, panes)
    expect(steps.map((step) => step.action.type)).toEqual(['tab/close', 'tab/close'])
    // At no step is a pane of the view on screen: the window would load its page again.
    for (const step of steps) expect(onScreen(step.state).filter((id) => panes.includes(id))).toEqual([])
    const after = steps.at(-1)!.state
    expect(after.tabs.find((tab) => tab.id === activeOf(after))?.url).toBe('https://today.example/')
    // Pinned tabs are only closed: they stay, in their split view.
    expect(splitFor(after, panes[0])?.tabIds).toEqual(panes)
  })

  it('leaves nothing on screen when the space has no other tab', () => {
    const { state, panes } = withSplit({ pinned: true, last: 0, alone: true })
    expect(state.tabs).toHaveLength(2)
    expect(onScreen(clickCross(state, panes).at(-1)!.state)).toEqual([])
  })

  it('does nothing more on the second click of a double click, which would unpin the tabs', () => {
    const { state, panes } = withSplit({ pinned: true, last: 0 })
    expect(clickCross(state, panes, 2)).toEqual([])
  })

  it('archives both tabs of Today', () => {
    const { state, panes } = withSplit({ pinned: false, last: 1 })
    const after = clickCross(state, panes).at(-1)!.state
    expect(after.tabs.filter((tab) => panes.includes(tab.id))).toEqual([])
    expect(after.archive.map((entry) => entry.id).sort()).toEqual([...panes].sort())
  })
})

describe('⌘W on a pinned pane of a split view', () => {
  it('takes the view off the screen: the other pane, selected, would load the closed tab again', () => {
    const { state, panes } = withSplit({ pinned: true, last: 0 })
    expect(onScreen(act(state, { type: 'tab/close', id: panes[0] })).filter((id) => panes.includes(id))).toEqual([])
  })
})
