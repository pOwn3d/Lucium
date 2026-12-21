// The card of a hovered tab, as the window holds it: it is drawn in a view of its own beside the sidebar, over the page (renderer/tab-card.tsx), since
// nothing the sidebar draws can go beyond its own view. The sidebar says which row the pointer rests on; this says where the view goes and what the card
// offers, and runs what is clicked on it. No Electron here: the window gives the view and the menus.

import { TAB_CARD_FIRST_SIZE, parseTabCardRequest, parseTabCardRun, parseTabCardSize, tabCardBounds, tabCardSlots, type TabCardRequest, type TabCardSize } from '@shared/tab-card'
import type { TabCardSnapshot } from '@shared/ipc'
import type { MenuItemConstructorOptions } from 'electron'
import { underButton, type TabCardCommandEntry } from './tab-card-actions'

type Box = { x: number; y: number; width: number; height: number }
/** An entry of a menu of the card: the menu drawn by Lucium reads its icon (drawn-context-menu.ts), the system's menu ignores it. */
type DrawnItem = MenuItemConstructorOptions & { glyph?: string }

export interface TabCardDeps {
  /** The zoom of the interface. */
  zoom(): number
  contentSize(): { width: number; height: number }
  /** The floating copy of the sidebar, while it lives: its id and where it lies in the window. */
  floating(): { id: number; x: number; y: number } | null
  /** The id of the interface of the window (the sidebar in its place). */
  baseId(): number
  /** The id of the view of the card, while it lives. */
  viewId(): number | undefined
  /** What the card of the tab offers; null when there is none to give (tab gone, space locked). For the card of a closed folder (`folder`): no button, and null once the folder is gone, open or locked. */
  commands(id: string, folder?: boolean): TabCardCommandEntry[] | null
  /** The card of the folder `folderId` shows the tab `tabId`: the tab is put on screen if it is in that folder, and the folder stays as it is. */
  openTab(folderId: string, tabId: string): void
  /** The view must be laid again and every surface told. */
  changed(): void
  /** The pointer is on the card of the floating sidebar, or has left it: the sidebar stays with it, as for the sidebar's own edge. */
  hotEdge(inside: boolean): void
  focusCard(): void
  focusSidebar(floating: boolean): void
  /** Shows a menu at `at` (points of the window), and calls `closed` when it goes. */
  menu(items: MenuItemConstructorOptions[], at: { x: number; y: number }, closed: () => void): void
  share(item: NonNullable<TabCardCommandEntry['share']>, at: { x: number; y: number }): void
  chooseActions(): void
  /** The label and the other words of the fifth place's menu. */
  chooseLabel(): string
}

interface Open {
  request: TabCardRequest
  floating: boolean
  commands: TabCardCommandEntry[]
  hovered: boolean
  keyboard: boolean
  menu: boolean
  /** The sidebar let it go while the pointer or a menu held it: it goes once neither does. */
  released: boolean
}

export class TabCardHost {
  private open: Open | null = null
  /** The last size the card told: the next one is laid at it until it says its own. */
  private size: TabCardSize = TAB_CARD_FIRST_SIZE
  private dismissed: { count: number; tabId?: string } = { count: 0 }

  constructor(private readonly deps: TabCardDeps) {}

  isOpen(): boolean {
    return this.open !== null
  }

  /** A menu of the card is open above it: the card is then not raised again over the other views. */
  hasMenu(): boolean {
    return this.open?.menu === true
  }

  /** The sidebar (`sender`) wants a card, moves it, or (null) no longer wants it. */
  set(raw: unknown, sender: number): void {
    if (raw === null) {
      const open = this.open
      if (!open || !this.isSidebar(sender, open.floating)) return
      // The sidebar lost the keyboard to the card (a click on it) or to its menu: that is not leaving it.
      if (open.hovered || open.menu || open.keyboard) open.released = true
      else this.close()
      return
    }
    const request = parseTabCardRequest(raw)
    const floating = this.deps.floating()?.id === sender
    if (!request || (!floating && sender !== this.deps.baseId())) return console.warn('[tab card] ignored a request that is not one of the sidebar’s')
    const commands = this.deps.commands(request.tabId, request.folder)
    if (!commands) return this.close()
    const same = this.open?.request.tabId === request.tabId && this.open.request.folder === request.folder
    this.open = { request, floating, commands, hovered: same && this.open!.hovered, keyboard: false, menu: false, released: false }
    this.deps.changed()
  }

  private isSidebar(sender: number, floating: boolean): boolean {
    return floating ? this.deps.floating()?.id === sender : sender === this.deps.baseId()
  }

  close(): void {
    if (!this.open) return
    this.open = null
    this.deps.changed()
  }

  /** The card goes by its own doing (a command, Escape): the sidebar is told, and after Escape gives the keyboard back to the row of `tabId`. */
  dismiss(tabId?: string): void {
    const open = this.open
    if (!open) return
    this.dismissed = { count: this.dismissed.count + 1, ...(tabId !== undefined ? { tabId } : {}) }
    this.open = null
    if (tabId !== undefined) this.deps.focusSidebar(open.floating)
    this.deps.changed()
  }

  escape(sender: number): void {
    if (this.fromView(sender) && this.open) this.dismiss(this.open.request.tabId)
  }

  /** The card has no place any more (a sheet, a page in full screen, no sidebar): it goes, and nothing is laid again for it. */
  drop(): void {
    this.open = null
  }

  /** Only the view of the card says its size, the pointer and the clicks. */
  private fromView(sender: number): boolean {
    if (sender === this.deps.viewId()) return true
    console.warn('[tab card] ignored a message from another surface than the view of the card')
    return false
  }

