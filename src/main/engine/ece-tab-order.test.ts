// The order of the sidebar as extensions read it (keepTabOrder), the steps of history that lead nowhere (answerHistorySteps) and the toolbar
// buttons switched off. The REAL electron-chrome-extensions runs on windows and tabs that are plain objects: there is no Electron process.

import { EventEmitter } from 'node:events'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { ElectronChromeExtensions } from 'electron-chrome-extensions'
import { ActiveTabGrants } from '@shared/extension-access'
import { answerHistorySteps, keepTabOrder, redrawActionsOnNavigation, restrictLibraryApis, type EceRouter, type LibraryGuard } from './ece-router'

vi.mock('electron', async () => (await import('../profile-made.test-support')).profileElectron())

const ME = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'

class FakeWindow extends EventEmitter {
  constructor(readonly id: number) {
    super()
  }
  isDestroyed = (): boolean => false
  isFocused = (): boolean => false
  getBounds = () => ({ x: 0, y: 0, width: 900, height: 700 })
  getPosition = (): number[] => [0, 0]
  getSize = (): number[] => [900, 700]
  isMaximized = (): boolean => false
  isMinimized = (): boolean => false
  isFullScreen = (): boolean => false
  isAlwaysOnTop = (): boolean => false
}

class FakeTab extends EventEmitter {
  favicon: string | undefined
  back = false
  readonly wentBack = vi.fn()
  readonly navigationHistory = { canGoBack: () => this.back, canGoForward: () => false, goBack: this.wentBack, goForward: vi.fn() }
  constructor(
    readonly id: number,
    readonly session: unknown
  ) {
    super()
  }
  isDestroyed = (): boolean => false
  isCurrentlyAudible = (): boolean => false
  isLoadingMainFrame = (): boolean => false
  getTitle = (): string => `Tab ${this.id}`
  getURL = (): string => `https://site-${this.id}.example/`
  getType = (): string => 'webview'
  audioMuted = false
}

let Library: new (options: Record<string, unknown>) => ElectronChromeExtensions
let next = 500

beforeAll(async () => {
  Library = (await import('../profile-made.test-support')).realLibrary()
})
afterAll(() => {
  delete (process.versions as Record<string, unknown>)['electron']
})

async function profile(guard: Partial<LibraryGuard> = {}) {
  const { libraryContents } = await import('../profile-made.test-support')
  const session = Object.assign(new EventEmitter(), {
    serviceWorkers: new EventEmitter(),
    protocol: { isProtocolHandled: () => false, handle() {} },
    getPreloads: () => [],
    setPreloads() {},
    getExtension: () => undefined,
    getAllExtensions: () => [],
    isPersistent: () => true,
    cookies: new EventEmitter()
  })
  const extensions = new Library({ license: 'GPL-3.0', session, createTab: async () => Promise.reject(new Error('unused')) })
  const router = (extensions as unknown as { ctx: { router: EceRouter } }).ctx.router
  const sent: Array<[string, ...unknown[]]> = []
  router.sendEvent = (_id, name, ...args) => void sent.push([name, ...args])
  const places = new Map<number, { order?: number; lastAccessed?: number }>()
  const order = keepTabOrder(extensions, router, (id) => places.get(id))
  answerHistorySteps(extensions, router)
  restrictLibraryApis(router, {
    grants: new ActiveTabGrants(),
    tabUrl: () => undefined,
    manifestOf: () => ({ permissions: ['tabs'] }),
    extensionIds: () => [ME],
    activated: () => {},
    fromInterface: () => true,
    ...guard
  })
  const window = new FakeWindow(21)
  const other = new FakeWindow(22)
  const tabs = new Map<number, FakeTab>()
  const open = (place: number, into: FakeWindow = window): number => {
    const tab = new FakeTab(next++, session)
    tabs.set(tab.id, tab)
    places.set(tab.id, { order: place, lastAccessed: 1000 + place })
    libraryContents.set(tab.id, tab as never)
    extensions.addTab(tab as never, into as never)
    return tab.id
  }
  const caller = { type: 'frame', extension: { id: ME, manifest: { permissions: ['tabs'] } }, sender: { getURL: () => `chrome-extension://${ME}/p.html`, senderFrame: { url: `chrome-extension://${ME}/p.html` }, session } }
  const call = async (name: string, ...args: unknown[]): Promise<unknown> => router.handlers.get(name)!.callback(caller as never, ...args)
  const query = async (info: object = {}) => (await call('tabs.query', info)) as Array<{ id: number; index: number; windowId: number; lastAccessed?: number }>
  const moved = () => sent.filter(([name]) => name === 'tabs.onMoved').map(([, id, info]) => [id, info])
  return { extensions, router, order, places, open, tabs, call, query, sent, moved, window, other }
}

