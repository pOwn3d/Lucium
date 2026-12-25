// The buttons of the strip of a local site, at the door of the main process (channel `localSiteAction`): the interface sends a tab and a
// button, and neither is trusted. And the room the shell takes off the page for the strip.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import { setLanguage, t } from '@shared/i18n'
import { LOCAL_SITE_ACTIONS } from '@shared/local-site'
import { createInitialState, reduce } from '@shared/sidebar'
import type { RuntimeState, SidebarState } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { ipcHost, sendFrom } from './ipc-fake.test-support'
import { runLocalSiteAction, type LocalSiteHost } from './local-site-actions'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const { registerIpc } = await import('./ipc')
const { Browser } = await import('./browser')

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }

/** A window whose tab on screen is at `url`. */
function stateAt(url: string, settings: Partial<SidebarState['settings']> = {}): SidebarState {
  const state = reduce(createInitialState(ctx), { type: 'tab/open', url, background: false }, ctx)
  return { ...state, settings: { ...state.settings, localSiteStrip: true, ...settings } }
}
const shownTab = (state: SidebarState): string => state.activeTabBySpace[state.activeSpaceId]!

function host(state: SidebarState, locked = false, tabRuntime: Record<string, unknown> = {}) {
  const done: string[] = []
  const browser: LocalSiteHost = {
    snapshot: () => ({ state, runtime: { tabs: { [shownTab(state)]: tabRuntime }, canGoBack: false, canGoForward: false } as unknown as RuntimeState }),
    isTabLocked: () => locked,
    devTools: (request) => void done.push(`devTools ${request}`),
    hardReload: () => void done.push('hardReload'),
    clearSiteData: vi.fn(async () => void done.push('clearSiteData')),
    copyUrl: async (format, address) => void done.push(`copyUrl ${format} ${address}`),
    showToast: vi.fn((message: string) => void done.push(`toast ${message}`))
  }
  return { browser, done }
}

beforeEach(() => setLanguage('fr'))

describe('a button of the strip of a local site', () => {
  it('runs its own command on the tab the strip is under', () => {
    const state = stateAt('http://localhost:3000/')
    const { browser, done } = host(state)
    for (const action of LOCAL_SITE_ACTIONS) runLocalSiteAction(browser, shownTab(state), action)
    expect(done).toEqual(['devTools tools', 'hardReload', 'clearSiteData', 'copyUrl plain http://localhost:3000/'])
  })

  const refused = (state: SidebarState, tabId: unknown, locked = false, tabRuntime: Record<string, unknown> = {}) => {
    const { browser, done } = host(state, locked, tabRuntime)
    for (const action of LOCAL_SITE_ACTIONS) runLocalSiteAction(browser, tabId, action)
    return done
  }

  it('does nothing for a tab that is not the one on screen, so that no other profile is reached', () => {
    const first = stateAt('http://localhost:3000/')
    const before = shownTab(first)
    const state = reduce(first, { type: 'tab/open', url: 'http://localhost:4000/', background: false }, ctx)
    expect(shownTab(state)).not.toBe(before)
    expect(refused(state, before)).toEqual([])
    expect(refused(state, undefined)).toEqual([])
    expect(refused(state, { id: shownTab(state) })).toEqual([])
  })

  it('does nothing on a site that has no strip, with the strip switched off, or on a locked tab', () => {
    const away = stateAt('https://example.com/')
    expect(refused(away, shownTab(away))).toEqual([])
    const off = stateAt('http://localhost/', { localSiteStrip: false })
    expect(refused(off, shownTab(off))).toEqual([])
    const locked = stateAt('http://localhost/')
    expect(refused(locked, shownTab(locked), true)).toEqual([])
  })

  it('does nothing in a split view, which has no strip', () => {
    const one = stateAt('http://localhost:3000/')
    const two = reduce(one, { type: 'tab/open', url: 'http://localhost:4000/', background: false }, ctx)
    const split = reduce(two, { type: 'split/create', tabId: shownTab(one), withTabId: shownTab(two) }, ctx)
    expect(split.splits).toHaveLength(1)
    expect(refused(split, shownTab(split))).toEqual([])
  })

  it('does nothing while the video of the tab floats: its page is away', () => {
    const state = stateAt('http://localhost/')
    expect(refused(state, shownTab(state), false, { floating: true })).toEqual([])
  })

  it('does nothing while the tab is in the call mini window', () => {
    const state = stateAt('http://localhost/')
    expect(refused(state, shownTab(state), false, { callOut: { onTop: true } })).toEqual([])
  })

  it('copies the address as the strip writes it, without the password typed before the host', () => {
    const state = stateAt('http://admin:hunter2@localhost:3000/a?b=1')
    const { browser, done } = host(state)
    runLocalSiteAction(browser, shownTab(state), 'copy-address')
    expect(done).toEqual(['copyUrl plain http://localhost:3000/a?b=1'])
  })

  // Names the browser loads and the erasing of a site does not take: nothing is erased, and it is said, never a silent nothing.
  it.each(['http://my_app.test/', 'http://mon_projet.local:8000/', 'http://localhost./', 'http://shop.test./'])('says that the data of %s could not be erased', async (url) => {
    const state = stateAt(url)
    const erase = vi.fn(async () => [])
    const real = fakeBrowser({ store: { get: () => state }, pages: new Map([[shownTab(state), { reload: vi.fn() }]]), engineOf: () => ({ clearSiteData: erase }) })
    const { browser } = host(state)
    browser.clearSiteData = () => methodsOf(Browser.prototype)['clearSiteData']!.call(real.self) as Promise<void>
    const written = vi.spyOn(console, 'error').mockImplementation(() => {})
    runLocalSiteAction(browser, shownTab(state), 'clear-data')
    await vi.waitFor(() => expect(browser.showToast).toHaveBeenCalledWith(t('local-site.donnees-non-effacees')))
    expect(erase).not.toHaveBeenCalled()
    expect(written).toHaveBeenCalledWith('[local-site] cannot clear site data:', expect.any(Error))
    written.mockRestore()
  })

  it('erases the data of an ordinary local site, then reloads it', async () => {
    const state = stateAt('http://localhost:3000/')
    const erase = vi.fn(async () => [])
    const reload = vi.fn()
    const real = fakeBrowser({ store: { get: () => state }, pages: new Map([[shownTab(state), { reload }]]), engineOf: () => ({ clearSiteData: erase }) })
    await methodsOf(Browser.prototype)['clearSiteData']!.call(real.self)
    expect(erase).toHaveBeenCalledWith('default', expect.objectContaining({ host: 'localhost:3000' }))
    expect(reload).toHaveBeenCalledOnce()
  })

  it('writes the address it was given to the clipboard, not the tab’s', async () => {
    const state = stateAt('http://admin:hunter2@localhost:3000/')
    const self = fakeBrowser({ store: { get: () => state }, isTabLocked: () => false, copyable: (url: string) => url }).self
    await methodsOf(Browser.prototype)['copyUrl']!.call(self, 'plain', 'http://localhost:3000/')
    expect(ipcHost.clipboardText).toBe('http://localhost:3000/')
  })

  it('does nothing for a word that is not one of the four', () => {
    const state = stateAt('http://localhost/')
    const { browser, done } = host(state)
    for (const action of ['clear', '', 7, null]) runLocalSiteAction(browser, shownTab(state), action)
    expect(done).toEqual([])
  })

  it('says it and writes it down when the data could not be erased', async () => {
    const state = stateAt('http://localhost/')
    const { browser } = host(state)
    vi.mocked(browser.clearSiteData).mockRejectedValue(new Error('cookies (busy)'))
    const written = vi.spyOn(console, 'error').mockImplementation(() => {})
    runLocalSiteAction(browser, shownTab(state), 'clear-data')
    await vi.waitFor(() => expect(browser.showToast).toHaveBeenCalledWith(t('local-site.donnees-non-effacees')))
    expect(written).toHaveBeenCalledWith('[local-site] cannot clear site data:', expect.any(Error))
    written.mockRestore()
  })

  it('arrives by its channel from the interface only', () => {
    const state = stateAt('http://localhost/')
    const fake = fakeBrowser({ snapshot: () => ({ state, runtime: { tabs: {} } }), isTabLocked: () => false, isWindowLocked: () => false })
    registerIpc(fake.self as never, { get: () => state, subscribe: () => () => {} } as never, {} as never, new Set([1]))
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    sendFrom(99, Channel.localSiteAction, shownTab(state), 'reload')
    expect(fake.names()).not.toContain('hardReload')
    sendFrom(1, Channel.localSiteAction, shownTab(state), 'reload')
    expect(fake.names()).toContain('hardReload')
    warned.mockRestore()
  })
})

