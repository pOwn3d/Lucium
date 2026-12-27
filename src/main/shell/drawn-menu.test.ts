// The menu of a page drawn by Lucium (drawn-menu.ts) with windows, views and an IPC that are stand-ins: the view laid last over the window and covering
// it, what it is sent, and every message of the view checked again before anything is done (its sender, its frame, the menu on screen, the entry, the
// lock). Nothing here opens a window.

import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import type { DrawnEntry } from '@shared/page-menu'

vi.mock('electron', () => ({ ipcMain: { on: vi.fn() } }))

const { DrawnMenus } = await import('./drawn-menu')
const { setLockService } = await import('../lock-service')

let contentsIds = 900

class FakeContents extends EventEmitter {
  readonly id = ++contentsIds
  readonly mainFrame = { top: true }
  destroyed = false
  zoom = 1
  send = vi.fn()
  focus = vi.fn()
  isDestroyed(): boolean {
    return this.destroyed
  }
  getZoomFactor(): number {
    return this.zoom
  }
}

class FakeWindow extends EventEmitter {
  destroyed = false
  contentView = { addChildView: vi.fn(), removeChildView: vi.fn() }
  isDestroyed(): boolean {
    return this.destroyed
  }
  getContentBounds(): { x: number; y: number; width: number; height: number } {
    return { x: 300, y: 200, width: 1200, height: 800 }
  }
}

const ENTRIES: DrawnEntry[] = [
  { id: 'e0', label: 'Copier' },
  { id: 'e1', label: 'Précédent', disabled: true },
  { id: 'e2', type: 'separator' },
  { id: 'e3', label: 'Résumer la page', submenu: [{ id: 'e4', label: 'Court' }] }
]

function setup() {
  const listeners = new Map<string, (event: unknown, raw: unknown) => void>()
  const ipc = { on: vi.fn((channel: string, handler: (event: unknown, raw: unknown) => void) => void listeners.set(channel, handler)) }
  const trusted = new Set<number>()
  const views: Array<{ webContents: FakeContents; setBounds: ReturnType<typeof vi.fn> }> = []
  const menus = new DrawnMenus({
    trusted,
    ipc: ipc as never,
    createView: () => {
      const view = { webContents: new FakeContents(), setBounds: vi.fn() }
      views.push(view)
      return view as never
    }
  })
  const menu = (entries: DrawnEntry[] = ENTRIES) => ({ entries, at: { x: 240, y: 120 }, label: 'Menu de la page', choose: vi.fn(), dismissed: vi.fn() })
  /** A message of the view's top frame (`from`: another web contents; `subframe`: one of its frames). */
  const message = (channel: string, raw: unknown, { from, subframe }: { from?: FakeContents; subframe?: boolean } = {}): void => {
    const sender = from ?? views[0]!.webContents
    listeners.get(channel)!({ sender, senderFrame: subframe ? { top: false } : sender.mainFrame }, raw)
  }
  /** The view has loaded its page: what waited for it is sent. */
  const loaded = (): void => void views[0]!.webContents.emit('did-finish-load')
  return { menus, menu, views, trusted, message, loaded }
}

afterEach(() => setLockService(null))

// The menu bar of the window keeps its title marked while its menu is open: every way out of the menu says so, once.
describe('whoever asked to know when the menu goes', () => {
  it('is told by a choice, a dismissal, a change of tab and a menu that takes its place', () => {
    const { menus, menu, message, loaded } = setup()
    const win = new FakeWindow()
    const open = () => {
      const shown = { ...menu(), closed: vi.fn() }
      menus.show(win as never, shown)
      return shown
    }
    const chosen = open()
    loaded()
    message(Channel.drawnMenuChoose, { token: 1, id: 'e0' })
    const dismissed = open()
    message(Channel.drawnMenuClose, { token: 2 })
    const left = open()
    menus.closeIn(win as never)
    const replaced = open()
    open()
    for (const shown of [chosen, dismissed, left, replaced]) expect(shown.closed).toHaveBeenCalledOnce()
  })
})

