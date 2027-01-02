// A page that leaves full screen when the window cannot follow (browser-pages.ts): under a box of the system, macOS drops the exit of the window; while the
// window is still moving into full screen, Electron tells the page it is in it still. The real methods of the class Browser over a stand-in of the window.

import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watchSheets } from '../engine/window-sheets'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const sent = vi.fn<(action: string) => void>()

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {}, sendActionToFirstResponder: (action: string) => sent(action) } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.useRealTimers()
  sent.mockReset()
})

/** A window as the shell reads one. `full` is what macOS shows: it changes when a transition is over, not when it is asked. */
class Win extends EventEmitter {
  full = false
  focused = true
  destroyed = false
  readonly setFullScreen = vi.fn()
  isFullScreen = (): boolean => this.full
  isFocused = (): boolean => this.focused
  isDestroyed = (): boolean => this.destroyed
}

function opened(options: { ownSpace?: boolean; full?: boolean } = {}) {
  const app = new EventEmitter()
  watchSheets(app as never)
  const win = new Win()
  app.emit('browser-window-created', {}, win)
  win.full = options.full === true
  const page = { ownSpace: options.ownSpace === true, sendSizeAgain: vi.fn(), evaluate: vi.fn(async () => true) }
  const other = { ownSpace: false, sendSizeAgain: vi.fn(), evaluate: vi.fn(async () => true) }
  const fake = fakeBrowser({
    win,
    pages: new Map([['video', page], ['other', other]]),
    visible: new Set(['video', 'other']),
    fullscreenTab: null,
    followedFullscreen: false,
    pageTookWindow: false,
    pageOut: null,
    windowOwed: false,
    leader: { callWindow: null, videoSpace: null },
    linkBubble: { hide: () => {} },
    spaceFullscreen: () => false,
    layout: () => {},
    publish: () => {}
  })
  for (const name of ['followOwnSpacePage', 'pageLeftWindow', 'toggleWhenFocused'])
    if (shell[name]) fake.self[name] = shell[name]
  const report = (on: boolean, tab = 'video'): void => void shell['htmlFullscreen']!.call(fake.self, tab, on)
  const box = { open: () => void win.emit('sheet-begin'), close: () => (win.emit('sheet-end'), vi.runAllTimers()) }
  return { win, page, other, report, box, fake }
}

describe('a page that leaves full screen while a box of the system hangs on the window', () => {
  it('has the window leave by the command of the system once the box is closed', () => {
    const { win, report, box } = opened()
    report(true)
    win.full = true
    box.open()
    report(false)
    vi.runAllTimers()
    expect(sent).not.toHaveBeenCalled()
    box.close()
    expect(sent.mock.calls).toEqual([['toggleFullScreen:']])
    // Electron is still waiting for the end of the exit macOS dropped: a request of its own would only be queued behind it.
    expect(win.setFullScreen).not.toHaveBeenCalled()
  })

  it('asks once, however many times the page went in and out under the box', () => {
    const { win, report, box } = opened()
    report(true)
    win.full = true
    box.open()
    report(false)
    report(true)
    report(false)
    box.close()
    expect(sent).toHaveBeenCalledOnce()
  })

  it('waits for the window to have the keyboard: the command goes to the window that has it', () => {
    const { win, report, box } = opened()
    report(true)
    win.full = true
    box.open()
    report(false)
    win.focused = false
    box.close()
    expect(sent).not.toHaveBeenCalled()
    win.focused = true
    win.emit('focus')
    expect(sent).toHaveBeenCalledOnce()
  })

  it('still owes the window when a page comes and goes while the keyboard is waited for', () => {
    const { win, report, box } = opened()
    report(true)
    win.full = true
    box.open()
    report(false)
    win.focused = false
    box.close()
    report(true)
    report(false)
    win.focused = true
    win.emit('focus')
    expect(sent).toHaveBeenCalledOnce()
  })

  it('leaves the window as it is when a page holds it again, and still owes it for the exit after', () => {
    const { win, report, box } = opened()
    report(true)
    win.full = true
    box.open()
    report(false)
    report(true)
    box.close()
    expect(sent).not.toHaveBeenCalled()
    box.open()
    report(false)
    box.close()
    expect(sent).toHaveBeenCalledOnce()
  })

  it('does not toggle a window that already left, or closed', () => {
    const left = opened()
    left.report(true)
    left.win.full = true
    left.box.open()
    left.report(false)
    left.win.full = false
    left.box.close()
    const closed = opened()
    closed.report(true)
    closed.win.full = true
    closed.box.open()
    closed.report(false)
    closed.win.emit('closed')
    vi.runAllTimers()
    expect(sent).not.toHaveBeenCalled()
  })

  it('leaves alone a window the user had in full screen before the page', () => {
    const { report, box } = opened({ full: true })
    report(true)
    box.open()
    report(false)
    box.close()
    expect(sent).not.toHaveBeenCalled()
  })

  it('that only followed a page of its own Space gives the window back after the box, not under it', () => {
    const { win, report, box } = opened({ ownSpace: true })
    report(true)
    expect(win.setFullScreen.mock.calls).toEqual([[true]])
    win.full = true
    box.open()
    report(false)
    expect(win.setFullScreen).toHaveBeenCalledOnce()
    box.close()
    expect(win.setFullScreen.mock.calls).toEqual([[true], [false]])
    expect(sent).not.toHaveBeenCalled()
  })

  it('keeps following when another such page takes the window before the box closes', () => {
    const { win, report, box, fake } = opened({ ownSpace: true })
    report(true)
    win.full = true
    box.open()
    report(false)
    report(true)
    box.close()
    expect(win.setFullScreen).not.toHaveBeenCalledWith(false)
    expect(fake.self['followedFullscreen']).toBe(true)
  })

  it('whose page does not answer gets the window back after the box', async () => {
    const { win, page, box, fake } = opened()
    page.evaluate.mockRejectedValue(new Error('gone'))
    win.full = true
    box.open()
    await shell['leaveHtmlFullscreen']!.call(fake.self, 'video')
    expect(win.setFullScreen).not.toHaveBeenCalled()
    box.close()
    expect(win.setFullScreen.mock.calls).toEqual([[false]])
  })
})