describe('the room of the page under the strip', () => {
  const stage = { x: 0, y: 40, width: 800, height: 600 }
  // No tab is in « Aperçu mobile » here (phone-preview-wiring.test.ts): the page keeps its whole room.
  const phoneRoom = (_tabId: string, room: unknown) => room
  const pageStage = (state: SidebarState, tabRuntime: Record<string, unknown> = {}) =>
    methodsOf(Browser.prototype)['pageStage']!.call(fakeBrowser({ store: { get: () => state }, runtime: { tabs: { [shownTab(state)]: tabRuntime } }, k: () => 1, phoneRoom }).self, stage) as { height: number }

  it('is shorter by the strip on a local site, and whole elsewhere or switched off', () => {
    // 600 less the 28 px strip of SPEC § 18.7 and its 6 px gap.
    expect(pageStage(stateAt('http://localhost:3000/')).height).toBe(566)
    expect(pageStage(stateAt('https://example.com/')).height).toBe(600)
    expect(pageStage(stateAt('http://localhost:3000/', { localSiteStrip: false })).height).toBe(600)
  })

  it('is whole while the page is away, in the floating video window or the call mini window', () => {
    const state = stateAt('http://localhost:3000/')
    expect(pageStage(state, { floating: true }).height).toBe(600)
    expect(pageStage(state, { callOut: { onTop: false } }).height).toBe(600)
  })

  it('is what a zone capture cuts: the strip is not part of the page', async () => {
    const state = stateAt('http://localhost:3000/')
    const capture = vi.fn(async () => Buffer.from('png'))
    const fake = fakeBrowser({
      store: { get: () => state },
      runtime: { tabs: {} },
      k: () => 1,
      stageRect: () => stage,
      fromCss: (rect: unknown) => rect,
      pages: new Map([[shownTab(state), { capture }]]),
      phoneRoom
    })
    fake.self['pageStage'] = methodsOf(Browser.prototype)['pageStage']
    fake.self['regionUnder'] = methodsOf(Browser.prototype)['regionUnder']
    await methodsOf(Browser.prototype)['captureRegion']!.call(fake.self, { x: 0, y: 40, width: 100, height: 600 })
    expect(capture).toHaveBeenCalledWith(false, { x: 0, y: 0, width: 100, height: 566 })
  })

  it('is whole in a split view, which has no strip', () => {
    const one = stateAt('http://localhost:3000/')
    const two = reduce(one, { type: 'tab/open', url: 'http://localhost:4000/', background: false }, ctx)
    const split = reduce(two, { type: 'split/create', tabId: shownTab(one), withTabId: shownTab(two) }, ctx)
    expect(split.splits).toHaveLength(1)
    expect(pageStage(split).height).toBe(600)
  })
})
