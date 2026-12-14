import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { closeOnPageClick, keepInside, keepPopupInWindow, popupAside, type AsidePopup, type Box, type ClickablePage, type PopupParts } from './action-popup'

const frame: Box = { x: 100, y: 50, width: 1000, height: 700 }

describe('keepInside', () => {
  it('leaves a box that already fits where it is', () => {
    const box = { x: 300, y: 120, width: 360, height: 400 }
    expect(keepInside(box, frame)).toEqual(box)
  })

  it('pulls back a box that sticks out on the right, as a popup under a button at the right edge does', () => {
    expect(keepInside({ x: 1000, y: 120, width: 360, height: 400 }, frame)).toEqual({ x: 740, y: 120, width: 360, height: 400 })
  })

  it('pulls back a box that sticks out on the left, on the bottom and above the top', () => {
    expect(keepInside({ x: 20, y: 120, width: 360, height: 400 }, frame).x).toBe(100)
    expect(keepInside({ x: 300, y: 600, width: 360, height: 400 }, frame).y).toBe(350)
    expect(keepInside({ x: 300, y: 0, width: 360, height: 400 }, frame).y).toBe(50)
  })

  it('keeps the size, whatever it moves', () => {
    const moved = keepInside({ x: 5000, y: 5000, width: 360, height: 400 }, frame)
    expect([moved.width, moved.height]).toEqual([360, 400])
  })

  it('sticks a box larger than the frame to the top left corner instead of centring it off screen', () => {
    expect(keepInside({ x: 700, y: 300, width: 1400, height: 900 }, frame)).toEqual({ x: 100, y: 50, width: 1400, height: 900 })
  })
})

describe('keepPopupInWindow', () => {
  const fake = (popupBounds: Box, parentBounds: Box = frame, state: { popupGone?: boolean; parentGone?: boolean } = {}) => {
    const set: Box[] = []
    const popup: PopupParts = {
      browserWindow: { isDestroyed: () => !!state.popupGone, getBounds: () => popupBounds, setBounds: (b) => void set.push(b) },
      parent: { isDestroyed: () => !!state.parentGone, getBounds: () => parentBounds }
    }
    return { popup, set }
  }

  it('moves a popup that leaves the window, and says nothing about one that fits', () => {
    const out = fake({ x: 1000, y: 120, width: 360, height: 400 })
    keepPopupInWindow(out.popup)
    expect(out.set).toEqual([{ x: 740, y: 120, width: 360, height: 400 }])
    const inside = fake({ x: 300, y: 120, width: 360, height: 400 })
    keepPopupInWindow(inside.popup)
    expect(inside.set).toEqual([])
  })

  it('does nothing when the popup, its window or the parent is already gone', () => {
    for (const state of [{ popupGone: true }, { parentGone: true }]) {
      const out = fake({ x: 1000, y: 120, width: 360, height: 400 }, frame, state)
      keepPopupInWindow(out.popup)
      expect(out.set, JSON.stringify(state)).toEqual([])
    }
    expect(() => keepPopupInWindow({})).not.toThrow()
  })
})

describe('closeOnPageClick', () => {
  class FakePage extends EventEmitter implements ClickablePage {
    gone = false
    isDestroyed(): boolean {
      return this.gone
    }
    listening(): number {
      return this.listenerCount('before-mouse-event')
    }
  }
  const fakePopup = () => {
    const win = Object.assign(new EventEmitter(), { gone: false, isDestroyed: () => win.gone })
    const popup = {
      destroyed: false,
      browserWindow: win,
      destroy: () => {
        if (popup.destroyed) return
        popup.destroyed = true
        win.gone = true
        // As BrowserWindow.destroy() does: the window says it closed.
        win.emit('closed')
      }
    }
    return popup
  }

  it('closes the popup on a press of the mouse in a page, not on a move', () => {
    const page = new FakePage()
    const popup = fakePopup()
    closeOnPageClick(popup, [page])
    page.emit('before-mouse-event', {}, { type: 'mouseMove' })
    expect(popup.destroyed).toBe(false)
    page.emit('before-mouse-event', {}, { type: 'mouseDown' })
    expect(popup.destroyed).toBe(true)
  })

  it('takes its listeners off every page when the popup closes, with no click in them', () => {
    const pages = [new FakePage(), new FakePage()]
    // Popups opened and closed from the keyboard: no event ever reaches the pages.
    for (let i = 0; i < 5; i++) {
      const popup = fakePopup()
      closeOnPageClick(popup, pages)
      expect(pages.map((page) => page.listening())).toEqual([1, 1])
      popup.destroy()
    }
    expect(pages.map((page) => page.listening())).toEqual([0, 0])
  })

  it('leaves a page that went first alone, and listens to nothing for a popup already gone', () => {
    const page = new FakePage()
    const gone = new FakePage()
    const popup = fakePopup()
    closeOnPageClick(popup, [page, gone])
    gone.gone = true
    expect(() => popup.destroy()).not.toThrow()
    expect(page.listening()).toBe(0)
    const closed = fakePopup()
    closed.destroy()
    closeOnPageClick(closed, [page])
    expect(page.listening()).toBe(0)
  })
})

