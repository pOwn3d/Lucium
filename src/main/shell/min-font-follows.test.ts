// The shell gives the engine the smallest text size of the settings at launch and at each change of settings, in the main window (run on the real methods).
import { describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)
const settings = { ...defaultSettings(), minimumFontSize: 14 }
const state = { settings, spaces: [], tabs: [], profiles: [] }
const store = { get: () => state, root: () => store, dispatch: () => {}, subscribe: () => () => {} }

describe('the minimum font size in the shell', () => {
  it('is handed to the engine, by the main window for a secondary one', () => {
    const main = fakeBrowser({ store, isSecondary: () => false })
    shell['configureMinimumFontSize']!.call(main.self)
    expect(main.calls).toContainEqual({ name: 'engine.setMinimumFontSize', args: [14] })
    const leader = { configureMinimumFontSize: vi.fn() }
    const secondary = fakeBrowser({ store, isSecondary: () => true, leader })
    shell['configureMinimumFontSize']!.call(secondary.self)
    expect(leader.configureMinimumFontSize).toHaveBeenCalledOnce()
    expect(secondary.names()).not.toContain('engine.setMinimumFontSize')
  })

  it('follows each change of settings', () => {
    const fake = fakeBrowser({ store, isPrivate: () => false, namesLockedTarget: () => false, pages: new Map() })
    shell['dispatch']!.call(fake.self, { type: 'settings/update', patch: { minimumFontSize: 14 } })
    expect(fake.names()).toContain('configureMinimumFontSize')
  })

  it('is set at the start of a window', () => {
    const fake = fakeBrowser({ store, isPrivate: () => true, isSecondary: () => true, pages: new Map(), group: new Set() })
    shell['start']!.call(fake.self)
    expect(fake.names()).toContain('configureMinimumFontSize')
  })
})
