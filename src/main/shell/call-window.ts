// The call mini window (docs/maquettes/mini-fenetre-appel/): the live view of a tab in a call, whole, in a small window without a frame that stays
// above the others (Page.lendView: nothing loads again, nothing is captured, no new permission), so that the site's own microphone, camera and hang up
// buttons keep working. The window's own page is the band above it (src/renderer/CallWindow.tsx): it moves the window, brings the tab back or closes.
// Closing never hangs up: the view goes back to its tab as it is. One floating window at a time, video or call, for the whole group of windows.
// A page that is in no call goes there too (board L04): its own sizes and place, a band with its title, its site and its sound, and once the question
// « Toujours pour ce site ? » under it.

import { ipcMain, type BrowserWindow, type IpcMainEvent } from 'electron'
import { Channel } from '@shared/ipc'
import { CALL_WINDOW_MIN, callKey, callPageBounds, callWindowBounds, PAGE_WINDOW_MAX_WIDTH, PAGE_WINDOW_MIN, pageWindowBounds, parseCallCommand, type CallControl, type CallControlKind, type CallKey, type CallWindowState } from '@shared/call-window'
import { isMainFrameSender } from '@shared/surface-guard'
import { shutByLock } from './lock-gate'
import type { Rect } from '@shared/window-layout'
import type { KeyBindings, KeyLayout } from '@shared/keybindings'
import type { Page, ViewLoan } from '../engine/types'

/** The id of this window among the windows the engine attaches pages to. */
export const CALL_WINDOW_ID = 'call-window'

/** What the window needs of the window the tab is in (a `Browser`: browser-call.ts, `callOwner`). */
export interface CallOwner {
  /** The tab is shown in its window, selected; `focus` brings that window to the front. */
  showTab(tabId: string, focus: boolean): void
  /** The call of the tab is in the mini window, or no longer is: its row shows it and the place of its page says so. */
  callChanged(tabId: string, out: boolean): void
  siteOf(tabId: string): string
  spaceOf(tabId: string): string | undefined
  /** The appearance the space of the tab forces (`forcedScheme`); undefined when it follows the application. */
  schemeOf(tabId: string): 'light' | 'dark' | undefined
  /** The call the page of the tab is in, if it holds a live microphone or camera. */
  sessionOf(tabId: string): { since: number; commands: CallControl[] } | undefined
  /** Passes a gesture of the call to the site. */
  control(tabId: string, control: CallControlKind): void
  /** Lucium granted a screen share to a page of the group. */
  screenShared(): boolean
  windowBounds(): Rect | null
  /** The sidebar of the window of the tab is at its right. */
  sidebarRight(): boolean
  /** The title of the tab and its sound, for the band of a page. */
  pageOf(tabId: string): { title: string; audible: boolean; muted: boolean }
  toggleMute(tabId: string): void
  /** The site to ask « Toujours pour ce site ? » about, remembered as asked from then on; null when there is nothing to ask. */
  offerSite(tabId: string): string | null
  /** « Toujours »: the site joins the list of the settings. */
  alwaysFloat(site: string): void
}

export interface CallWindowDeps {
  /** Makes the window (not shown) at `bounds`, its own page loaded with the band. */
  createWindow(bounds: Rect): BrowserWindow
  /** Windows by id, shared with the engine so that a page can be lent to one. */
  windows: Map<string, BrowserWindow>
  /** Webcontents allowed to call the privileged IPC: the band is one while it exists. */
  trusted: Set<number>
  /** The work area of the screen the window `near` is on (the main screen for null). */
  workArea(near: Rect | null): Rect
  platform: string
  /** The shortcuts the user gave: the ones that would hang up are kept from the menus. */
  bindings(): KeyBindings | undefined
  /** The layout of the keyboard as a window read it last: the menus pair a shortcut with the character typed, not with the place of the key. */
  layout(): KeyLayout | undefined
  /** What else floats goes back to its tab: one floating window at a time. */
  beforeOpen(): void
  /** Where the band's messages are listened to (Electron's ipcMain; a test gives its own). */
  ipc?: { on(channel: string, listener: (event: IpcMainEvent, ...args: unknown[]) => void): unknown }
}

/** `back` also shows the tab and raises its window; `quiet` only gives the view back (the call goes on either way). */
type Ending = 'back' | 'quiet'

interface Out {
  tabId: string
  page: Page
  owner: CallOwner
  win: BrowserWindow
  /** The appearance last told to the band. */
  scheme?: 'light' | 'dark' | undefined
  loan: ViewLoan
  /** « Compris » was clicked: no warning until the window is opened again. */
  dismissed: boolean
  /** The window has the sizes of a page that is in no call. */
  bare: boolean
  /** The site « Toujours pour ce site ? » is asked about, until it is answered. */
  ask: string | null
  over: boolean
}

/** A page that holds no camera, microphone or screen: its window names a page, not a call. */
const isBarePage = (page: Page): boolean => page.usesCapture?.() === false

