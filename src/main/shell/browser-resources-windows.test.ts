// The task manager is opened by the first window. With windows of their own, the view of that window lists its own tabs only: what the task
// manager is told, and what its buttons do, must still cover the tabs of every window.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import { onlyTabsOf } from '@shared/window-tabs'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', async () => ({ ...(await import('./ipc-fake.test-support')).fakeElectron(), BrowserWindow: { fromWebContents: () => null } }))

const { BrowserResources } = await import('./browser-resources')
const { BrowserActions } = await import('./browser-actions')

const initial = createInitialState({ now: 0, newId: () => 'x' })
const space = initial.spaces[0]!.id
const tab = (id: string, extra: object = {}) => ({ id, spaceId: space, url: `https://${id}.example/`, title: `Titre ${id}`, pinned: false, createdAt: 1, lastActiveAt: 1, ...extra })
const shared = {
  ...initial,
  settings: { ...initial.settings, independentWindows: true },
  tabs: [tab('first'), tab('pinned', { pinned: true }), tab('second', { windowKey: 'window-2' }), tab('second-asleep', { windowKey: 'window-2' })]
}

const page = (pid: number, frames: number[] = []) => ({ processId: () => pid, frameProcessIds: () => frames })
const win = { isDestroyed: () => false }
const methods = methodsOf(BrowserResources.prototype)
const actions = methodsOf(BrowserActions.prototype)

function twoWindows() {
  const done: string[] = []
  const group = new Set<unknown>()
  const make = (key: string, pages: Map<string, unknown>) => {
    const store = { get: () => onlyTabsOf(shared, key), root: () => ({ get: () => shared }) }
    const browser = fakeBrowser({
      store,
      group,
      pages,
      win,
      engine: { popupProcesses: () => [] },
      namesLockedTarget: () => false,
      blankTabs: { applyFromInterface: (action: { type: string }) => done.push(`${key}:${action.type}`) },
      dispatchFromInterface: (action: unknown): void => void actions.dispatchFromInterface!.call(browser.self, action)
    })
    group.add(browser.self)
    return browser.self
  }
  const first = make('main', new Map([['first', page(11)]]))
  make('window-2', new Map([['second', page(12, [20])]]))
  return { first, done }
}

describe('the task manager with windows of their own', () => {
  it('names the page of a tab of the second window, with its space, its frames and no sleeping twin', () => {
    const { first } = twoWindows()
    expect([...(methods.pageProcesses!.call(first) as Map<number, string>)]).toEqual([[11, 'Titre first'], [12, 'Titre second']])
    expect((methods.pageTabs!.call(first) as Map<number, { tabId: string }>).get(12)?.tabId).toBe('second')
    expect((methods.sleepingTabs!.call(first) as Array<{ tabId: string }>).map((t) => t.tabId)).toEqual(['pinned', 'second-asleep'])
    // The same count as the statement: every open tab, once.
    expect((methods.pageTabs!.call(first) as Map<number, unknown>).size + (methods.sleepingTabs!.call(first) as unknown[]).length).toBe((methods.resourceTabCounts!.call(first) as { open: number }).open)
    expect((methods.rendererHosts!.call(first) as Map<number, unknown>).get(20)).toEqual([{ kind: 'subframe', tabId: 'second', tabName: 'Titre second' }])
  })

  it('acts itself on a tab it lists, a pinned one included', () => {
    const { first, done } = twoWindows()
    actions.dispatchFromInterface!.call(first, { type: 'tab/close', id: 'pinned' })
    expect(done).toEqual(['main:tab/close'])
  })

  it.each(['tab/close', 'tab/archive', 'tab/select'])('hands « %s » to the window that lists the tab', (type) => {
    const { first, done } = twoWindows()
    actions.dispatchFromInterface!.call(first, { type, id: 'second-asleep' })
    actions.dispatchFromInterface!.call(first, { type, id: 'first' })
    expect(done).toEqual([`window-2:${type}`, `main:${type}`])
  })
})
