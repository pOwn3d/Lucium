// Lucium's floating video window: « Image dans l'image » asked from Lucium (Fichier › Image dans l'image, the button of the media player) moves
// the live view of the tab into a small window without a frame that stays above the others (Page.lendView: nothing loads again, nothing is
// captured), brings the video to fill it where it is (engine/floating-video-scripts.ts), and lays a bar of controls over it (src/renderer/
// floating-video.tsx). One video floats at a time, for the whole group of windows. « Revenir à l'onglet » and the close button give the view back
// to its tab, which is shown, selected, in its window; so does ⌘W in the floating window. The site's own Picture in Picture button and the automatic picture
// lead here too (Browser.takeSitePictureInPicture, floatWatchedVideo); the system's window is the fallback. What the bar shows and asks: shared/floating-video.ts.

import { ipcMain, type BrowserWindow, type IpcMainEvent, type WebContentsView } from 'electron'
import { Channel } from '@shared/ipc'
import { aspectOf, canSeek, dragTarget, floatingBounds, muteSteps, parseFloatingCommand, FLOATING_WATCH_MS, type FloatingVideoCommand, type FloatingVideoFacts, type FloatingVideoState } from '@shared/floating-video'
import { isMainFrameSender } from '@shared/surface-guard'
import { shutByLock } from './lock-gate'
import type { Rect } from '@shared/window-layout'
import type { Page, ViewLoan } from '../engine/types'
import { platformOf, type PlatformId } from '@shared/platform'

/** The id of the floating window among the windows the engine attaches pages to (index.ts, `windows`). */
export const FLOATING_WINDOW_ID = 'floating-video'

/** How long the window stays still before its place is written to the settings. */
export const PLACE_SAVE_MS = 400

/** What the floating window needs of the window a tab is in (a `Browser`: browser-media.ts, `floatingOwner`). */
export interface FloatingOwner {
  /** The tab is shown in its window, selected (its page comes back there with the layout this brings); `focus` brings the window to the front. */
  showTab(tabId: string, focus: boolean): void
  /**
   * « Revenir à l'onglet »: the video goes back to its tab to be watched there. Said before the tab is shown, which would otherwise take a window
   * the automatic picture opened, gone when its tab comes back, for one the user closed (shared/auto-pip.ts, AutoPipMemory).
   */
  broughtBack(tabId: string): void
  /** Whether the tab's sound is cut (the speaker of its row), and cutting or giving it back as the row's button does. */
  tabMuted(tabId: string): boolean
  setTabMuted(tabId: string, muted: boolean): void
  /** The tab floats, or no longer does: its row shows it, the place of its page says so, and its window lays its page out again. */
  floatingChanged(tabId: string, floating: boolean): void
  /** The site of the tab (its host), shown at the top of the window. */
  siteOf(tabId: string): string
  /** The name of the tab, as its row says it (a title the person gave it included). */
  titleOf?(tabId: string): string
  /** Where the tab's window is: the floating window opens on its screen. */
  windowBounds(): Rect | null
}

export interface FloatingVideoDeps {
  /** The system whose command key closes the window; the running one when absent. */
  platform?: PlatformId
  /** Makes the window (not shown), at `bounds`: no frame, above the other windows, its own content black. */
  createWindow(bounds: Rect): BrowserWindow
  /** Makes the view of the bar (transparent, the interface's preload) and loads it. */
  createBar(): WebContentsView
  /** Windows by id, shared with the engine so that a page can be lent to one. */
  windows: Map<string, BrowserWindow>
  /** Webcontents allowed to call the privileged IPC: the bar is one while it exists. */
  trusted: Set<number>
  /** The work area of the screen the window `near` is on (the main screen for null). */
  workArea(near: Rect | null): Rect
  /** Where the window's place is kept across restarts (the settings). Without it, the place holds for the session only. */
  place?: { get(): Rect | null; set(place: Rect): void }
  /** A video is about to float: what else floats (the call mini window) goes back to its tab. One floating window at a time. */
  beforeFloat?(): void
  /** Where the bar's messages are listened to (Electron's ipcMain; a test gives its own). */
  ipc?: { on(channel: string, listener: (event: IpcMainEvent, ...args: unknown[]) => void): unknown }
}

