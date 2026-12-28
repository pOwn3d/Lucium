// The windows of their own main() makes at the start (shell/own-windows-wiring.ts), run over a stand-in of Electron (own-windows.test-support.ts): what they
// tell the engine and the browser as they are made. The windows themselves are checked in a running Electron (the engine checks of the windows).

import { describe, expect, it, vi } from 'vitest'
import { screenOf, withPanelSize } from '@shared/panel-scale'
import { SETTINGS_WINDOW_OPTIONS } from './settings-window'
import { displayOf, ownWindows, windowsWorld } from './own-windows.test-support'

vi.mock('electron', async () => (await import('./own-windows.test-support')).windowsElectron())

describe('the mini windows', () => {
  it('are what the « Ouvrir en mini-fenêtre » button of an error page opens: the opener main() gives the engine opens the address in one of them', async () => {
    const { engine, browser } = await ownWindows({ browserOwn: { openLittle: vi.fn() } })
    const opener = engine.calls.find((call) => call.name === 'setMiniWindowOpener')!.args[0] as (url: string, pageId: string) => void
    opener('https://absent.example/page', 'tab-3')
    expect(browser.self['openLittle']).toHaveBeenCalledExactlyOnceWith('https://absent.example/page', 'tab-3')
  })
})

describe('a window Chromium opened for a link to another site', () => {
  it('is handed on by the opener main() gives the browser to the mini window, which makes its page of it', async () => {
    const setLittleOpener = vi.fn()
    const { made } = await ownWindows({ browserOwn: { setLittleOpener } })
    const little = made['little'] as { openLink: (...args: unknown[]) => void }
    const openLink = vi.spyOn(little, 'openLink').mockImplementation(() => {})
    const opener = setLittleOpener.mock.calls[0]![0] as (...args: unknown[]) => void
    const origin = { spaceId: 'space' }
    const window = { taken: false }
    opener('https://absent.example/', origin, window)
    expect(openLink).toHaveBeenCalledExactlyOnceWith('https://absent.example/', origin, window)
  })
})

describe('the page of a crashed tab', () => {
  it('asks the browser for « Signaler un problème… » of the tab, through the opener main() gives the engine', async () => {
    const open = (): void => undefined
    const { engine, browser } = await ownWindows({ browserOwn: { problemReporter: vi.fn(() => open) } })
    const reporter = engine.calls.find((call) => call.name === 'setProblemReporter')!.args[0] as (pageId: string) => unknown
    expect(reporter('tab-3')).toBe(open)
    expect(browser.self['problemReporter']).toHaveBeenCalledExactlyOnceWith('tab-3')
  })
})

describe('the task manager from the page of a crashed tab', () => {
  it('is offered only where the browser says the window of the page has it (not in a guest window)', async () => {
    const { engine, browser } = await ownWindows({ browserOwn: { hasTaskManager: vi.fn((pageId: string) => pageId !== 'guest-tab') } })
    const opener = engine.calls.find((call) => call.name === 'setTaskManagerOpener')!.args[0] as (pageId: string) => (() => void) | undefined
    expect(opener('guest-tab')).toBeUndefined()
    expect(opener('tab-3')).toBeTypeOf('function')
    expect(browser.self['hasTaskManager']).toHaveBeenLastCalledWith('tab-3')
  })
})

