// The store of the tab « Boutique », as one window holds it: one native view for each tab of the Extensions page that asked for it, laid over that
// page at each layout of the window (a page like any other: the panels, the sheets and the command bar go above it). Made when the page asks, ended
// when the page asks no more or may not have it; hidden while its tab is not on screen.

import { storeViewBounds, type StoreViewRect } from '@shared/store-view'
import type { Page } from '../engine/types'

export interface StoreViewsDeps {
  /** A page on the store, made for this tab; null when it cannot be made (the page then offers the store in a tab). */
  create(tabId: string): Page | null
  /** The tab is still a live Extensions page, in an ordinary window, installing from the store is allowed and the application is unlocked. */
  allowed(tabId: string): boolean
  relayout(): void
}

export class StoreViews {
  private readonly views = new Map<string, { page: Page; rect: StoreViewRect }>()

  constructor(private readonly deps: StoreViewsDeps) {}

  /** The page of `tabId` asks for the store at `rect` (points, from its corner), or for no store (null). Answers whether it is drawn. */
  place(tabId: string, rect: StoreViewRect | null): boolean {
    const held = this.views.get(tabId)
    if (rect === null || !this.deps.allowed(tabId)) {
      this.close(tabId)
      return false
    }
    if (held) {
      // The page asks at each of its renders: the same place lays nothing out again.
      if (held.rect.x === rect.x && held.rect.y === rect.y && held.rect.width === rect.width && held.rect.height === rect.height) return true
      held.rect = rect
    } else {
      let page: Page | null
      try {
        page = this.deps.create(tabId)
      } catch (error) {
        console.warn('[webstore] the store cannot be drawn in the Extensions page, it is offered in a tab:', error)
        return false
      }
      if (!page) return false
      this.views.set(tabId, { page, rect })
    }
    this.deps.relayout()
    return true
  }

  /** At each layout: `shown` is where the pages of the tabs on screen are. */
  layout(shown: ReadonlyMap<string, StoreViewRect>): void {
    for (const [tabId, { page, rect }] of this.views) {
      if (!this.deps.allowed(tabId)) {
        this.close(tabId)
        continue
      }
      const room = shown.get(tabId)
      const bounds = room ? storeViewBounds(room, rect) : null
      if (bounds) page.show(bounds, 0)
      else page.hide()
    }
  }

  dispose(): void {
    for (const tabId of [...this.views.keys()]) this.close(tabId)
  }

  private close(tabId: string): void {
    const held = this.views.get(tabId)
    if (!held) return
    this.views.delete(tabId)
    held.page.destroy()
  }
}