  setSize(raw: unknown, sender: number): void {
    if (!this.fromView(sender)) return
    const size = parseTabCardSize(raw)
    if (!size || (size.width === this.size.width && size.height === this.size.height)) return
    this.size = size
    if (this.open) this.deps.changed()
  }

  pointer(inside: unknown, sender: number): void {
    const open = this.open
    if (!this.fromView(sender) || !open || open.hovered === (inside === true)) return
    open.hovered = inside === true
    if (open.floating) this.deps.hotEdge(open.hovered)
    if (!open.hovered && open.released && !open.menu) return this.close()
    this.deps.changed()
  }

  /** The sidebar gives the keyboard to the card (Tab on the row the card is of). */
  focus(sender: number): void {
    const open = this.open
    if (!open || !this.isSidebar(sender, open.floating)) return
    open.keyboard = true
    this.deps.focusCard()
    this.deps.changed()
  }

  /** The focus has left the view of the card (a click elsewhere, another application): the keyboard holds the card no more. Its own menu taking it is not leaving. */
  blur(sender: number): void {
    const open = this.open
    if (!this.fromView(sender) || !open || !open.keyboard || open.menu) return
    open.keyboard = false
    if (open.released && !open.hovered) return this.close()
    this.deps.changed()
  }

  /** The commands of the card are those of the tab as it is now: a sound that starts, a page that falls asleep. */
  refresh(): boolean {
    if (!this.open) return false
    const commands = this.deps.commands(this.open.request.tabId, this.open.request.folder)
    if (commands) this.open.commands = commands
    else this.open = null
    return !commands
  }

  snapshot(): { tabCard?: TabCardSnapshot; tabCardDismissed?: { count: number; tabId?: string } } {
    const open = this.open
    return {
      ...(open ? { tabCard: { tabId: open.request.tabId, ...(open.request.folder ? { folder: true as const } : {}), entries: open.commands.map(({ id, label, keys }) => ({ id, label, ...(keys ? { keys } : {}) })), held: open.hovered || open.keyboard || open.menu, side: open.request.side, keyboard: open.keyboard, menu: open.menu } } : {}),
      ...(this.dismissed.count > 0 ? { tabCardDismissed: this.dismissed } : {})
    }
  }

  /** The box of the view, in points of the window; null while there is no card. */
  bounds(): Box | null {
    const open = this.open
    if (!open) return null
    const floating = open.floating ? this.deps.floating() : null
    return tabCardBounds({ request: open.request, origin: floating ?? { x: 0, y: 0 }, k: this.deps.zoom(), size: this.size, window: this.deps.contentSize() })
  }

  /** A click on a button of the card, or on an entry of its fifth place. The command is looked up again among those the tab has now. */
  run(raw: unknown, sender: number): void {
    if (!this.fromView(sender)) return
    const message = parseTabCardRun(raw)
    const open = this.open
    if (!message || !open || message.tabId !== open.request.tabId) return console.warn('[tab card] ignored a command that is not of the card on screen')
    this.refresh()
    if (!this.open) return this.deps.changed()
    if (open.request.folder) {
      // The card of a folder has one gesture: showing one of its tabs. The folder checks that the tab is in it.
      if (message.target === undefined) return console.warn('[tab card] ignored a command on the card of a folder')
      this.dismiss()
      return this.deps.openTab(open.request.tabId, message.target)
    }
    const view = this.bounds()!
    const at = message.anchor ? underButton(view, message.anchor, this.deps.zoom()) : { x: view.x, y: view.y }
    if (message.command === 'more') {
      const { more } = tabCardSlots(this.open.commands.filter((entry) => entry.id !== 'close'))
      if (more.length === 0) return
      return this.showMenu(
        [
          ...more.map((entry): DrawnItem => ({ label: entry.label, ...(entry.glyph ? { glyph: entry.glyph } : {}), ...(entry.submenu ? { submenu: entry.submenu } : { click: () => this.perform(entry, at) }) })),
          { type: 'separator' },
          { label: this.deps.chooseLabel(), glyph: 'settings', click: () => { this.dismiss(); this.deps.chooseActions() } }
        ] as DrawnItem[],
        at
      )
    }
    const entry = this.open.commands.find((one) => one.id === message.command)
    if (!entry) return console.warn(`[tab card] the tab has no command « ${message.command} » any more`)
    if (entry.submenu) return this.showMenu(entry.submenu, at)
    this.perform(entry, at)
  }

  /** The card stays while its menu is open; an entry chosen in it closes the card, a menu left without a choice does not. */
  private showMenu(items: MenuItemConstructorOptions[], at: { x: number; y: number }): void {
    const open = this.open!
    open.menu = true
    this.deps.changed()
    const chosen = (item: MenuItemConstructorOptions): MenuItemConstructorOptions => {
      if (Array.isArray(item.submenu)) return { ...item, submenu: item.submenu.map(chosen) }
      const click = item.click as (() => void) | undefined
      return click ? { ...item, click: () => { this.dismiss(); click() } } : item
    }
    this.deps.menu(items.map(chosen), at, () => {
      if (this.open !== open) return
      open.menu = false
      if (open.released && !open.hovered) return this.close()
      this.deps.changed()
    })
  }

  private perform(entry: TabCardCommandEntry, at: { x: number; y: number }): void {
    // The card goes first: what the command opens (a sheet, the command bar) takes the keyboard after it.
    this.dismiss()
    if (entry.share) this.deps.share(entry.share, at)
    else entry.run?.()
  }
}
