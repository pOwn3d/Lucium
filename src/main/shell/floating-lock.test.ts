// A lock and what floats of a tab: Lucium's floating video window and the call mini window show a live page above every other window, the lock screen
// included. What closes them is the lock dropping the pages it hides (Browser.onLockChange): the real method here, over the real FloatingVideo,
// CallWindow and ElectronPage (its loan ends when the page goes), with windows and web contents that are stand-ins. Nothing here opens a window.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { FakeWindow, makePage } from '../engine/electron-page.test-support'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', async () => (await import('../engine/electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))
vi.mock('../blocking', () => ({ blockingService: () => ({ status: () => 'off', subscribe: () => () => {} }) }))

const { Browser } = await import('./browser')
const { setLockService } = await import('../lock-service')
const { FloatingVideo } = await import('./floating-video')
const { CallWindow } = await import('./call-window')
const shell = methodsOf(Browser.prototype)

afterEach(() => {
  setLockService(null)
  vi.restoreAllMocks()
})

/** A window made for what floats, destroyed or not. */
function floatWindow() {
  const win = Object.assign(new FakeWindow(9), {
    webContents: { id: 900, isDestroyed: () => false, on: vi.fn(), send: vi.fn(), focus: vi.fn() },
    setAspectRatio: vi.fn(),
    setAlwaysOnTop: vi.fn(), setMinimumSize: vi.fn(), setMaximumSize: vi.fn(),
    setVisibleOnAllWorkspaces: vi.fn(),
    showInactive: vi.fn(),
    getContentBounds: () => ({ x: 0, y: 0, width: 480, height: 270 }),
    destroy: () => {
      win.destroyed = true
    }
  })
  return win
}

const ipc = { on: vi.fn() }
const workArea = () => ({ x: 0, y: 0, width: 1600, height: 1000 })

/** A window of the browser with the tab `tab-1` in the space `work`, its page out in the floating video window or in the call mini window. */
async function tabThatFloats(what: 'video' | 'call') {
  const floatWin = floatWindow()
  const { page } = await makePage({ lendHost: () => floatWin })
  vi.spyOn(page, 'findFloatingVideo').mockResolvedValue('page')
  vi.spyOn(page, 'stageFloatingVideo').mockResolvedValue({ staged: true, width: 1280, height: 720, live: false, protected: false })
  vi.spyOn(page, 'unstageFloatingVideo').mockResolvedValue(undefined)
  const command = vi.spyOn(page, 'floatingVideoCommand')
  const windows = new Map()
  const floating = new FloatingVideo({
    createWindow: () => floatWin as never,
    createBar: () => ({ webContents: { id: 901, isDestroyed: () => false, on: vi.fn(), once: vi.fn(), close: vi.fn() }, setBounds: vi.fn() }) as never,
    windows,
    trusted: new Set(),
    workArea,
    ipc
  })
  const call = new CallWindow({ createWindow: () => floatWin as never, windows, trusted: new Set(), workArea, ipc, platform: 'darwin', bindings: () => ({}), layout: () => undefined, beforeOpen: () => {} })
  const pages = new Map([['tab-1', page]])
  const own: Record<string, unknown> = {
    store: { get: () => ({ tabs: [{ id: 'tab-1', spaceId: 'work', url: 'https://site.example/' }], activeSpaceId: 'work', settings: {} }) },
    pages,
    runtime: { tabs: { 'tab-1': { loading: false, audible: true, muted: false, awake: true } } },
    floatingVideo: floating,
    callWindow: call,
    engine: { reconsiderTabCaptures: () => {} },
    fullscreenTab: null,
    privateLock: null,
    isWindowLocked: () => false,
    webPanel: null,
    thumbnailSource: null,
    overlayRequest: null,
    find: null,
    ownerOf: () => undefined,
    isPrivate: () => false
  }
  for (const name of ['isTabLocked', 'destroyPage', 'dropPageState', 'floatTabVideo']) own[name] = shell[name]
  const fake = fakeBrowser(own)
  own['leader'] = fake.self
  const owner = { showTab: vi.fn(), broughtBack: vi.fn(), tabMuted: () => false, setTabMuted: vi.fn(), floatingChanged: vi.fn(), callChanged: vi.fn(), siteOf: () => 'site.example', spaceOf: () => 'work', schemeOf: () => undefined, screenShared: () => false, sessionOf: () => undefined, control: vi.fn(), windowBounds: () => null, sidebarRight: () => false, pageOf: () => ({ title: '', audible: false, muted: false }), toggleMute: vi.fn(), offerSite: () => null, alwaysFloat: vi.fn() }
  if (what === 'video') expect(await floating.float(owner, 'tab-1', page)).toEqual({ ok: true })
  else expect(call.open(owner, 'tab-1', page)).toBe(true)
  return { fake, floating, call, floatWin, owner, command }
}

const lockOf = (appLocked: boolean, space: string | null): void =>
  setLockService({ isActive: () => true, isAppLocked: () => appLocked, isSpaceLocked: (id: string) => id === space, lockedSpaces: () => (space ? [space] : []), view: () => undefined } as never)

describe('what floats of a tab when a lock comes down', () => {
  for (const what of ['video', 'call'] as const) {
    for (const [name, appLocked, space] of [
      ['the application', true, null],
      ['its space', false, 'work']
    ] as const) {
      it(`closes the ${what === 'video' ? 'floating video' : 'call mini window'} when ${name} locks, and nothing brings it back while locked`, async () => {
        const { fake, floating, call, floatWin, owner, command } = await tabThatFloats(what)
        lockOf(appLocked, space)
        shell['onLockChange']!.call(fake.self)
        expect(floatWin.destroyed).toBe(true)
        expect(floating.floatingTab()).toBeNull()
        expect(call.tab()).toBeNull()
        // The lock is not a closing asked by the user: nothing is paused on the way, and no window of the browser is brought forward.
        expect(command).not.toHaveBeenCalled()
        expect(owner.showTab).not.toHaveBeenCalled()
        expect(await (shell['floatTabVideo']!.call(fake.self, 'tab-1') as Promise<boolean>)).toBe(false)
        expect(floating.floatingTab()).toBeNull()
      })
    }

    it(`leaves the ${what === 'video' ? 'floating video' : 'call mini window'} of a tab whose space is not the one that locks`, async () => {
      const { fake, floating, call, floatWin } = await tabThatFloats(what)
      lockOf(false, 'home')
      shell['onLockChange']!.call(fake.self)
      expect(floatWin.destroyed).toBe(false)
      expect(what === 'video' ? floating.floatingTab() : call.tab()).toBe('tab-1')
    })
  }
})
