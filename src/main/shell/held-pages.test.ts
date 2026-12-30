// The pages on screen wait for the user after an abnormal exit: a page that brings Lucium down is not loaded again before anything could be
// answered. The real methods of the class Browser on a stand-in; the lines of index.ts that ask for it: launch-wiring.test.ts.

import { describe, expect, it, vi } from 'vitest'
import type { SidebarState, TabItem } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  return new Proxy({} as Record<string, unknown>, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const { StateStore, WindowView } = await import('../store')
const { blankSelection, selectionOf } = await import('@shared/window-selection')
const shell = methodsOf(Browser.prototype)

const base = createInitialState({ now: 0, newId: () => 'space' })
const tab = (id: string, extra: Partial<TabItem> = {}): TabItem => ({ id, spaceId: 'space', url: `https://${id}.example/`, title: id, pinned: false, createdAt: 1, lastActiveAt: 1, ...extra })

function launch(over: Partial<SidebarState> = {}) {
  let state: SidebarState = { ...base, tabs: [tab('shown'), tab('pane'), tab('chat', { keepAwake: true }), tab('behind')], activeTabBySpace: { [base.activeSpaceId]: 'shown' }, ...over }
  for (const each of state.tabs) each.spaceId = base.activeSpaceId
  const woken: string[] = []
  const synced = vi.fn()
  const fields: Record<string, unknown> = {
    away: false,
    store: { get: () => state, root: () => ({ get: () => state }) },
    heldTabs: new Set<string>(),
    wakeOwed: false,
    visible: new Set<string>(),
    isTabLocked: () => false,
    pages: new Map(),
    sync: synced,
    wakeInBackground: (tabs: TabItem[]) => (woken.push(...tabs.map((each) => each.id)), tabs.map((each) => each.id))
  }
  const self = fakeBrowser(fields).self
  Object.assign(fields, { leader: self, group: new Set([self]) })
  for (const name of ['wakeAtLaunch', 'holdShownTabs', 'releaseHeld', 'visibleIds', 'forgetHeld']) fields[name] = shell[name]
  const call = (name: string, ...args: unknown[]) => shell[name]!.call(self, ...args)
  const close = (id: string): void => void (state = { ...state, tabs: state.tabs.filter((each) => each.id !== id) })
  return { call, close, woken, synced, fields }
}

describe('the pages held at a launch', () => {
  it('are not on screen for the engine, so no sync makes them; the tabs that wake with the application wait too', () => {
    const w = launch()
    expect(w.call('visibleIds')).toEqual(['shown'])
    w.call('holdShownTabs')
    expect(w.call('visibleIds')).toEqual([])
    expect(w.call('wakeAtLaunch')).toEqual([])
    expect(w.woken).toEqual([])
  })

  it('load once the sheet of the launch is left, and the tabs that waited with them wake, once', () => {
    const w = launch()
    w.call('holdShownTabs')
    w.call('wakeAtLaunch')
    w.call('releaseHeld')
    expect(w.call('visibleIds')).toEqual(['shown'])
    expect(w.synced).toHaveBeenCalledTimes(1)
    expect(w.woken).toEqual(['chat'])
    w.call('releaseHeld')
    expect(w.synced).toHaveBeenCalledTimes(1)
    expect(w.woken).toEqual(['chat'])
  })

  it('load by a click on their tab; both panes of a split view together', () => {
    const w = launch({ splits: [{ id: 'split', tabIds: ['shown', 'pane'], direction: 'row', sizes: [0.5, 0.5] }] as unknown as SidebarState['splits'] })
    w.call('holdShownTabs')
    expect([...(w.fields['heldTabs'] as Set<string>)]).toEqual(['shown', 'pane'])
    w.call('releaseHeld', 'shown')
    expect(w.call('visibleIds')).toEqual(['shown', 'pane'])
  })

  it('stay held when another tab is chosen, while the tabs that waited wake', () => {
    const w = launch()
    w.call('holdShownTabs')
    w.call('wakeAtLaunch')
    w.call('releaseHeld', 'behind')
    expect(w.call('visibleIds')).toEqual([])
    expect(w.synced).not.toHaveBeenCalled()
    expect(w.woken).toEqual(['chat'])
  })

  it('are never woken behind the back of the user by what is owed to the others', () => {
    const w = launch({ tabs: [tab('shown', { keepAwake: true }), tab('chat', { keepAwake: true })] })
    w.call('holdShownTabs')
    w.call('wakeAtLaunch')
    w.call('releaseHeld', 'other')
    expect(w.woken).toEqual(['chat'])
  })

  it('are forgotten with their tab: with the last one gone, the tabs that waited wake', async () => {
    const w = launch()
    w.call('holdShownTabs')
    w.call('wakeAtLaunch')
    w.call('forgetHeld')
    await Promise.resolve()
    expect(w.woken).toEqual([])
    w.close('shown')
    w.call('forgetHeld')
    await Promise.resolve()
    expect(w.woken).toEqual(['chat'])
  })

  // With windows of their own, the view of the first window lists its own tabs only: its first sync let the pages of the others go.
  it('stay held in every window when the first one, with tabs of its own, is drawn; one closed in another window is forgotten', () => {
    const spaceId = base.activeSpaceId
    const root = new StateStore({ ...base, settings: { ...base.settings, independentWindows: true }, tabs: [tab('one', { spaceId }), tab('two', { spaceId, windowKey: 'window-2' })], activeTabBySpace: { [spaceId]: 'one' } }, null)
    const siblings = new Set<InstanceType<typeof WindowView>>()
    const first = new WindowView(root, selectionOf(root.get()), siblings, true)
    const second = new WindowView(root, blankSelection(root.get(), spaceId), siblings, false, 'window-2')
    second.dispatch({ type: 'tab/select', id: 'two' })
    const heldTabs = new Set<string>()
    const leader = fakeBrowser({ store: first, heldTabs }).self
    leader['leader'] = leader
    shell['holdShownTabs']!.call(leader)
    shell['holdShownTabs']!.call(fakeBrowser({ store: second, leader }).self)
    expect(first.get().tabs.map((each) => each.id)).toEqual(['one'])
    shell['forgetHeld']!.call(leader)
    expect([...heldTabs]).toEqual(['one', 'two'])
    second.dispatch({ type: 'tab/archive', id: 'two' })
    shell['forgetHeld']!.call(leader)
    expect([...heldTabs]).toEqual(['one'])
  })

  it('hold nothing on a space without a tab on screen', () => {
    const w = launch({ activeTabBySpace: {} })
    w.call('holdShownTabs')
    expect(w.call('wakeAtLaunch')).toEqual(['chat'])
  })
})

describe('what lets a held page load', () => {
  it('is a click on its tab, ⌘R, and the sheet « Reprendre » once left', () => {
    const released = vi.fn()
    const state = { ...base, tabs: [tab('shown')], activeTabBySpace: { [base.activeSpaceId]: 'shown' } }
    const chosen = fakeBrowser({ store: { get: () => state }, releaseHeld: released, namesLockedTarget: () => false }).self
    shell['dispatchFromInterface']!.call(chosen, { type: 'tab/select', id: 'shown' })
    expect(released).toHaveBeenLastCalledWith('shown')
    released.mockClear()
    shell['nav']!.call(fakeBrowser({ store: { get: () => ({ ...state, tabs: state.tabs.map((each) => ({ ...each, spaceId: base.activeSpaceId })) }) }, releaseHeld: released, activePage: () => undefined }).self, 'reload')
    expect(released).toHaveBeenLastCalledWith('shown')
    released.mockClear()
    const closing = (panel: string) => shell['closeOverlay']!.call(fakeBrowser({ overlayRequest: { panel }, releaseHeld: released, permissionQueue: [], authQueue: [], certificateQueue: [], dialogQueue: [], reviewQueue: [], passphraseQueue: [] }).self)
    closing('notes')
    expect(released).not.toHaveBeenCalled()
    closing('restore')
    expect(released).toHaveBeenCalledExactlyOnceWith()
  })
})

describe('⌘R on the answer to a form', () => {
  const press = (kept: boolean, developer = false) => {
    const reload = vi.fn()
    const page = { tellFormKept: () => kept, reload, reloadIgnoringCache: reload }
    const { self } = fakeBrowser({ followPaneFocus: () => undefined, activePage: () => page, isDeveloperPage: () => developer })
    shell['nav']!.call(self, 'reload')
    return reload.mock.calls.length
  }

  it('reloads nothing once the page said the form is not sent again, in Developer Mode too, and any other page as before', () => {
    expect([press(true), press(true, true), press(false), press(false, true)]).toEqual([0, 0, 1, 1])
  })
})