describe('the windows of their own, and the size of the panels', () => {
  const ULTRAWIDE = displayOf('LG UltraWide', 3440, 1440)
  const sizes = withPanelSize({}, screenOf(ULTRAWIDE)!, 140, 1)
  /** The base size of each of the three, at 100 %. */
  const bases = [SETTINGS_WINDOW_OPTIONS, { width: 760, height: 480, minWidth: 720, minHeight: 300 }, { width: 340, height: 520 }]

  /** The windows of the application the user is in, on the ultrawide screen whose choice is 140 %; the three windows of their own are opened. */
  async function opened(focused: boolean) {
    windowsWorld.reset()
    windowsWorld.display = ULTRAWIDE
    windowsWorld.focused = focused ? { x: 100, y: 100, width: 1200, height: 800 } : null
    const harness = await ownWindows({ settings: { panelSizes: sizes } })
    const own = harness.made as unknown as { settings: { open(): void }; taskManager: { open(): void }; aboutWindow: { open(): void } }
    own.settings.open()
    own.taskManager.open()
    own.aboutWindow.open()
    return { harness, windows: [...windowsWorld.made] }
  }

  it('are made through the scaling, all three: Réglages, the task manager and À propos (the Extensions page is a tab, no window)', async () => {
    const { windows } = await opened(true)
    expect(windows).toHaveLength(3)
    for (const [at, base] of bases.entries()) {
      const win = windows[at]!
      // Made at the size the screen gives them (more than the fixed one), in the middle of its work area, and their page zoomed as much.
      expect(win.options['width'], `window ${at}`).toBeGreaterThan(base.width)
      expect(win.options['height'], `window ${at}`).toBeGreaterThan(base.height)
      expect(typeof win.options['x'], `window ${at}`).toBe('number')
      expect(win.webContents.zoom, `window ${at}`).toBeGreaterThan(1)
    }
  })

  it('open Réglages at 100 % on Automatique (manualOnly) while the task manager and À propos follow the size Automatique gives the screen', async () => {
    windowsWorld.reset()
    windowsWorld.display = ULTRAWIDE
    windowsWorld.focused = { x: 100, y: 100, width: 1200, height: 800 }
    const harness = await ownWindows({ settings: { panelSizes: {} } })
    const own = harness.made as unknown as { settings: { open(): void }; taskManager: { open(): void }; aboutWindow: { open(): void } }
    own.settings.open()
    own.taskManager.open()
    own.aboutWindow.open()
    const [settingsWin, taskWin, aboutWin] = windowsWorld.made
    expect(settingsWin!.webContents.zoom).toBe(1)
    expect(settingsWin!.options['width']).toBe(SETTINGS_WINDOW_OPTIONS.width)
    expect(taskWin!.webContents.zoom).toBeGreaterThan(1)
    expect(aboutWin!.webContents.zoom).toBeGreaterThan(1)
  })

  it('share one scaling, over the shared state and placed where the user works (the focused window): they follow a change of the choices, and a window opened with none in front goes by the primary screen', async () => {
    const { harness, windows } = await opened(true)
    const zoom = windows[0]!.webContents.zoom
    expect(zoom).toBeGreaterThan(1)
    // The choice is put back to Automatique: the three windows follow, through the one subscription to the shared state.
    harness.change({ panelSizes: {} })
    for (const win of windows) expect(win.webContents.zoom).toBeLessThan(zoom)
    // With no window of the application in front, a new one opens on the primary screen: nothing of the ultrawide's choice reaches it.
    windowsWorld.reset()
    const blind = await ownWindows({ settings: { panelSizes: sizes } })
    windowsWorld.display = ULTRAWIDE
    ;(blind.made as unknown as { aboutWindow: { open(): void } }).aboutWindow.open()
    expect(windowsWorld.made[0]!.webContents.zoom).toBeLessThan(zoom)
  })
})

describe('the call mini window and the floating video', () => {
  it('close one another before opening, so that one floating window is on screen at a time', async () => {
    const { browser } = await ownWindows()
    const given = (name: string) => browser.calls.find((call) => call.name === name)!.args[0] as { deps: Record<string, () => void>; release: () => void }
    const video = given('setFloatingVideo')
    const call = given('setCallWindow')
    const videoGone = vi.spyOn(video, 'release')
    const callGone = vi.spyOn(call, 'release')
    call.deps['beforeOpen']!()
    expect(videoGone).toHaveBeenCalledTimes(1)
    video.deps['beforeFloat']!()
    expect(callGone).toHaveBeenCalledTimes(1)
  })
})

describe('the keyboard of the call mini window', () => {
  it('is the layout the windows read, as it changes', async () => {
    const { browser } = await ownWindows()
    const { setKeyboardLayout } = await import('./keyboard-layout')
    const call = browser.calls.find((made) => made.name === 'setCallWindow')!.args[0] as { deps: { layout: () => ((code: string) => string | undefined) | undefined } }
    setKeyboardLayout({ Equal: '-' })
    expect(call.deps.layout()?.('Equal')).toBe('-')
  })
})
