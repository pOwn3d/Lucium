// The menu of a page drawn by Lucium (docs/refonte/SPEC.md § 4.5 and § 18.8): a view of the interface of its own, transparent, laid last on the window
// (above the pages, which are views over the window's interface) and covering it while the menu is open, so that a click beside the menu closes it.
// The engine builds the entries and keeps their actions (engine/electron-page.ts); the view only draws them (renderer/drawn-menu.tsx) and answers
// with an id, which is checked here against the menu on screen before anything is done. One menu at a time, for every window.

import { ipcMain, type BrowserWindow, type IpcMainEvent, type WebContentsView } from 'electron'
import { Channel } from '@shared/ipc'
import { choosableIds, isMenuClose, parseMenuChoice, type DrawnMenuMessage, type OpenMenu } from '@shared/page-menu'
import { isMainFrameSender } from '@shared/surface-guard'
import { shutByLock } from './lock-gate'
import { DENSITY_DEFAULT, SHAPE_DEFAULT, type Density, type Shape } from '@shared/density'
import type { DrawnPageMenu } from '../engine/types'

export interface DrawnMenuDeps {
  /** Makes the view of the menu (transparent, the interface's preload) and loads it. */
  createView(): WebContentsView
  /** Webcontents allowed to call the privileged IPC: the view is one while it exists. */
  trusted: Set<number>
  /** The density and shape chosen, for a view that reads no snapshot; nothing for the defaults. */
  look?(): { density: Density; shape: Shape }
  /** Where the view's messages are listened to (Electron's ipcMain; a test gives its own). */
  ipc?: { on(channel: string, listener: (event: IpcMainEvent, ...args: unknown[]) => void): unknown }
}

interface Shown extends OpenMenu {
  win: BrowserWindow
  menu: DrawnPageMenu
  /** Stops listening to the window. */
  unwatch(): void
}

/** The window events that close the menu: it is drawn for the window as it was. */
const CLOSING_EVENTS = ['blur', 'resize', 'move', 'enter-full-screen', 'leave-full-screen', 'closed'] as const

export class DrawnMenus {
  private view: WebContentsView | null = null
  private loaded = false
  /** The message waiting for the view to load (the first menu after it was made). */
  private pending: DrawnMenuMessage | null = null
  private shown: Shown | null = null
  private counter = 0

  constructor(private readonly deps: DrawnMenuDeps) {
    const ipc = deps.ipc ?? ipcMain
    ipc.on(Channel.drawnMenuChoose, (event, raw) => {
      if (!this.fromView(event, Channel.drawnMenuChoose)) return
      const shown = this.shown
      const id = parseMenuChoice(raw, shown)
      if (!shown || id === null) return console.warn('[menu] ignored a choice that is not an entry of the menu on screen')
      this.close(false)
      try {
        shown.menu.choose(id)
      } catch (error) {
        console.error(`[menu] the entry ${id} of the menu could not be done:`, error instanceof Error ? error.message : String(error))
      }
    })
    ipc.on(Channel.drawnMenuClose, (event, raw) => {
      if (!this.fromView(event, Channel.drawnMenuClose)) return
      if (!isMenuClose(raw, this.shown)) return console.warn('[menu] ignored the closing of a menu that is not on screen')
      this.close(true)
    })
  }

  /** Whether the message comes from the top frame of the view of the menu, while the application is not locked. */
  private fromView(event: IpcMainEvent, channel: string): boolean {
    if (!isMainFrameSender(event)) {
      console.warn(`[menu] ignored ${channel} from a subframe`)
      return false
    }
    if (shutByLock(channel)) return false
    if (!this.view || this.view.webContents.isDestroyed() || this.view.webContents.id !== event.sender.id) {
      console.warn(`[menu] ignored ${channel} from another surface than the view of the menu`)
      return false
    }
    return true
  }

  /** Whether a menu is on screen (the engine test reads it). */
  isOpen(): boolean {
    return this.shown !== null
  }