describe('keepTabOrder', () => {
  it('numbers and lists the tabs as the sidebar does, window by window, whatever the order the pages were made in', async () => {
    const p = await profile()
    const last = p.open(30)
    const first = p.open(10)
    const alone = p.open(5, p.other)
    const middle = p.open(20)
    expect((await p.query()).map((t) => [t.id, t.windowId, t.index])).toEqual([[first, 21, 0], [middle, 21, 1], [last, 21, 2], [alone, 22, 0]])
    expect(await p.call('tabs.get', last)).toMatchObject({ index: 2, lastAccessed: 1030 })
    expect((await p.query({ index: 1 })).map((t) => t.id)).toEqual([middle])
    // A filter does not number the tabs again.
    expect((await p.query({ url: `https://site-${last}.example/*` })).map((t) => t.index)).toEqual([2])
  })

  it('tells tabs.onMoved for a reordered sidebar, not for a tab that opens, nor for one the sidebar forgets before its page goes', async () => {
    const p = await profile()
    const a = p.open(1)
    const b = p.open(2)
    const c = p.open(3)
    expect(p.moved()).toEqual([])
    p.places.set(c, { order: 0 })
    p.order.changed()
    expect(p.moved()).toEqual([[c, { windowId: 21, fromIndex: 2, toIndex: 0 }]])
    p.places.delete(a)
    p.order.changed()
    expect(p.moved()).toHaveLength(1)
    expect((await p.query()).map((t) => t.id)).toEqual([c, a, b])
  })

  it('tells tabs.onDetached and onAttached for a tab that goes to another window', async () => {
    const p = await profile()
    p.open(1)
    const b = p.open(2)
    p.open(1, p.other)
    p.sent.length = 0
    p.order.movedTo(p.tabs.get(b)!, p.other)
    expect(p.sent.filter(([name]) => /Attached|Detached/.test(name))).toEqual([
      ['tabs.onDetached', b, { oldWindowId: 21, oldPosition: 1 }],
      ['tabs.onAttached', b, { newWindowId: 22, newPosition: 1 }]
    ])
    expect(p.moved()).toEqual([])
  })
})

describe('the cost of the order', () => {
  it('reads the places once for a whole tabs.query, not once per tab', async () => {
    const p = await profile()
    for (let place = 0; place < 30; place++) p.open(place)
    await new Promise<void>((resolve) => setImmediate(resolve))
    const read = vi.spyOn(p.places, 'get')
    await p.query()
    // Twice per tab at most: its place and when it was last shown, besides one reading of all of them.
    expect(read.mock.calls.length).toBeLessThanOrEqual(30 * 3)
  })
})

describe('answerHistorySteps', () => {
  it('refuses a step that leads nowhere, and takes one that does', async () => {
    const p = await profile()
    const id = p.open(1)
    await expect(p.call('tabs.goBack', id)).rejects.toThrow('Cannot find a next page in history.')
    await expect(p.call('tabs.goForward', id)).rejects.toThrow('Cannot find a next page in history.')
    p.tabs.get(id)!.back = true
    await p.call('tabs.goBack', id)
    expect(p.tabs.get(id)!.wentBack).toHaveBeenCalledTimes(1)
  })
})

describe('a toolbar button switched off', () => {
  const click = { eventType: 'click', extensionId: ME, tabId: -1 }

  it('gives no tab, opens none and lends nothing on a click', async () => {
    const activated = vi.fn()
    const activeTabOfSender = vi.fn(async () => undefined)
    const p = await profile({ actionDisabled: () => true, activated, activeTabOfSender, shownTabOfSender: () => undefined })
    // A window that shows a tab, besides one that shows none.
    const q = await profile({ actionDisabled: () => true, activated, shownTabOfSender: () => 7 })
    await p.call('browserAction.activate', click)
    await q.call('browserAction.activate', click)
    expect(activated).not.toHaveBeenCalled()
    expect(activeTabOfSender).not.toHaveBeenCalled()
  })

  it('is marked in what the toolbar reads, and the toolbar is drawn again on a navigation', async () => {
    const p = await profile({ actionDisabled: (_id, tab) => tab === 7, shownTabOfSender: () => 7 })
    const action = (p.extensions as unknown as { api: { browserAction: { getAction(id: string): unknown; onUpdate(): void } } }).api.browserAction
    action.getAction(ME)
    const state = (await p.call('browserAction.getState')) as { actions: Array<{ id: string; disabled?: boolean }> }
    expect(state.actions.find((one) => one.id === ME)).toMatchObject({ disabled: true })
    const redraw = vi.spyOn(action, 'onUpdate')
    redrawActionsOnNavigation(p.extensions)
    const id = p.open(1)
    redraw.mockClear()
    p.tabs.get(id)!.emit('did-navigate')
    expect(redraw).toHaveBeenCalled()
  })
})