/** What `float` answers: the video floats, or why not (`frame`: it is in a frame of the page, which the system's own window takes instead). */
export type FloatOutcome = { ok: true } | { ok: false; reason: 'frame' | 'no-video' | 'refused' | 'busy' | 'gone'; detail?: string }

/** How a floating video ends: `back` shows its tab and its window, `close` pauses it and shows its tab, `quiet` only gives the view back. */
type Ending = 'back' | 'close' | 'quiet'

interface Floating {
  tabId: string
  page: Page
  owner: FloatingOwner
  win: BrowserWindow
  bar: WebContentsView
  loan: ViewLoan
  aspect: number
  pinned: boolean
  facts: FloatingVideoFacts | null
  /** The bar is on screen (it said so: `watch`). */
  barShown: boolean
  /** The repeated reading of the video, while the bar is on screen or nothing has been read yet. */
  watch: ReturnType<typeof setInterval> | null
  over: boolean
  /** The video is held: where the pointer and the window were at the press (the bar moves the frameless window by its video). */
  drag: { pointer: { x: number; y: number }; window: { x: number; y: number } } | null
  /** The place and the size the window had before it filled the screen (to give back); null while it is a window. */
  windowed: Rect | null
}

export class FloatingVideo {
  private current: Floating | null = null
  private starting = false
  /** Where the window was last, and its size: the next one opens there. Read from the settings until the window has moved in this session. */
  private remembered: Rect | null = null
  /** The write of `remembered` to the settings, waiting for the gesture that moves or resizes the window to be over. */
  private saving: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly deps: FloatingVideoDeps) {
    ;(deps.ipc ?? ipcMain).on(Channel.floatingVideoAction, (event, raw) => {
      // Only the bar of the window that floats now, through its top frame, drives it.
      if (!isMainFrameSender(event)) return console.warn('[pip] ignored a command of the floating window from a subframe')
      if (shutByLock(Channel.floatingVideoAction)) return
      const floating = this.current
      if (!floating || floating.over || floating.bar.webContents.id !== event.sender.id) return console.warn('[pip] ignored a command for the floating window from another surface')
      const command = parseFloatingCommand(raw)
      if (!command) return console.warn('[pip] ignored a command of the floating window that is not one')
      void this.act(floating, command).catch((error: unknown) => console.error(`[pip] the floating window could not do "${command.kind}":`, error instanceof Error ? error.message : String(error)))
    })
  }

  /** The tab whose video floats, if any. */
  floatingTab(): string | null {
    return this.current && !this.current.over ? this.current.tabId : null
  }

  /** The window that floats now (the engine test reads it). */
  window(): BrowserWindow | null {
    return this.current && !this.current.over ? this.current.win : null
  }

  /**
   * Floats the video of `page`, the page of `tabId` in the window of `owner`. A video in the page itself floats in Lucium's window; one that is only in a
   * frame of the page answers `frame` (the caller floats it in the system's window); a tab that floats already has its window brought to the front.
   * Another video that floats goes back to its tab first, without showing it.
   */
  async float(owner: FloatingOwner, tabId: string, page: Page): Promise<FloatOutcome> {
    if (this.floatingTab() === tabId) {
      this.show()
      return { ok: true }
    }
    if (this.starting) return { ok: false, reason: 'busy' }
    if (!page.lendView || !page.findFloatingVideo || !page.stageFloatingVideo) return { ok: false, reason: 'refused', detail: 'this page cannot be lent' }
    this.starting = true
    try {
      const where = await page.findFloatingVideo()
      if (where !== 'page') return { ok: false, reason: where === 'frame' ? 'frame' : 'no-video' }
      this.deps.beforeFloat?.()
      if (this.current) this.end(this.current, 'quiet')
      const stage = await page.stageFloatingVideo()
      if (!stage.staged) return { ok: false, reason: stage.reason === 'gone' ? 'gone' : stage.reason === 'error' ? 'refused' : 'no-video', ...(stage.detail ? { detail: stage.detail } : {}) }
      const aspect = aspectOf(stage.width, stage.height)
      const last = this.remembered ?? this.deps.place?.get() ?? null
      // On the screen it was on; `workArea` answers the nearest one when that screen is gone.
      const win = this.deps.createWindow(floatingBounds(this.deps.workArea(last ?? owner.windowBounds()), aspect, last))
      this.deps.windows.set(FLOATING_WINDOW_ID, win)
      let floating: Floating | null = null
      const loan = page.lendView(FLOATING_WINDOW_ID, (why) => {
        if (why !== 'gone') console.info(`[pip] the floating video of tab ${tabId} ends: its page ${why === 'crashed' ? 'crashed' : 'went to another document'}`)
        if (floating) this.end(floating, 'quiet')
      })
      if (!loan) {
        this.deps.windows.delete(FLOATING_WINDOW_ID)
        win.destroy()
        void page.unstageFloatingVideo?.()
        return { ok: false, reason: 'refused', detail: 'the page could not be lent to the floating window' }
      }
      const bar = this.deps.createBar()
      this.deps.trusted.add(bar.webContents.id)
      // Above the page: the bar covers the whole window, so the page under it is shown but never touched.
      win.contentView.addChildView(bar)
      floating = { tabId, page, owner, win, bar, loan, aspect, pinned: true, facts: null, barShown: false, watch: null, over: false, drag: null, windowed: null }
      const self = floating
      this.current = floating
      win.setAspectRatio(aspect)
      this.pin(win, true)
      this.layout(floating)
      win.on('resize', () => {
        this.layout(self)
        this.remember(self)
      })
      win.on('move', () => this.remember(self))
      // The keys go to the bar whatever part of the window was clicked (its handle at the top belongs to the window).
      win.on('focus', () => {
        if (!self.over && !bar.webContents.isDestroyed()) bar.webContents.focus()
      })
      // Closed by something else than its bar (the application quits): the view goes back to its tab, nothing is shown.
      win.on('closed', () => this.end(self, 'quiet'))
      // ⌘W (Ctrl+W off macOS) in the floating window closes it, as its close button does: left to the menu bar, it would close the tab of the window behind.
      bar.webContents.on('before-input-event', (event, input) => {
        const onMac = (this.deps.platform ?? platformOf(process.platform)) === 'darwin'
        const command = onMac ? input.meta && !input.control : input.control && !input.meta
        if (input.type === 'keyDown' && command && !input.shift && !input.alt && input.key.toLowerCase() === 'w') {
          event.preventDefault()
          this.end(self, 'close')
        }
      })
      bar.webContents.once('did-finish-load', () => void this.refresh(self))
      owner.floatingChanged(tabId, true)
      // Shown without taking the focus: the user goes on in the window they were in.
      win.showInactive()
      return { ok: true }
    } finally {
      this.starting = false
    }
  }

  /** The window comes back in front of the others (the tab chosen in the sidebar, its mark, the place of its page), without taking the focus. */
  show(): void {
    const floating = this.current
    if (!floating || floating.over || floating.win.isDestroyed()) return
    if (floating.win.isMinimized()) floating.win.restore()
    floating.win.showInactive()
    floating.win.moveTop()
  }

  /** « Revenir à l'onglet » for `tabId`, from the window of the tab (the place of its page). */
  back(tabId: string): void {
    if (this.current && this.floatingTab() === tabId) this.end(this.current, 'back')
  }

  /** The tab leaves its window (another window takes its page), or the application quits: its video goes back to it without showing it. */
  release(tabId?: string): void {
    if (this.current && (tabId === undefined || this.floatingTab() === tabId)) this.end(this.current, 'quiet')
  }

  /** A command of the bar. */
  private async act(floating: Floating, command: FloatingVideoCommand): Promise<void> {
    const { page } = floating
    switch (command.kind) {
      case 'watch': {
        const again = command.on && floating.barShown
        floating.barShown = command.on
        this.syncWatch(floating)
        // Its first one, `off`, is what it says once it has subscribed: the state sent when its page finished loading came before (the bar waits
        // for the first snapshot to mount) and nobody heard it. So it is answered, on screen or not.
        if (again) return
        if (!command.on && floating.facts) this.push(floating)
        else await this.refresh(floating)
        return
      }
      case 'back':
      case 'close':
        this.end(floating, command.kind)
        return
      case 'drag':
        this.drag(floating, command)
        return
      case 'fullscreen':
        this.fillScreen(floating, command.on)
        this.push(floating)
        return
      case 'pin':
        floating.pinned = !floating.pinned
        this.pin(floating.win, floating.pinned)
        this.push(floating)
        return
      case 'mute': {
        // What the video is now, not what the bar last showed (a stream that started muted since).
        floating.facts = (await page.floatingVideoFacts?.()) ?? floating.facts
        if (floating.over) return
        const steps = muteSteps(this.stateOf(floating))
        floating.owner.setTabMuted(floating.tabId, steps.tabMuted)
        if (steps.unmuteVideo) await page.floatingVideoCommand?.({ kind: 'unmute' })
        break
      }
      case 'seek':
      case 'seekTo':
        // A live stream and a protected video are not moved in time from here (`canSeek`), whatever the bar asked.
        if (!canSeek(floating.facts)) return
        await page.floatingVideoCommand?.(command)
        break
      case 'toggle':
      case 'volume':
      case 'rate':
      case 'live':
        await page.floatingVideoCommand?.(command)
        break
    }
    await this.refresh(floating)
  }

  /**
   * The window follows the pointer while the video is held. Done here and not by a draggable region of the bar's page (`-webkit-app-region`): a
   * region takes the mouse events of what it covers, and the whole window is the video, where the pointer moving is what shows the bar.
   */
  private drag(floating: Floating, command: Extract<FloatingVideoCommand, { kind: 'drag' }>): void {
    // A window that fills the screen stays where it is.
    if (floating.win.isDestroyed() || floating.windowed) return
    const pointer = { x: command.x, y: command.y }
    if (command.phase === 'start') {
      const { x, y } = floating.win.getBounds()
      floating.drag = { pointer, window: { x, y } }
    } else if (!floating.drag) return
    else if (command.phase === 'end') floating.drag = null
    else {
      const to = dragTarget(floating.drag.window, floating.drag.pointer, pointer)
      floating.win.setPosition(to.x, to.y)
    }
  }

  /** Ends a floating video: the page is given back as it was, the view goes back to its tab, the window and its bar go. */
  private end(floating: Floating, how: Ending): void {
    if (floating.over) return
    floating.over = true
    if (this.current === floating) this.current = null
    this.stopWatch(floating)
    // A move still waiting is written now: the application may be quitting.
    this.savePlace()
    // Closed: the user is done watching (it goes on playing with « Revenir à l'onglet »).
    if (how === 'close') void floating.page.floatingVideoCommand?.({ kind: 'pause' })
    void floating.page.unstageFloatingVideo?.()
    floating.loan.giveBack()
    if (this.deps.windows.get(FLOATING_WINDOW_ID) === floating.win) this.deps.windows.delete(FLOATING_WINDOW_ID)
    this.deps.trusted.delete(floating.bar.webContents.id)
    if (!floating.bar.webContents.isDestroyed()) floating.bar.webContents.close()
    if (!floating.win.isDestroyed()) floating.win.destroy()
    floating.owner.floatingChanged(floating.tabId, false)
    if (how === 'back') floating.owner.broughtBack(floating.tabId)
    if (how !== 'quiet') floating.owner.showTab(floating.tabId, how === 'back')
  }

  /**
   * « Garder au premier plan »: above the other windows, on every desktop (Space) of the Mac. Not above an application in full screen: that would
   * have Electron hide and show the Dock icon each time (`skipTransformProcessType`).
   */
  private pin(win: BrowserWindow, on: boolean): void {
    if (win.isDestroyed()) return
    win.setAlwaysOnTop(on, 'floating')
    win.setVisibleOnAllWorkspaces(on, { skipTransformProcessType: true })
  }

  private layout(floating: Floating): void {
    if (floating.over || floating.win.isDestroyed()) return
    const { width, height } = floating.win.getContentBounds()
    const all = { x: 0, y: 0, width, height }
    floating.loan.place(all)
    floating.bar.setBounds(all)
  }

  /**
   * The window fills the usable area of the screen it is on (`on`), or goes back to the place and the size it had. Not the system's full-screen mode: a
   * frameless window above the others would leave its level and its Space, and the Dock icon would flicker (see `pin`). The proportions are not held
   * while it fills the screen (the video is letterboxed); the window the person made is what the next one opens as, not this one.
   */
  private fillScreen(floating: Floating, on: boolean): void {
    const { win } = floating
    if (floating.over || win.isDestroyed() || on === (floating.windowed !== null)) return
    if (on) {
      floating.windowed = win.getBounds()
      win.setAspectRatio(0)
      win.setBounds(this.deps.workArea(floating.windowed))
    } else {
      const back = floating.windowed!
      floating.windowed = null
      win.setBounds(back)
      win.setAspectRatio(floating.aspect)
    }
    this.layout(floating)
  }

  private remember(floating: Floating): void {
    if (floating.over || floating.windowed || floating.win.isDestroyed()) return
    this.remembered = floating.win.getBounds()
    // One write per gesture, not one per pixel: `move` and `resize` come all along it, and no event ends it on every system.
    if (this.saving) clearTimeout(this.saving)
    this.saving = setTimeout(() => this.savePlace(), PLACE_SAVE_MS)
  }

  private savePlace(): void {
    if (!this.saving) return
    clearTimeout(this.saving)
    this.saving = null
    if (this.remembered) this.deps.place?.set(this.remembered)
  }

  private stateOf(floating: Floating): FloatingVideoState {
    const title = floating.owner.titleOf?.(floating.tabId)
    return { site: floating.owner.siteOf(floating.tabId), ...(title ? { title } : {}), pinned: floating.pinned, fullscreen: floating.windowed !== null, tabMuted: floating.owner.tabMuted(floating.tabId), facts: floating.facts }
  }

  /** Reads the video again and tells the bar; a video of other proportions (the page put another one in) gives the window its proportions. */
  private async refresh(floating: Floating): Promise<void> {
    const read = (await floating.page.floatingVideoFacts?.()) ?? null
    if (floating.over) return
    // An empty reading (the player swapping its element, a page too busy to answer, a tab asleep) does not take back what the bar knows of a video
    // already floating: only before the first reading does the bar say that it searches.
    const facts = read ?? floating.facts
    floating.facts = facts
    this.syncWatch(floating)
    if (facts && facts.width > 0 && facts.height > 0) {
      const aspect = aspectOf(facts.width, facts.height)
      if (Math.abs(aspect - floating.aspect) > 0.01 && !floating.win.isDestroyed()) {
        floating.aspect = aspect
        // Filling the screen, the window holds no proportions: this one is given back with its place.
        if (!floating.windowed) floating.win.setAspectRatio(aspect)
      }
    }
    this.push(floating)
  }

  private push(floating: Floating): void {
    const contents = floating.bar.webContents
    if (!floating.over && !contents.isDestroyed()) contents.send(Channel.floatingVideoState, this.stateOf(floating))
  }

  /**
   * The video is read again and again while the bar is on screen, and until a first reading came: hidden, the bar says it searches, and only a
   * movement of the pointer would have it read again.
   */
  private syncWatch(floating: Floating): void {
    if (floating.over || (!floating.barShown && floating.facts)) this.stopWatch(floating)
    else floating.watch ??= setInterval(() => void this.refresh(floating), FLOATING_WATCH_MS)
  }

  private stopWatch(floating: Floating): void {
    if (floating.watch) clearInterval(floating.watch)
    floating.watch = null
  }
}
