// What the window does when the menu of ☰ is asked for from the keyboard (browser-layout.ts, `openMenuByKey`).

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { Channel } from '@shared/ipc-channels'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { setDrawnMenus } = await import('./drawn-menu')
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

beforeEach(() => setDrawnMenus(null))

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