describe('a page that takes the window while the exit of the one before is still under way', () => {
  it('is still owed the window: the end of that exit is neither its own nor the business of the page before', () => {
    const { win, report, box } = opened()
    // The first page goes all the way in, then out.
    report(true)
    win.emit('enter-full-screen')
    win.full = true
    report(false)
    // The window says it is out as soon as its exit starts: the other page asks then, and the end of that exit comes after.
    win.full = false
    report(true, 'other')
    win.emit('leave-full-screen')
    win.emit('enter-full-screen')
    win.full = true
    box.open()
    report(false, 'other')
    box.close()
    expect(sent.mock.calls).toEqual([['toggleFullScreen:']])
  })
})

describe('a window the user put in full screen is theirs, whatever a page did before', () => {
  /** The window leaves by another way than the command of the shell (⌃⌘F, the green button, another exit of the shell). */
  const leaves = (win: Win): void => {
    win.full = false
    win.emit('leave-full-screen')
  }

  it('is not toggled out after the user left under a box, then came back once it was closed', () => {
    const { win, report, box } = opened()
    report(true)
    win.full = true
    box.open()
    report(false)
    leaves(win)
    box.close()
    win.full = true
    report(true)
    box.open()
    report(false)
    box.close()
    expect(sent).not.toHaveBeenCalled()
  })

  it('is not toggled out when the user left and came back while the box was still there', () => {
    const { win, report, box } = opened()
    report(true)
    win.full = true
    box.open()
    report(false)
    leaves(win)
    win.full = true
    box.close()
    expect(sent).not.toHaveBeenCalled()
  })

  it('is not toggled out for a page that came after one that went without saying so', () => {
    const { win, report, box, fake } = opened()
    report(true)
    win.full = true
    // The page is gone: the layout forgets it and the window is given back, with no report from it.
    fake.self['fullscreenTab'] = null
    leaves(win)
    win.full = true
    report(true, 'other')
    box.open()
    report(false, 'other')
    box.close()
    expect(sent).not.toHaveBeenCalled()
  })

  it('is not taken out after the box that a page of its own Space was waiting for', () => {
    const { win, report, box } = opened({ ownSpace: true })
    report(true)
    win.full = true
    box.open()
    report(false)
    leaves(win)
    win.full = true
    box.close()
    expect(win.setFullScreen.mock.calls).toEqual([[true]])
  })
})

describe('a page that leaves full screen while the window is still moving into it', () => {
  it('is sized again once the window is out, so that it is told it left', () => {
    const { win, page, other, report } = opened()
    report(true)
    // The animation of macOS: the window does not say it is in full screen yet.
    report(false)
    expect(page.sendSizeAgain).not.toHaveBeenCalled()
    win.emit('enter-full-screen')
    win.emit('leave-full-screen')
    expect(page.sendSizeAgain).toHaveBeenCalledOnce()
    expect(other.sendSizeAgain).not.toHaveBeenCalled()
    win.emit('leave-full-screen')
    expect(page.sendSizeAgain).toHaveBeenCalledOnce()
  })

  it('is not sized again when the window stays: it was in full screen before the page', () => {
    const { win, page, report } = opened({ full: true })
    report(true)
    report(false)
    win.emit('leave-full-screen')
    expect(page.sendSizeAgain).not.toHaveBeenCalled()
  })
})
