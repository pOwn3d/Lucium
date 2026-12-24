// The energy state is read only when a video may give way to its picture, and each window hears of a change. The real methods of the class Browser
// are run on a stand-in, with the watch played.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import { defaultSettings, type SidebarState } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))

const watch = vi.hoisted(() => ({ configure: vi.fn<(wanted: boolean) => void>(), subscribe: vi.fn<(listener: () => void) => () => void>() }))
vi.mock('./energy-watch', () => ({ energyWatch: () => watch }))

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)
const real = process.platform
afterEach(() => {
  Object.defineProperty(process, 'platform', { value: real })
  watch.configure.mockReset()
  watch.subscribe.mockReset()
})

function stateWith(saverStillVideo: boolean, video: boolean): SidebarState {
  const base = createInitialState({ now: 1, newId: () => 's' })
  return { ...base, settings: { ...defaultSettings(), saverStillVideo }, spaces: base.spaces.map((space) => (video ? { ...space, background: { type: 'video' as const, id: 'lucium-1', value: 'lucium-1', blur: 0, dim: 0 } } : space)) }
}

/** What the watch is told when a window brings itself up to date. */
function wanted(options: { platform?: NodeJS.Platform; setting?: boolean; video?: boolean; isPrivate?: boolean; isSecondary?: boolean } = {}): boolean[] {
  Object.defineProperty(process, 'platform', { value: options.platform ?? 'darwin' })
  watch.configure.mockReset()
  const state = stateWith(options.setting ?? true, options.video ?? true)
  const store = { get: () => state, root: () => store }
  const fake = fakeBrowser({ store, pages: new Map(), committed: new Set(), visible: new Set(), group: new Set(), runtime: { tabs: {} }, usedAt: new Map(), summaryTabs: new Set(), creating: new Set(), isPrivate: () => options.isPrivate === true, isSecondary: () => options.isSecondary === true, shownTabIds: () => [], tabsShownInGroup: () => [] })
  shell['sync']!.call(fake.self)
  return watch.configure.mock.calls.map(([value]) => value)
}

describe('the energy watch in the shell', () => {
  it('is wanted on macOS with the setting on and a video behind a space', () => {
    expect(wanted()).toEqual([true])
    expect(wanted({ setting: false })).toEqual([false])
    expect(wanted({ video: false })).toEqual([false])
    expect(wanted({ platform: 'win32' })).toEqual([false])
  })

  it('is asked of the main window only', () => {
    expect(wanted({ isPrivate: true })).toEqual([])
    expect(wanted({ isSecondary: true })).toEqual([])
  })

  it('publishes each change to every window, and lets go with it', () => {
    const unsubscribe = vi.fn()
    watch.subscribe.mockReturnValue(unsubscribe)
    const state = stateWith(true, true)
    const fake = fakeBrowser({ store: { get: () => state, subscribe: () => () => {} }, isPrivate: () => true, isSecondary: () => true, pages: new Map(), group: new Set() })
    shell['start']!.call(fake.self)
    watch.subscribe.mock.calls[0]![0]()
    expect(fake.names()).toContain('publish')
    unsubscribe.mockClear()
    try {
      shell['stop']!.call(fake.self)
    } catch {
      // The rest of the stop needs a whole window: the watch is let go of before it.
    }
    expect(unsubscribe).toHaveBeenCalledOnce()
  })
})