describe('popupAside', () => {
  /** The library's popup: a window over its parent that closes when it loses the focus, as hiding it makes it do. */
  function libraryPopup() {
    const window = Object.assign(new EventEmitter(), {
      visible: true,
      bounds: { x: 40, y: 60, width: 320, height: 480 } as Box,
      isDestroyed: () => false,
      isVisible: () => window.visible,
      getBounds: () => window.bounds,
      setBounds: (bounds: Box) => void (window.bounds = bounds),
      hide: () => {
        window.visible = false
        window.emit('blur')
      },
      show: () => {
        window.visible = true
        // As a window manager that places it where it likes.
        window.bounds = { ...window.bounds, x: 0, y: 0 }
      }
    })
    const state = { destroyed: false, parentFocused: 0 }
    const maybeClose = () => void (state.destroyed = true)
    window.on('blur', maybeClose)
    const popup: AsidePopup = {
      get destroyed() {
        return state.destroyed
      },
      maybeClose,
      browserWindow: window,
      parent: { isDestroyed: () => false, focus: () => void state.parentFocused++ }
    }
    return { popup, window, state }
  }

  it('takes the popup off the screen without closing it, and gives the keyboard to the window of the sheet', () => {
    const { popup, window, state } = libraryPopup()
    popupAside(popup).hide()
    expect(window.visible).toBe(false)
    expect(state.destroyed).toBe(false)
    expect(state.parentFocused).toBe(1)
  })

  it('brings it back where it was, closing again on the loss of the focus as before', () => {
    const { popup, window, state } = libraryPopup()
    const aside = popupAside(popup)
    aside.hide()
    // The sheet put on screen a second time, after another panel: nothing more to do.
    aside.hide()
    aside.restore()
    aside.restore()
    expect(window.visible).toBe(true)
    expect(window.bounds).toEqual({ x: 40, y: 60, width: 320, height: 480 })
    expect(window.listenerCount('blur')).toBe(1)
    window.emit('blur')
    expect(state.destroyed).toBe(true)
  })

  it('does not show a popup it never hid, nor one that was closed while it was away', () => {
    const never = libraryPopup()
    never.window.visible = false
    const aside = popupAside(never.popup)
    aside.hide()
    aside.restore()
    expect(never.window.visible).toBe(false)

    const closed = libraryPopup()
    const gone = popupAside(closed.popup)
    gone.hide()
    closed.state.destroyed = true
    gone.restore()
    expect(closed.window.visible).toBe(false)
  })

  it('leaves the popup on screen, and says so, when the library no longer has the listener to take away', () => {
    const { popup, window, state } = libraryPopup()
    const said: string[] = []
    popupAside(Object.assign(Object.create(popup) as AsidePopup, { maybeClose: undefined }), (message) => said.push(message)).hide()
    expect(window.visible).toBe(true)
    expect(state.destroyed).toBe(false)
    expect(said).toEqual([expect.stringContaining('maybeClose')])
  })

  it('takes away the very listener the installed library puts on the loss of the focus', () => {
    const library = readFileSync(createRequire(import.meta.url).resolve('electron-chrome-extensions'), 'utf8')
    expect(library).toContain('this.browserWindow.on("blur", this.maybeClose)')
  })
})