export class CallWindow {
  private current: Out | null = null
  /** Where the window was last, and its size: the next one of the same kind opens there (in this session). */
  private readonly remembered: { call: Rect | null; page: Rect | null } = { call: null, page: null }

  constructor(private readonly deps: CallWindowDeps) {
    ;(deps.ipc ?? ipcMain).on(Channel.callWindowAction, (event, raw) => {
      // Only the band of the window that is out now, through its top frame, drives it.
      if (!isMainFrameSender(event)) return console.warn('[call] ignored a command of the mini window from a subframe')
      if (shutByLock(Channel.callWindowAction)) return
      const out = this.current
      if (!out || out.win.isDestroyed() || out.win.webContents.id !== event.sender.id) return console.warn('[call] ignored a command for the mini window from another surface')
      const command = parseCallCommand(raw)
      if (!command) return console.warn('[call] ignored a command of the mini window that is not one')
      if (command.kind === 'back') this.end(out, 'back')
      else if (command.kind === 'close') this.end(out, 'quiet')
      // The band is drawn after its first snapshot: it asks for its state once it listens (one sent at load time would be lost).
      else if (command.kind === 'ready') this.push(out)
      else if (command.kind === 'mute') {
        out.owner.toggleMute(out.tabId)
        this.push(out)
      }
      else if (command.kind === 'always' || command.kind === 'no-thanks') {
        if (out.ask === null) return
        if (command.kind === 'always') out.owner.alwaysFloat(out.ask)
        out.ask = null
        this.layout(out)
        this.push(out)
      }
      else if (command.kind === 'control') {
        if (out.owner.sessionOf(out.tabId)?.commands.some((offered) => offered.kind === command.control)) out.owner.control(out.tabId, command.control)
      }
      else {
        out.dismissed = true
        this.layout(out)
        this.push(out)
      }
    })
  }

  /** The tab whose call is in the mini window, if any. */
  tab(): string | null {
    return this.current?.tabId ?? null
  }

  /** The window that is out now (the engine test reads it). */
  window(): BrowserWindow | null {
    return this.current?.win ?? null
  }

  /**
   * Takes the page of `tabId` into the mini window. False, and nothing changed for the tab, when the page cannot be lent (an error page, reader mode,
   * a page that is gone). A tab already there has its window brought forward. `byHand`: a person asked for it (a page may then offer its site).
   */
  open(owner: CallOwner, tabId: string, page: Page, byHand = true): boolean {
    if (this.current?.tabId === tabId) {
      this.show(true)
      return true
    }
    if (!page.lendView) return false
    this.deps.beforeOpen()
    if (this.current) this.end(this.current, 'quiet')
    const bare = isBarePage(page)
    const near = owner.windowBounds()
    const area = this.deps.workArea(near)
    const win = this.deps.createWindow(bare ? pageWindowBounds(area, this.remembered.page, near, owner.sidebarRight()) : callWindowBounds(area, this.remembered.call))
    // The window is made with the sizes of a call: a page may be narrower, and no wider than 640.
    if (bare) {
      win.setMinimumSize(PAGE_WINDOW_MIN.width, PAGE_WINDOW_MIN.height)
      win.setMaximumSize(PAGE_WINDOW_MAX_WIDTH, area.height)
    } else win.setMinimumSize(CALL_WINDOW_MIN.width, CALL_WINDOW_MIN.height)
    this.deps.windows.set(CALL_WINDOW_ID, win)
    let out: Out | null = null
    const loan = page.lendView(CALL_WINDOW_ID, (why) => {
      if (why !== 'gone') console.info(`[call] the mini window ends: the page of tab ${tabId} ${why === 'crashed' ? 'crashed' : 'went to another document'}`)
      if (out) this.end(out, 'quiet')
    })
    if (!loan) {
      this.deps.windows.delete(CALL_WINDOW_ID)
      win.destroy()
      return false
    }
    out = { tabId, page, owner, win, loan, dismissed: false, bare, ask: bare && byHand ? owner.offerSite(tabId) : null, over: false }
    const self = out
    this.current = out
    this.deps.trusted.add(win.webContents.id)
    // Above the other windows, on every desktop of the Mac. Not above an application in full screen (see FloatingVideo.pin).
    win.setAlwaysOnTop(true, 'floating')
    win.setVisibleOnAllWorkspaces(true, { skipTransformProcessType: true })
    this.layout(out)
    win.on('resize', () => {
      this.layout(self)
      this.remember(self)
    })
    win.on('move', () => this.remember(self))
    // Closed by something else than its band (the system, the application quits): the view is taken out before the window goes.
    win.on('close', () => this.end(self, 'quiet'))
    win.on('closed', () => this.end(self, 'quiet'))
    win.webContents.on('before-input-event', (event, input) => {
      if (this.key(self, input, 'band')) event.preventDefault()
    })
    loan.watchKeys?.((input) => this.key(self, input, 'page'))
    owner.callChanged(tabId, true)
    // Shown without taking the focus: the user goes on in the window they were in.
    win.showInactive()
    return true
  }

