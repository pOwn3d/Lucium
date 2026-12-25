// The buttons of the extensions in a mini window and in a web application window: which ones such a window offers, the menu of its button, and what the
// extension runtime is told of the window (so that a popup opened from it acts on its page, not on the tab of the main window).

import { BrowserWindow, type WebContentsView } from 'electron'
import { placePinned, placeRows, type ExtensionPlace } from '@shared/extension-places'
import { Channel, type LittleState } from '@shared/ipc'
import type { SidebarState } from '@shared/model'
import type { Engine } from '../engine/types'

export interface PlaceWindow {
  pageId: string
  profileId: string
  place: ExtensionPlace
  /** Address and title of the page shown: what a shortcut of an extension hands to it. */
  url: string
  title: string
}

export interface PlaceDeps {
  engine: Engine
  state: () => SidebarState
}

/** The state the header of the window draws from; undefined when it offers nothing, or its page is not a tab for the extensions (a private or container page). */
export function placeButtons(deps: PlaceDeps, window: PlaceWindow): LittleState['extensions'] {
  const { settings } = deps.state()
  if (Object.keys(settings.extensionPlaces ?? {}).length === 0) return undefined
  const rows = placeRows(deps.engine.listExtensions(), window.profileId, settings.extensionPlaces, window.place, settings.unpinnedExtensions)
  if (rows.length === 0) return undefined
  const tab = deps.engine.tabNumberOf(window.pageId)
  if (tab === undefined) return undefined
  return { partition: `persist:profile-${window.profileId}`, tab, pinned: placePinned(rows), offered: rows.map((row) => row.id) }
}

/** One row per offered extension, with whether it can act on the site shown. */
export function placeMenu(deps: PlaceDeps, window: PlaceWindow): NonNullable<LittleState['extensionMenu']> {
  const shown = placeButtons(deps, window)
  if (!shown) return []
  const rows = new Map(placeRows(deps.engine.listExtensions(), window.profileId, deps.state().settings.extensionPlaces, window.place, deps.state().settings.unpinnedExtensions).map((row) => [row.id, row]))
  return shown.offered.map((id) => {
    const row = rows.get(id)
    return { id, name: row?.name ?? id, iconUrl: row?.iconUrl, active: deps.engine.mayActOnTab(id, shown.tab) }
  })
}

export interface PopoverDeps extends PlaceDeps {
  trusted: Set<number>
  /** The view of the popover (the window UI loaded with `ext=1`); this class places and shows it. */
  createView: (windowId: string) => WebContentsView
  manage: () => void
}

/** How long after its window lost the focus the popover goes, when the focus has not come back (as the space picker). */
const BLUR_MS = 150

/**
 * The popover of the button: a transparent view over the whole window, like the space picker. A click on an extension hands the page to it exactly as a
 * click on its icon does (the icons of the header are the library's `<browser-action-list>`, hidden ones included).
 */
export class PlacePopovers {
  private readonly views = new Map<string, WebContentsView>()

  constructor(private readonly deps: PopoverDeps) {}

  /** Whether this message comes from the popover of the window. */
  owns(window: string, senderId: number): boolean {
    return this.views.get(window)?.webContents.id === senderId
  }

  /** The commands of the button and of its popover; false for any other one. `base` is the state of the window. */
  handle(command: string, window: PlaceWindow, win: BrowserWindow, base: LittleState): boolean {
    const id = window.pageId
    if (command === 'extensions-menu') {
      if (this.views.has(id)) this.close(id, win)
      else this.open(window, win)
    } else if (command === 'extensions-close') this.close(id, win)
    else if (command === 'extensions-manage') {
      this.close(id, win)
      this.deps.manage()
    } else if (command === 'extensions-ready') this.send(window, win, base)
    else if (command.startsWith('extension-open:')) {
      const chosen = command.slice('extension-open:'.length)
      // Only what the popover offers now: the id comes from a message.
      if (!placeButtons(this.deps, window)?.offered.includes(chosen)) console.warn('[extensions] refused to open an extension this window does not offer')
      else {
        this.close(id, win)
        void openFromMenu(this.deps, win, chosen)
      }
    } else return false
    return true
  }

