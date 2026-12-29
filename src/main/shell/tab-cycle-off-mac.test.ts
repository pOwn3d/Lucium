// The window hands the keys of the ⌃Tab switcher to the shared rules with the system it runs on. The methods of the class Browser run on a
// stand-in (browser-fake.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@shared/model'
import type { PlatformId } from '@shared/platform'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const system = vi.hoisted(() => ({ id: 'win32' }))
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
vi.mock('../platform', async (original) => {
  const actual = await original<typeof import('../platform')>()
  return { ...actual, currentPlatform: () => actual.createPlatform(system.id as PlatformId) }
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

describe.each(['win32', 'linux'] as const)('the switcher of recent tabs of a window on %s', (id) => {
  it('starts on the shortcut recorded there, with Ctrl', () => {
    system.id = id
    const startCycle = vi.fn(() => true)
    const settings = { ...defaultSettings(), tabCycleRecent: true, keyBindings: { recentTab: 'CmdOrCtrl+Tab' } }
    const fake = fakeBrowser({ store: { get: () => ({ ...createInitialState({ now: 0, newId: () => 'x' }), settings }) }, cycle: null, overlayRequest: null, startCycle })
    const taken = shell['takeCycleKey']!.call(fake.self, { type: 'keyDown', code: 'Tab', key: 'Tab', meta: false, control: true, alt: false, shift: false, isAutoRepeat: false })
    expect(taken).toBe(true)
    expect(startCycle).toHaveBeenCalledWith(1, 'CmdOrCtrl+Tab')
  })

  it('keeps its panel while Ctrl is held', () => {
    system.id = id
    const state = createInitialState({ now: 0, newId: () => 'x' })
    const own: Record<string, unknown> = { store: { get: () => state }, group: new Set(), thumbnailSource: null, usedAt: new Map(), cycle: null, openOverlay: vi.fn(), currentPanel: () => 'tabcycle' }
    const dispatch = vi.fn()
    own['dispatch'] = dispatch
    const space = state.activeSpaceId
    const tab = (tabId: string) => ({ id: tabId, spaceId: space, url: `https://${tabId}.example`, title: tabId })
    own['store'] = { get: () => ({ ...state, tabs: [tab('a'), tab('b')], today: { [space]: ['a', 'b'] } }) }
    const fake = fakeBrowser(own)
    own['recentCards'] = () => shell['recentCards']!.call(fake.self)
    shell['startCycle']!.call(fake.self, 1, 'CmdOrCtrl+Tab')
    // The panel lasts as long as these are held: the Command key does not exist here.
    expect(own['cycle']).toMatchObject({ hold: ['control'] })
  })
})
