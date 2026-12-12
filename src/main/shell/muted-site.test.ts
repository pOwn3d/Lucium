// The sound of a site, in the shell: what a page does when it is made, goes to another address, is muted by hand, or when the list changes. The real
// methods of the class Browser on a stand-in, over the real reducer; the page only records what it is told.

import { describe, expect, it, vi } from 'vitest'
import type { SidebarState, TabRuntime } from '@shared/model'
import { createInitialState, reduce, type Action, type Ctx } from '@shared/sidebar'
import { fakeBrowser, methodsOf, type FakeBrowser } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function window_(url = 'https://a.example/') {
  let n = 0
  const ctx: Ctx = { now: 1, newId: () => `tab-${++n}` }
  let state: SidebarState = reduce(createInitialState(ctx), { type: 'tab/open', url }, ctx)
  const id = state.tabs[0]!.id
  const setMuted = vi.fn()
  const fake: FakeBrowser = fakeBrowser({
    store: { get: () => state, root: () => ({ get: () => state }), dispatch: (action: Action) => void (state = reduce(state, action, ctx)) },
    isPrivate: () => false,
    closedHistoryCtx: () => ctx,
    pages: new Map([[id, { setMuted }]]),
    siteMute: new Map(),
    runtime: { tabs: { [id]: { loading: false, audible: false, muted: false, awake: true } }, canGoBack: false, canGoForward: false }
  })
  const self = fake.self
  for (const name of ['applySiteMute', 'applySiteMutes', 'toggleMute', 'markCaptured', 'dispatch']) self[name] = (...args: unknown[]) => shell[name]!.apply(self, args)
  const call = (name: string, ...args: unknown[]) => (self[name] as (...a: unknown[]) => unknown)(...args)
  self['group'] = new Set([self])
  return {
    id,
    setMuted,
    call,
    entry: () => (self['runtime'] as { tabs: Record<string, TabRuntime> }).tabs[id]!,
    mute: (site: string, muted: boolean) => call('dispatch', { type: 'mute/site', site, muted })
  }
}

describe('the sound of a site', () => {
  it('is cut in the open tab of the site as soon as the box is checked, and given back when it is unchecked', () => {
    const w = window_()
    w.mute('a.example', true)
    expect(w.setMuted.mock.calls).toEqual([[true]])
    expect(w.entry().muted).toBe(true)
    w.mute('a.example', false)
    expect(w.setMuted.mock.calls).toEqual([[true], [false]])
    expect(w.entry().muted).toBe(false)
  })

  it('leaves a tab of another site alone', () => {
    const w = window_('https://b.example/')
    w.mute('a.example', true)
    expect(w.setMuted).not.toHaveBeenCalled()
  })

  it('keeps a tab the person unmuted as it is while it stays on the site', () => {
    const w = window_()
    w.mute('a.example', true)
    w.call('toggleMute', w.id)
    w.call('applySiteMute', w.id, 'https://a.example/next')
    expect(w.entry().muted).toBe(false)
  })

  it('does not give back, on leaving the site, a sound the person cut again', () => {
    const w = window_()
    w.mute('a.example', true)
    w.call('toggleMute', w.id)
    w.call('toggleMute', w.id)
    w.call('applySiteMute', w.id, 'https://b.example/')
    expect(w.entry().muted).toBe(true)
  })

  it('waits for the end of a capture of the sound, which holds the page silent itself', () => {
    const w = window_()
    w.call('markCaptured', w.id, 'Recorder')
    w.mute('a.example', true)
    expect(w.setMuted).not.toHaveBeenCalled()
    w.call('markCaptured', w.id, undefined, false)
    expect(w.setMuted.mock.calls).toEqual([[true]])
  })
})

describe('a page that goes to another address', () => {
  const navigate = (from: string, to: string) => {
    let n = 0
    const ctx: Ctx = { now: 1, newId: () => `tab-${++n}` }
    let state: SidebarState = reduce(createInitialState(ctx), { type: 'tab/open', url: from }, ctx)
    const id = state.tabs[0]!.id
    const applySiteMute = vi.fn()
    const fake = fakeBrowser({
      store: { get: () => state, dispatch: (action: Action) => void (state = reduce(state, action, ctx)) },
      isPrivate: () => false,
      runtime: { tabs: {}, canGoBack: false, canGoForward: false },
      committed: new Set<string>(),
      blankTabs: { addressCommitted: () => undefined },
      visible: new Set<string>(),
      pages: new Map(),
      autoplayRebuildWanted: () => false,
      applySiteMute
    })
    shell['handlePageUpdate']!.call(fake.self, id, { url: to })
    return { id, applySiteMute }
  }

  it('is looked at again with the address it committed', () => {
    const { id, applySiteMute } = navigate('https://a.example/', 'https://b.example/')
    expect(applySiteMute.mock.calls).toEqual([[id, 'https://b.example/']])
  })

  it('is not for an error page, which is no address', () => {
    expect(navigate('https://a.example/', 'chrome-error://chromewebdata/').applySiteMute).not.toHaveBeenCalled()
  })
})

