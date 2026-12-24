// Linux draws the menu bar inside the window, and a bar that was given a menu in another language kept both sets of words painted one over the
// other: the bar is taken off before the new menu goes in. The real `installAppMenus`, over a fake Electron that records what it is asked.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import { selectionOf } from '@shared/window-selection'
import type { PlatformId } from '@shared/platform'

const fake = vi.hoisted(() => ({ platform: 'linux', calls: [] as string[], windows: [] as { name: string; autoHide: boolean; visible: boolean }[] }))

vi.mock('electron', async () => {
  const base = (await import('./ipc-fake.test-support')).fakeElectron() as Record<string, unknown>
  const windows = (): unknown[] =>
    fake.windows.map((win) => ({
      isMenuBarVisible: () => win.visible,
      isMenuBarAutoHide: () => win.autoHide,
      removeMenu: () => fake.calls.push(`remove:${win.name}`),
      setMenuBarVisibility: (visible: boolean) => fake.calls.push(`bar:${win.name}:${visible}`)
    }))
  const own: Record<string, unknown> = {
    Menu: {
      buildFromTemplate: (template: unknown) => template,
      setApplicationMenu: (menu: unknown) => fake.calls.push(menu === null ? 'remove' : 'install')
    },
    BrowserWindow: { getAllWindows: windows, getFocusedWindow: () => null },
    app: { dock: undefined, getLocale: () => 'en-US', getVersion: () => '0.3.0', getName: () => 'Lucium', getPath: () => '/tmp/lucium-test', isDefaultProtocolClient: () => false, isPackaged: false, setAboutPanelOptions: () => {} }
  }
  return new Proxy(own, { has: (target, prop) => prop in target || prop in base, get: (target, prop: string) => (prop in target ? target[prop] : base[prop]) })
})
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
vi.mock('../platform', async (original) => {
  const real = await original<typeof import('../platform')>()
  return { ...real, currentPlatform: () => real.createPlatform(fake.platform as PlatformId) }
})

const { installAppMenus } = await import('./app-menu-wiring')
const { StateStore, WindowView } = await import('../store')

function application() {
  let counter = 0
  const view = new WindowView(new StateStore(createInitialState({ now: 0, newId: () => `id${++counter}` }), null), selectionOf(createInitialState({ now: 0, newId: () => 'x' })), new Set(), true)
  const facts = { canGoBack: false, canGoForward: false, loading: false, finding: false, sound: 'silent' as const }
  const browser = new Proxy({ menuFacts: () => ({ ...facts }) } as Record<string, unknown>, { get: (target, prop: string) => (prop in target ? target[prop] : () => false) })
  const target = { id: 'main', kind: 'main', win: { isDestroyed: () => false, isAlwaysOnTop: () => false }, store: view, browser }
  const windowManager = { focused: () => target, isMainAway: () => false, namesKey: () => '', closedRevision: () => 0, reopenableClosed: () => [], canReopenClosed: () => false, reopenClosed: () => null, entries: () => [], onChange: () => () => {} }
  const lock = { isAppLocked: () => false, isActive: () => false, lockedSpaces: () => [] as string[], view: () => ({ active: false, appLocked: false, lockedSpaces: [], guardedSpaces: [], touchId: false, retryInMs: 0 }), lockNow: () => {} }
  const little = { count: () => 0, onCountChange: () => {}, showAll: () => {}, closeAll: () => {} }
  const engine = { listExtensions: () => [], onExtensionsChanged: () => {}, info: () => ({ name: 'Electron', version: '45', chromium: '150' }) }
  const { refreshMenu } = installAppMenus({ engine, lock, little, windowManager, store: view, browser, annotateShare: null, pageAnnotate: null, aboutWindow: { open: () => {} }, taskManager: { open: () => {} }, closedWindows: () => [], sessionStart: 0 } as never)
  const toFrench = (): void => {
    fake.calls = []
    view.dispatch({ type: 'settings/update', patch: { interfaceTranslated: false } })
  }
  view.dispatch({ type: 'settings/update', patch: { interfaceTranslated: true, language: 'en' } })
  refreshMenu()
  return { view, facts, refreshMenu, toFrench }
}

beforeEach(() => {
  fake.platform = 'linux'
  fake.calls = []
  fake.windows = [{ name: 'main', autoHide: true, visible: false }]
})

describe('the menu bar when the language changes while Lucium runs', () => {
  it('is taken off before the menu in the new language goes in, on Linux', () => {
    application().toFrench()
    expect(fake.calls).toEqual(['remove:main', 'install'])
  })

  it('is taken off a window that shows it', () => {
    fake.windows = [{ name: 'shown', autoHide: false, visible: true }]
    application().toFrench()
    expect(fake.calls).toEqual(['remove:shown', 'install'])
  })

  // A new bar on a window sized by its content (Settings, About) makes the window and its smallest size taller by one bar, at every change.
  it('is left alone in a window that hid it for good', () => {
    fake.windows.push({ name: 'settings', autoHide: false, visible: false })
    application().toFrench()
    expect(fake.calls).toEqual(['remove:main', 'install'])
  })

  it('is left in place when the menu changes and the language does not', () => {
    const app = application()
    fake.calls = []
    app.facts.loading = true
    app.refreshMenu()
    expect(fake.calls).toEqual(['install'])
  })

  it.each(['darwin', 'win32'])('is left in place on %s', (platform) => {
    fake.platform = platform
    application().toFrench()
    expect(fake.calls).toEqual(['install'])
  })
})