  private open(window: PlaceWindow, win: BrowserWindow): void {
    if (win.isDestroyed() || placeMenu(this.deps, window).length === 0) return
    const view = this.deps.createView(window.pageId)
    this.views.set(window.pageId, view)
    this.deps.trusted.add(view.webContents.id)
    this.layout(window.pageId, win)
    view.webContents.focus()
  }

  /** Covers the window; added again so it stays above the page. */
  layout(id: string, win: BrowserWindow): void {
    const view = this.views.get(id)
    if (!view || win.isDestroyed()) return
    const { width, height } = win.getContentBounds()
    view.setBounds({ x: 0, y: 0, width, height })
    win.contentView.addChildView(view)
  }

  /** The state of the popover; with nothing left to offer, it goes. */
  send(window: PlaceWindow, win: BrowserWindow, base: LittleState): void {
    const view = this.views.get(window.pageId)
    if (!view || view.webContents.isDestroyed()) return
    const extensionMenu = placeMenu(this.deps, window)
    if (extensionMenu.length === 0) return this.close(window.pageId, win)
    view.webContents.send(Channel.littleState, { ...base, extensionMenu })
  }

  blurred(id: string, win: BrowserWindow): void {
    if (this.views.has(id)) setTimeout(() => !win.isDestroyed() && !win.isFocused() && this.close(id, win), BLUR_MS)
  }

  close(id: string, win: BrowserWindow): void {
    const view = this.views.get(id)
    if (!view) return
    this.views.delete(id)
    this.deps.trusted.delete(view.webContents.id)
    if (!win.isDestroyed()) win.contentView.removeChildView(view)
    if (!view.webContents.isDestroyed()) view.webContents.close()
  }
}

async function openFromMenu(deps: PlaceDeps, win: BrowserWindow, id: string): Promise<void> {
  try {
    await deps.engine.wakeExtension?.(id)
    if (win.isDestroyed()) return
    await win.webContents.executeJavaScript(
      `(() => {
        const list = document.querySelector('browser-action-list')
        const b = list?.shadowRoot?.getElementById(${JSON.stringify(id)})
        const anchor = document.querySelector('[data-ext-anchor]')?.getBoundingClientRect()
        if (!b || !anchor) return false
        window.browserAction.activate(b.partition || '_self', { eventType: 'click', extensionId: b.id, tabId: b.tab, alignment: b.alignment, anchorRect: { x: anchor.left, y: anchor.top, width: anchor.width, height: anchor.height } })
        return true
      })()`
    ).then((found) => {
      if (!found) console.warn(`[extensions] ${id} has no button in this window`)
    })
  } catch (error) {
    console.warn(`[extensions] ${id} could not be opened from its window:`, error instanceof Error ? error.message : String(error))
  }
}

// ---- what the extension runtime is told ----

/** Each manager of such windows (the mini windows, the web applications) says here which page a window of its own shows. */
const providers = new Set<(windowId: number) => PlaceWindow | undefined>()

export function registerPlaceWindows(provider: (windowId: number) => PlaceWindow | undefined): () => void {
  providers.add(provider)
  return () => void providers.delete(provider)
}

/** The number of the tab a window of this kind shows, when it offers an extension at all; `profileId` absent: of any profile. */
export function placeTabOf(deps: PlaceDeps, windowId: number, profileId?: string): number | undefined {
  for (const provider of providers) {
    const window = provider(windowId)
    if (!window || (profileId !== undefined && window.profileId !== profileId)) continue
    return placeButtons(deps, window)?.tab
  }
  return undefined
}

/**
 * A shortcut of an extension pressed while a mini window or a web application is in front: the profile of its page and, when the extension is offered
 * there, that page. Undefined when the window in front is of another kind.
 */
export function placeCommandTarget(deps: PlaceDeps, extensionId: string): { profileId: string; windowId: number; tab?: { id: number; url: string; title: string } } | undefined {
  const windowId = BrowserWindow.getFocusedWindow()?.id
  if (windowId === undefined) return undefined
  for (const provider of providers) {
    const window = provider(windowId)
    if (!window) continue
    const shown = placeButtons(deps, window)
    const tab = shown?.offered.includes(extensionId) ? { id: shown.tab, url: window.url, title: window.title } : undefined
    return { profileId: window.profileId, windowId, tab }
  }
  return undefined
}