  /** The window comes back in front of the others; `focus` gives it the keyboard (« Montrer la mini-fenêtre »). */
  show(focus: boolean): void {
    const out = this.current
    if (!out || out.win.isDestroyed()) return
    if (out.win.isMinimized()) out.win.restore()
    if (focus) {
      out.win.show()
      out.win.focus()
      out.win.webContents.focus()
    } else out.win.showInactive()
    out.win.moveTop()
  }

  /** « Ramener l'appel ici », from the window of the tab. */
  back(tabId: string): void {
    if (this.current?.tabId === tabId) this.end(this.current, 'back')
  }

  /** The tab leaves its window, or something else floats: the view goes back without anything being shown. */
  release(tabId?: string): void {
    if (this.current && (tabId === undefined || this.current.tabId === tabId)) this.end(this.current, 'quiet')
  }

  /** The lock changed: a call it hides goes back behind it. */
  releaseLocked(hidden: (spaceId: string | undefined) => boolean): void {
    if (this.current && hidden(this.current.owner.spaceOf(this.current.tabId))) this.end(this.current, 'quiet')
  }

  /** A screen share was just granted: the warning appears if it was not dismissed. */
  shareChanged(): void {
    const out = this.current
    if (!out) return
    this.layout(out)
    this.push(out)
  }

  /** The call of the tab in the window started, changed or ended, or its title or its sound did: the band and the row under the page follow. */
  sessionChanged(tabId: string): void {
    const out = this.current
    if (!out || out.tabId !== tabId) return
    this.layout(out)
    this.push(out)
  }

  private key(out: Out, input: CallKey, from: 'band' | 'page'): boolean {
    const what = callKey(input, this.deps.platform, this.deps.bindings(), this.deps.layout())
    if (out.over || what === null) return false
    if (what === 'swallow') return true
    if (what === 'close') this.end(out, 'quiet')
    else if (from === 'page') out.win.webContents.focus()
    else out.loan.focus?.()
    return true
  }

  private warns(out: Out): boolean {
    return !out.dismissed && out.owner.screenShared()
  }

  /** A page given the camera or the microphone while it is out (a waiting room) is a call from then on: no maximum, the minimum of a call. */
  private resizeForCall(out: Out): void {
    if (!out.bare || isBarePage(out.page)) return
    out.bare = false
    out.win.setMaximumSize(0, 0)
    out.win.setMinimumSize(CALL_WINDOW_MIN.width, CALL_WINDOW_MIN.height)
    const bounds = out.win.getBounds()
    if (bounds.width < CALL_WINDOW_MIN.width || bounds.height < CALL_WINDOW_MIN.height) out.win.setBounds(callWindowBounds(this.deps.workArea(bounds), bounds))
  }

  private layout(out: Out): void {
    if (out.over || out.win.isDestroyed()) return
    this.resizeForCall(out)
    const { width, height } = out.win.getContentBounds()
    const bare = isBarePage(out.page)
    out.loan.place(callPageBounds(width, height, this.warns(out), (out.owner.sessionOf(out.tabId)?.commands.length ?? 0) > 0, bare, bare && out.ask !== null))
  }

  /** The theme of a space may have changed: the band is told only when the appearance it was drawn with no longer holds. */
  themeChanged(): void {
    const out = this.current
    if (out && out.owner.schemeOf(out.tabId) !== out.scheme) this.push(out)
  }

  private push(out: Out): void {
    if (out.over || out.win.isDestroyed() || out.win.webContents.isDestroyed()) return
    out.scheme = out.owner.schemeOf(out.tabId)
    const session = out.owner.sessionOf(out.tabId)
    const state: CallWindowState = { site: out.owner.siteOf(out.tabId), warning: this.warns(out), ...(out.scheme ? { scheme: out.scheme } : {}), ...(isBarePage(out.page) ? { page: true as const, ...out.owner.pageOf(out.tabId), ...(out.ask === null ? {} : { ask: out.ask }) } : {}), ...(session ? { since: session.since, commands: session.commands } : {}) }
    out.win.webContents.send(Channel.callWindowState, state)
  }

  private remember(out: Out): void {
    if (!out.over && !out.win.isDestroyed()) this.remembered[isBarePage(out.page) ? 'page' : 'call'] = out.win.getBounds()
  }

  private end(out: Out, how: Ending): void {
    if (out.over) return
    out.over = true
    if (this.current === out) this.current = null
    out.loan.giveBack()
    if (this.deps.windows.get(CALL_WINDOW_ID) === out.win) this.deps.windows.delete(CALL_WINDOW_ID)
    if (!out.win.isDestroyed()) {
      this.deps.trusted.delete(out.win.webContents.id)
      out.win.destroy()
    }
    out.owner.callChanged(out.tabId, false)
    if (how === 'back') out.owner.showTab(out.tabId, true)
  }
}