describe('the view of the menu', () => {
  it('is laid last over the window, covering all of it, takes the keyboard, and may call the IPC while it exists', () => {
    const { menus, menu, views, trusted, loaded } = setup()
    const win = new FakeWindow()
    expect(menus.show(win as never, menu())).toBe(true)
    const view = views[0]!
    expect(win.contentView.addChildView).toHaveBeenCalledWith(view)
    expect(view.setBounds).toHaveBeenCalledWith({ x: 0, y: 0, width: 1200, height: 800 })
    expect(view.webContents.focus).toHaveBeenCalled()
    expect(trusted.has(view.webContents.id)).toBe(true)
    // The first menu waits for the page of the view, then is sent.
    expect(view.webContents.send).not.toHaveBeenCalled()
    loaded()
    expect(view.webContents.send).toHaveBeenCalledWith(Channel.drawnMenuShow, { token: 1, entries: ENTRIES, x: 240, y: 120, label: 'Menu de la page' })
    view.webContents.destroyed = true
    view.webContents.emit('destroyed')
    expect(trusted.has(view.webContents.id)).toBe(false)
  })

  it('is made once: the next menu is sent at once, in the view’s own pixels when it is zoomed', () => {
    const { menus, menu, views, loaded } = setup()
    const win = new FakeWindow()
    menus.show(win as never, menu())
    loaded()
    views[0]!.webContents.zoom = 2
    menus.show(win as never, menu())
    expect(views).toHaveLength(1)
    expect(views[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.drawnMenuShow, expect.objectContaining({ token: 2, x: 120, y: 60 }))
  })

  it('gives the view the box of the page, in its own pixels', () => {
    const { menus, menu, views, loaded } = setup()
    const win = new FakeWindow()
    menus.show(win as never, menu())
    loaded()
    views[0]!.webContents.zoom = 2
    menus.show(win as never, { ...menu(), within: { left: 260, top: 80, right: 1200, bottom: 800 } })
    expect(views[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.drawnMenuShow, expect.objectContaining({ within: { left: 130, top: 40, right: 600, bottom: 400 } }))
  })

  it('tells the view that the menu goes above its button', () => {
    const { menus, menu, views, loaded } = setup()
    menus.show(new FakeWindow() as never, { ...menu(), at: { x: 24, y: 700, above: true } })
    loaded()
    expect(views[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.drawnMenuShow, expect.objectContaining({ above: true }))
  })

  it('draws nothing for a menu without entries: the engine shows the system’s', () => {
    const { menus, menu, views } = setup()
    expect(menus.show(new FakeWindow() as never, menu([]))).toBe(false)
    expect(views).toHaveLength(0)
  })
})

describe('an entry chosen in the view', () => {
  it('closes the menu and does the entry, once', () => {
    const { menus, menu, views, message, loaded } = setup()
    const win = new FakeWindow()
    const shown = menu()
    menus.show(win as never, shown)
    loaded()
    message(Channel.drawnMenuChoose, { token: 1, id: 'e0' })
    expect(shown.choose).toHaveBeenCalledOnce()
    expect(shown.choose).toHaveBeenCalledWith('e0')
    expect(shown.dismissed).not.toHaveBeenCalled()
    expect(win.contentView.removeChildView).toHaveBeenCalledWith(views[0])
    expect(views[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.drawnMenuShow, null)
    expect(menus.isOpen()).toBe(false)
    // Sent again, it finds no menu on screen.
    message(Channel.drawnMenuChoose, { token: 1, id: 'e0' })
    expect(shown.choose).toHaveBeenCalledOnce()
  })

  it('may be an entry of a submenu', () => {
    const { menus, menu, message } = setup()
    const shown = menu()
    menus.show(new FakeWindow() as never, shown)
    message(Channel.drawnMenuChoose, { token: 1, id: 'e4' })
    expect(shown.choose).toHaveBeenCalledWith('e4')
  })

  it.each([
    ['another menu', { token: 2, id: 'e0' }],
    ['an entry it does not have', { token: 1, id: 'e9' }],
    ['a greyed entry', { token: 1, id: 'e1' }],
    ['a separator', { token: 1, id: 'e2' }],
    ['an entry that only opens a submenu', { token: 1, id: 'e3' }],
    ['something that is no answer', 'e0']
  ])('is refused for %s, and the menu stays', (_what, raw) => {
    const { menus, menu, message } = setup()
    const shown = menu()
    menus.show(new FakeWindow() as never, shown)
    message(Channel.drawnMenuChoose, raw)
    expect(shown.choose).not.toHaveBeenCalled()
    expect(menus.isOpen()).toBe(true)
  })

  it('is refused from another surface, from a frame of the view, and while the application is locked', () => {
    const { menus, menu, message } = setup()
    const shown = menu()
    menus.show(new FakeWindow() as never, shown)
    message(Channel.drawnMenuChoose, { token: 1, id: 'e0' }, { from: new FakeContents() })
    message(Channel.drawnMenuChoose, { token: 1, id: 'e0' }, { subframe: true })
    setLockService({ isAppLocked: () => true } as never)
    message(Channel.drawnMenuChoose, { token: 1, id: 'e0' })
    expect(shown.choose).not.toHaveBeenCalled()
    expect(menus.isOpen()).toBe(true)
  })
})

describe('a menu that goes without a choice', () => {
  it('closes when the view asks for the menu on screen, and the page gets the keyboard back', () => {
    const { menus, menu, message } = setup()
    const shown = menu()
    menus.show(new FakeWindow() as never, shown)
    message(Channel.drawnMenuClose, 2)
    expect(menus.isOpen()).toBe(true)
    message(Channel.drawnMenuClose, 1)
    expect(menus.isOpen()).toBe(false)
    expect(shown.dismissed).toHaveBeenCalledOnce()
    expect(shown.choose).not.toHaveBeenCalled()
  })

  it.each(['blur', 'resize', 'move', 'closed'])('closes when the window emits %s, and stops listening to it', (name) => {
    const { menus, menu } = setup()
    const win = new FakeWindow()
    const shown = menu()
    menus.show(win as never, shown)
    win.emit(name)
    expect(menus.isOpen()).toBe(false)
    expect(shown.dismissed).toHaveBeenCalledOnce()
    expect(win.listenerCount('blur')).toBe(0)
  })

  it('gives way to the next menu, in this window or another one', () => {
    const { menus, menu, views } = setup()
    const first = new FakeWindow()
    const firstMenu = menu()
    menus.show(first as never, firstMenu)
    const second = new FakeWindow()
    menus.show(second as never, menu())
    expect(firstMenu.dismissed).toHaveBeenCalledOnce()
    expect(first.contentView.removeChildView).toHaveBeenCalledWith(views[0])
    expect(second.contentView.addChildView).toHaveBeenCalledWith(views[0])
    // The first window no longer closes the menu of the second.
    first.emit('blur')
    expect(menus.isOpen()).toBe(true)
  })
})

describe('a tab changed while the menu is open', () => {
  it('closes the menu of that window only, without giving the keyboard back to the tab the menu was for', () => {
    const { menus, menu, views, loaded } = setup()
    const win = new FakeWindow()
    const other = new FakeWindow()
    const shown = menu()
    menus.show(win as never, shown)
    loaded()
    menus.closeIn(other as never)
    expect(menus.isOpen()).toBe(true)
    menus.closeIn(win as never)
    expect(menus.isOpen()).toBe(false)
    expect(win.contentView.removeChildView).toHaveBeenCalledWith(views[0])
    expect(shown.dismissed).not.toHaveBeenCalled()
  })
})

describe('the density and shape told to the view (it reads no snapshot)', () => {
  it('sends them with the menu only when they are not the default', () => {
    const sent = (look: { density: 'standard' | 'airy'; shape: 'round' | 'sharp' }): unknown => {
      let contents: FakeContents | undefined
      const menus = new DrawnMenus({
        trusted: new Set<number>(),
        ipc: { on: vi.fn() } as never,
        look: () => look,
        createView: () => {
          contents = new FakeContents()
          return { webContents: contents, setBounds: vi.fn() } as never
        }
      })
      const spy = vi.fn()
      menus.show(new FakeWindow() as never, { entries: ENTRIES, at: { x: 1, y: 1 }, label: 'Menu', choose: vi.fn(), dismissed: vi.fn() })
      contents!.send = spy
      contents!.emit('did-finish-load')
      return spy.mock.calls[0]?.[1]
    }
    expect(sent({ density: 'airy', shape: 'sharp' })).toMatchObject({ density: 'airy', shape: 'sharp' })
    const plain = sent({ density: 'standard', shape: 'round' }) as Record<string, unknown>
    expect([plain['density'], plain['shape']]).toEqual([undefined, undefined])
  })
})