  /** Shows `menu` over `win`; a menu already open goes first, as dismissed. Answers false when it cannot be drawn (the engine then shows the system's). */
  show(win: BrowserWindow, menu: DrawnPageMenu): boolean {
    if (win.isDestroyed() || menu.entries.length === 0) return false
    if (this.shown) this.close(true)
    const view = this.viewFor()
    const { width, height } = win.getContentBounds()
    view.setBounds({ x: 0, y: 0, width, height })
    // Added again, it goes on top of every view of the window, the pages included.
    win.contentView.addChildView(view)
    const token = ++this.counter
    const close = (): void => {
      if (this.shown?.token === token) this.close(true)
    }
    for (const name of CLOSING_EVENTS) win.on(name as 'blur', close)
    const unwatch = (): void => {
      if (win.isDestroyed()) return
      for (const name of CLOSING_EVENTS) win.off(name as 'blur', close)
    }
    this.shown = { token, ids: choosableIds(menu.entries), win, menu, unwatch }
    // The view may be zoomed with the interface: the place of the pointer is given in its own CSS pixels.
    const zoom = view.webContents.getZoomFactor() || 1
    const box = menu.within
    const within = box ? { within: { left: box.left / zoom, top: box.top / zoom, right: box.right / zoom, bottom: box.bottom / zoom } } : {}
    this.send({ ...this.chosenLook(), ...within, token, entries: menu.entries, x: menu.at.x / zoom, y: menu.at.y / zoom, ...(menu.at.align ? { align: menu.at.align } : {}), ...(menu.at.above ? { above: true as const } : {}), label: menu.label })
    view.webContents.focus()
    return true
  }

  /**
   * The menu over `win` goes, if there is one: its tab left the screen (a shortcut changed the tab while the menu was open), and the menu was drawn for
   * it. The tab now on screen keeps the keyboard: the one the menu was for does not take it back.
   */
  closeIn(win: BrowserWindow): void {
    if (this.shown?.win === win) this.close(false)
  }

  /** The menu goes; `dismissed`: without a choice, and the page gets the keyboard back. */
  close(dismissed: boolean): void {
    const shown = this.shown
    if (!shown) return
    this.shown = null
    this.pending = null
    shown.unwatch()
    const view = this.view
    if (view && !shown.win.isDestroyed()) shown.win.contentView.removeChildView(view)
    if (view && !view.webContents.isDestroyed()) view.webContents.send(Channel.drawnMenuShow, null)
    shown.menu.closed?.()
    if (dismissed) shown.menu.dismissed()
  }

  private chosenLook(): { density?: Density; shape?: Shape } {
    const look = this.deps.look?.()
    return { ...(look && look.density !== DENSITY_DEFAULT ? { density: look.density } : {}), ...(look && look.shape !== SHAPE_DEFAULT ? { shape: look.shape } : {}) }
  }

  private send(message: DrawnMenuMessage): void {
    if (this.loaded && this.view && !this.view.webContents.isDestroyed()) this.view.webContents.send(Channel.drawnMenuShow, message)
    else this.pending = message
  }

  /** The view, made once and kept: the next menu opens without loading anything. */
  private viewFor(): WebContentsView {
    if (this.view && !this.view.webContents.isDestroyed()) return this.view
    const view = this.deps.createView()
    const id = view.webContents.id
    this.view = view
    this.loaded = false
    this.deps.trusted.add(id)
    view.webContents.on('did-finish-load', () => {
      if (this.view !== view) return
      this.loaded = true
      const pending = this.pending
      this.pending = null
      if (pending && this.shown?.token === pending.token) {
        view.webContents.send(Channel.drawnMenuShow, pending)
        // Given before the page was there, the keyboard is given again now that the menu can take it.
        view.webContents.focus()
      }
    })
    view.webContents.once('destroyed', () => {
      this.deps.trusted.delete(id)
      if (this.view !== view) return
      this.view = null
      this.loaded = false
      if (this.shown) this.close(true)
    })
    return view
  }
}

let service: DrawnMenus | null = null

/** The menus drawn by Lucium, made once by the wiring of the windows (own-windows-wiring.ts); null before (and in the tests of the windows). */
export function drawnMenus(): DrawnMenus | null {
  return service
}

export function setDrawnMenus(menus: DrawnMenus | null): void {
  service = menus
}
