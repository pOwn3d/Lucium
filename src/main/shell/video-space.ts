// The window of the full screen in its own Space (shared/video-space.ts): the live view of the tab is lent (Page.lendView, as the floating video
// does, so nothing loads again) to a window that goes into native full screen, which is what gives it a Space on macOS. The browser window does
// not move. One page at a time, for the whole group of windows. Every way out gives the view back to its tab: Escape (the page leaves full screen),
// the system's own exit, the window closed, the tab left or closed, the page crashed or gone to another document.

import type { BrowserWindow } from 'electron'
import { NOTICE_POINTER_MS, pointerAtTop } from '@shared/video-space'
import type { Page, ViewLoan } from '../engine/types'
import type { FullscreenNotice } from './fullscreen-notice'

/** The id of the window among the windows the engine attaches pages to (index.ts, `windows`). */
export const VIDEO_SPACE_WINDOW_ID = 'video-space'

/** What the window needs of the browser window the tab is in. */
export interface SpaceOwner {
  win: BrowserWindow
  /** The address of the tab, for the notice. */
  urlOf(tabId: string): string | undefined
  /** Asks the page to leave full screen; settles once it did, or gave up (browser-pages.ts, `leaveHtmlFullscreen`). */
  askOut(tabId: string): Promise<void>
}

export interface VideoSpaceDeps {
  /** Makes the window (not shown), able to go full screen, its own content black, on the screen of `near`. */
  createWindow(near: BrowserWindow): BrowserWindow
  /** Windows by id, shared with the engine so that a page can be lent to one. */
  windows: Map<string, BrowserWindow>
  createNotice(win: BrowserWindow, relayout: () => void): Pick<FullscreenNotice, 'follow' | 'close'>
  /** The pointer and the screen the window is on. */
  pointer(win: BrowserWindow): { at: { x: number; y: number }; display: { x: number; y: number; width: number } }
}

interface Held {
  tabId: string
  owner: SpaceOwner
  win: BrowserWindow
  loan: ViewLoan
  notice: Pick<FullscreenNotice, 'follow' | 'close'>
  /** macOS finished the way into full screen: before that it ignores the way out. */
  entered: boolean
  /** The pointer is at the top already: the notice comes back when it arrives there, not while it stays. */
  atTop: boolean
  watch: ReturnType<typeof setInterval>
  /** Takes the listener of the browser window's closing off. */
  unhook(): void
}

export class VideoSpace {
  private held: Held | null = null

  constructor(private readonly deps: VideoSpaceDeps) {}

  /** The tab whose page is in the window, if any. */
  tab(): string | null {
    return this.held?.tabId ?? null
  }

  /** Lends the page of `tabId` to a new window and takes it full screen. False when it cannot (nothing changed): another page holds the window, or this one cannot be lent. */
  open(owner: SpaceOwner, tabId: string, page: Page): boolean {
    if (this.held) return this.held.tabId === tabId
    if (!page.lendView) return false
    const win = this.deps.createWindow(owner.win)
    this.deps.windows.set(VIDEO_SPACE_WINDOW_ID, win)
    const loan = page.lendView(VIDEO_SPACE_WINDOW_ID, (why) => {
      console.info(`[video-space] the full screen of tab ${tabId} ends: its page ${why === 'gone' ? 'is gone' : why === 'crashed' ? 'crashed' : 'went to another document'}`)
      this.end()
    })
    if (!loan) {
      console.warn(`[video-space] the page of tab ${tabId} cannot be lent: its full screen stays in the browser window`)
      this.deps.windows.delete(VIDEO_SPACE_WINDOW_ID)
      win.destroy()
      return false
    }
    const notice = this.deps.createNotice(win, () => place())
    const ownerClosed = (): void => {
      if (this.held === held) this.end()
    }
    const held: Held = { tabId, owner, win, loan, notice, entered: false, atTop: false, watch: setInterval(() => look(), NOTICE_POINTER_MS), unhook: () => void owner.win.removeListener('closed', ownerClosed) }
    this.held = held
    const place = (): void => {
      if (this.held !== held || win.isDestroyed()) return
      const { width, height } = win.getContentBounds()
      loan.place({ x: 0, y: 0, width, height })
      const drawn = notice.follow(tabId, owner.urlOf(tabId), { width, height })
      if (!drawn) return
      drawn.view.setBounds(drawn.bounds)
      // Adding a child again moves it on top: above the lent page.
      win.contentView.addChildView(drawn.view)
    }
    const look = (): void => {
      if (this.held !== held || win.isDestroyed()) return
      const { at, display } = this.deps.pointer(win)
      const top = pointerAtTop(at, display)
      if (top && !held.atTop) {
        // Told there is no full screen then asked again: the notice starts its time over.
        notice.follow(null, undefined, win.getContentBounds())
        place()
      }
      held.atTop = top
    }
    win.on('resize', place)
    win.once('enter-full-screen', () => (held.entered = true))
    // The system took the window out of full screen (green button, ⌃⌘F): the page is asked out, and given back even if it does not answer.
    win.on('leave-full-screen', () => this.leave(held))
    // Never held back: a window that refuses its close cancels the quit, and ⌘Q left the application running without a window (trial of 22/12).
    win.on('close', () => {
      if (this.held === held) this.dismiss()
    })
    // The browser window the tab is in goes away: so does this one.
    owner.win.once('closed', ownerClosed)
    win.show()
    place()
    loan.focus?.()
    win.setFullScreen(true)
    return true
  }

  /** The tabs on show in `owner` changed: a page no longer on show leaves its full screen. */
  sync(owner: SpaceOwner, shown: ReadonlySet<string>): void {
    const held = this.held
    if (held && held.owner.win === owner.win && !shown.has(held.tabId)) this.leave(held)
  }

  /** The page of `tabId` left full screen (Escape, its own button) or cannot be asked to: its view goes back. */
  release(tabId: string): void {
    if (this.held?.tabId === tabId) this.end()
  }

  /** Something else takes the page or the screen (the floating video, the mini window of a call): the page is asked out and given back at once. */
  dismiss(): void {
    const held = this.held
    if (!held) return
    void held.owner.askOut(held.tabId)
    this.end()
  }

  private leave(held: Held): void {
    if (this.held !== held) return
    void held.owner.askOut(held.tabId).then(() => {
      if (this.held === held) this.end()
    })
  }

  private end(): void {
    const held = this.held
    if (!held) return
    this.held = null
    const { win, loan, notice, entered } = held
    clearInterval(held.watch)
    held.unhook()
    notice.close()
    loan.giveBack()
    const destroy = (): void => {
      if (this.deps.windows.get(VIDEO_SPACE_WINDOW_ID) === win) this.deps.windows.delete(VIDEO_SPACE_WINDOW_ID)
      if (!win.isDestroyed()) win.destroy()
    }
    if (win.isDestroyed()) return destroy()
    // A window destroyed while full screen leaves an empty Space behind (windows.ts): it leaves full screen first.
    const leave = (): void => {
      win.once('leave-full-screen', destroy)
      win.setFullScreen(false)
    }
    if (!entered) win.once('enter-full-screen', leave)
    else if (win.isFullScreen()) leave()
    else destroy()
  }
}
