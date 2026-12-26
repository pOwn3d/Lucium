// Alt alone opens the menu of ☰ on Windows (alt-menu.ts): what is listened to, on which system, and what the window then does.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { Channel } from '@shared/ipc-channels'

const app = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => void>(), controlsOverlay: true }))

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { app: { on: (name: string, handler: (...args: unknown[]) => void) => void app.handlers.set(name, handler) }, Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
vi.mock('../platform', async (original) => ({ ...(await original<object>()), currentPlatform: () => ({ id: 'win32', facts: { controlsOverlay: app.controlsOverlay } }) }))

const { followAltMenu } = await import('./alt-menu')
const { setDrawnMenus } = await import('./drawn-menu')
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

beforeEach(() => {
  app.handlers.clear()
  app.controlsOverlay = true
  setDrawnMenus(null)
})

/** A web contents as `web-contents-created` hands it over. */
function contents() {
  const on = new Map<string, (...args: unknown[]) => void>()
  app.handlers.get('web-contents-created')!({}, { on: (name: string, handler: (...args: unknown[]) => void) => void on.set(name, handler) })
  const key = (type: string, name = 'Alt') => on.get('before-input-event')!({}, { type, key: name })
  const mouse = (type: string) => on.get('before-mouse-event')!({}, { type })
  return { key, mouse, tap: () => (key('keyDown'), key('keyUp')) }
}

describe('Alt on Windows', () => {
  it('opens the menu from any page or view, unless a click or leaving the window came in between', () => {
    const open = vi.fn()
    followAltMenu(open)
    const page = contents()
    page.tap()
    expect(open).toHaveBeenCalledTimes(1)
    page.key('keyDown')
    page.mouse('mouseDown')
    page.key('keyUp')
    page.key('keyDown')
    app.handlers.get('browser-window-blur')!()
    page.key('keyUp')
    expect(open).toHaveBeenCalledTimes(1)
    page.key('keyDown')
    page.mouse('mouseMove')
    page.key('keyUp')
    expect(open).toHaveBeenCalledTimes(2)
  })

  it('is left alone on the other systems', () => {
    app.controlsOverlay = false
    followAltMenu(vi.fn())
    expect(app.handlers.size).toBe(0)
  })
})

describe('the menu asked from the keyboard', () => {
  function windowWith(overlayRequest: unknown) {
    const send = vi.fn()
    const fake = fakeBrowser({ overlayRequest, win: { isDestroyed: () => false, webContents: { send } } })
    return { send, open: () => shell['openMenuByKey']!.call(fake.self) }
  }

  it('asks the interface to press its ☰', () => {
    const w = windowWith(null)
    w.open()
    expect(w.send).toHaveBeenCalledWith(Channel.openAppMenu)
  })

  it('closes a menu already open, and does nothing under a panel', () => {
    const close = vi.fn()
    setDrawnMenus({ isOpen: () => true, close } as never)
    const open = windowWith(null)
    open.open()
    expect(close).toHaveBeenCalledWith(true)
    setDrawnMenus(null)
    const panel = windowWith({ panel: 'commandbar' })
    panel.open()
    expect(open.send).not.toHaveBeenCalled()
    expect(panel.send).not.toHaveBeenCalled()
  })
})