describe('a private window', () => {
  it('applies the change of the main window’s list to its own pages', () => {
    const settings = createInitialState({ now: 1, newId: () => 'x' }).settings
    let state = { settings }
    const applySiteMutes = vi.fn()
    const fake = fakeBrowser({
      options: {},
      store: { get: () => state, dispatch: (action: { patch: object }) => void (state = { settings: { ...state.settings, ...action.patch } }) },
      applySiteMutes
    })
    shell['inheritSettings']!.call(fake.self, { ...settings, siteMuted: ['a.example'] })
    expect(applySiteMutes).toHaveBeenCalledTimes(1)
  })
})

describe('a new page of a muted site', () => {
  // The real creation, end and adoption of a page, on two windows that share the state; the engine hands out pages that write down what they are told.
  function windows(url: string) {
    let n = 0
    const ctx: Ctx = { now: 1, newId: () => `tab-${++n}` }
    let state: SidebarState = reduce(createInitialState(ctx), { type: 'tab/open', url }, ctx)
    state = reduce(state, { type: 'mute/site', site: 'a.example', muted: true }, ctx)
    const tab = state.tabs[0]!
    const log: string[] = []
    const engine = {
      createPage: () => ({ setMuted: (muted: boolean) => void log.push(`muted ${muted}`), loadURL: (to: string) => void log.push(`load ${to}`), destroy: () => undefined, watchKeys: () => undefined, moveToWindow: () => true, navigationEntries: () => ({ entries: [], index: 0 }) })
    }
    const window = () => {
      const fake: FakeBrowser = fakeBrowser({
        engine,
        options: { windowId: 'w' },
        store: { get: () => state, root: () => ({ get: () => state }) },
        isPrivate: () => false,
        containerKeyOf: () => '',
        sessionKeyOf: () => 'default',
        opening: null,
        leader: { slept: { take: () => undefined, keep: () => undefined }, releasePrivateContext: () => undefined },
        reopened: { take: () => undefined },
        pageEvents: () => ({}),
        pages: new Map(),
        siteMute: new Map(),
        creating: new Set(),
        privatePages: new Set(),
        committed: new Set(),
        frozen: new Set(),
        autoFrozen: new Set(),
        colorUnread: new Set(),
        visible: new Set(),
        mediaPlayers: [],
        ...Object.fromEntries(['pageContainer', 'pageSession', 'pageAutoplay', 'autoplayRebuiltAt', 'volatileZoom', 'idleSince', 'carriedHistory', 'loadEnds', 'mediaDue'].map((name) => [name, new Map()])),
        runtime: { tabs: {}, canGoBack: false, canGoForward: false }
      })
      for (const name of ['ensurePage', 'destroyPage', 'dropPageState', 'adoptPage', 'applySiteMute']) fake.self[name] = (...args: unknown[]) => shell[name]!.apply(fake.self, args)
      const call = (name: string, ...args: unknown[]) => (fake.self[name] as (...a: unknown[]) => unknown)(...args)
      return { self: fake.self, call, muted: () => (fake.self['runtime'] as { tabs: Record<string, TabRuntime> }).tabs[tab.id]?.muted }
    }
    return { tab, log, window }
  }

  it('is muted before it loads anything', () => {
    const w = windows('https://a.example/')
    const one = w.window()
    one.call('ensurePage', w.tab)
    expect(w.log).toEqual(['muted true', 'load https://a.example/'])
    expect(one.muted()).toBe(true)
  })

  it('is left with its sound for another site', () => {
    const w = windows('https://b.example/')
    w.window().call('ensurePage', w.tab)
    expect(w.log).toEqual(['load https://b.example/'])
  })

  it('is muted again when the tab wakes up, the old page forgotten', () => {
    const w = windows('https://a.example/')
    const one = w.window()
    one.call('ensurePage', w.tab)
    one.call('destroyPage', w.tab.id, true)
    one.call('ensurePage', w.tab)
    expect(w.log.filter((line) => line === 'muted true')).toHaveLength(2)
  })

  it('keeps what the list did to it when it goes to another window, so that leaving the site there gives its sound back', () => {
    const w = windows('https://a.example/')
    const one = w.window()
    const two = w.window()
    one.call('ensurePage', w.tab)
    expect(two.call('adoptPage', one.self, w.tab.id)).toBe(true)
    two.call('applySiteMute', w.tab.id, 'https://b.example/')
    expect(two.muted()).toBe(false)
  })
})
