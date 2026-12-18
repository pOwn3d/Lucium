// A layer of the class Browser (browser.ts; the order of the layers: docs/architecture.md). The snapshot of the window sent to its interface,
// and the facts of the menus.

import { callLabel, mayGoToMiniWindow, offersCall, type CallChoice } from '@shared/call-window'
import { getLockService } from '../lock-service'
import { tabName } from '@shared/model'
import { hostOf } from '@shared/url'
import { Channel } from '@shared/ipc'
import type { RuntimeState, TabItem } from '@shared/model'
import { getLanguage } from '@shared/i18n'
import { targetLanguage } from '@shared/translate-local'
import { translateOffer } from '@shared/translate-quick'
import { floatingNeedsSnapshot, overlayNeedsSnapshot } from '@shared/snapshot-delivery'
import { soundFact, type MenuFacts } from '@shared/menu-state'
import { activeTab, splitFor } from '@shared/sidebar'
import { batterySaver } from './battery-saver'
import { BrowserAnnotation } from './browser-annotation'

export abstract class BrowserPublish extends BrowserAnnotation {
  /**
   * Tells every window that shows these tabs: the runtime state of a tab (loading, sound) and the downloads are not the same in each. While an
   * event of a page that is not on screen is handled (`onPageUpdate`), the windows are told a moment later, with what follows it (publish-queue.ts).
   */
  protected publish(): void {
    // The number on the Dock icon follows what the windows are told (only the main window has one, while its setting is on).
    this.leader.dockBadge?.refresh()
    const soon = this.leader.backgroundEvents > 0
    for (const browser of this.group) {
      if (soon) browser.publishQueue.soon()
      else browser.publishQueue.request()
    }
  }

  /** What the UI shows of each tab's life: its own, plus that of the tabs that live in the other windows. */
  protected runtimeOfGroup(): RuntimeState {
    if (this.group.size <= 1) return this.runtime
    const tabs: RuntimeState['tabs'] = {}
    for (const browser of [this, ...[...this.group].filter((b) => b !== this)]) {
      for (const [id, info] of Object.entries(browser.runtime.tabs)) {
        const known = tabs[id]
        // This window's own entry first; a tab it holds asleep may be awake in another window, and then it is shown awake.
        if (!known || (info.awake && !known.awake)) tabs[id] = info
      }
    }
    return { ...this.runtime, tabs }
  }

  /** The tabs in « Aperçu mobile » are marked in the snapshot: the interface says so beside their page. */
  protected withPhoneMarks(runtime: RuntimeState): RuntimeState {
    if (this.leader.phoneTabs.size === 0) return runtime
    const tabs = { ...runtime.tabs }
    for (const id of this.leader.phoneTabs) {
      const info = tabs[id]
      const choice = this.leader.phoneChoices?.get(id)
      if (info) tabs[id] = { ...info, phonePreview: { zoom: this.pageZoomOf(id), ...(choice ? { device: choice.device } : {}), ...(choice?.landscape ? { landscape: true as const } : {}) } }
    }
    return { ...runtime, tabs }
  }

  /** The application menu rebuilds when what it shows of this window's page changes (back, forward, loading, a search in progress). */
  onPublish(listener: () => void): void {
    this.publishListeners.add(listener)
  }

  /** What the application menu greys out depending on the page: see `menuKey`. */
  menuFacts(): MenuFacts {
    const tab = activeTab(this.store.get())
    return {
      canGoBack: this.runtime.canGoBack || (tab !== undefined && this.backCloses(tab.id)),
      canGoForward: this.runtime.canGoForward,
      loading: tab ? this.runtime.tabs[tab.id]?.loading === true : false,
      finding: this.find !== null,
      scrollSynced: tab ? this.syncedSplits.has(splitFor(this.store.get(), tab.id)?.id ?? '') : false,
      saverAsked: batterySaver().askedByHand(),
      sound: soundFact(tab ? this.runtime.tabs[tab.id] : undefined),
      ...this.sidebarFact(),
      ...this.translateFact(tab),
      ...(tab && this.leader.phoneTabs.has(tab.id) ? { phonePreview: true as const } : {}),
      ...this.callsFact()
    }
  }

  /** The calls File offers a mini window for: nothing without one, so the key of a browser with no call is unchanged. */
  private callsFact(): Pick<MenuFacts, 'calls'> {
    const calls = this.callChoices()
    return calls.length > 0 ? { calls } : {}
  }

  /** The tabs of the group that are in a call and may go to the mini window (shared/call-window.ts `offersCall`): none from a private window. */
  callChoices(): CallChoice[] {
    const lock = getLockService()
    const out = this.leader.callWindow?.tab()
    const found: CallChoice[] = []
    for (const browser of this.leader.group) {
      for (const [tabId, page] of browser.pages) {
        if (page.usesCapture?.() !== true) continue
        const tab = browser.store.get().tabs.find((item) => item.id === tabId)
        if (!tab) continue
        const locked = lock?.isAppLocked() === true || lock?.isSpaceLocked(tab.spaceId) === true
        if (!offersCall({ capturing: true, privateWindow: browser.isPrivate(), privateTab: tab.private === true, locked })) continue
        found.push({ tabId, label: callLabel(tabName(tab), hostOf(tab.url)), out: tabId === out })
      }
    }
    return found
  }

  /** Whether the page of a tab, call or not, may go to the mini window (shared/call-window.ts `mayGoToMiniWindow`): a tab with a live page. */
  pageMayGo(tabId: string): boolean {
    const lock = getLockService()
    for (const browser of this.leader.group) {
      if (!browser.pages.has(tabId)) continue
      const tab = browser.store.get().tabs.find((item) => item.id === tabId)
      if (!tab) continue
      const locked = lock?.isAppLocked() === true || lock?.isSpaceLocked(tab.spaceId) === true
      return mayGoToMiniWindow({ url: tab.url, privateWindow: browser.isPrivate(), privateTab: tab.private === true, locked })
    }
    return false
  }

  /** What the menu of a tab offers for the mini window: to take its call or its page out, to bring it back, or nothing. */
  callEntry(tabId: string): 'move' | 'move-page' | 'back' | 'back-page' | null {
    if (this.leader.callWindow?.tab() === tabId) {
      const page = [...this.leader.group].map((browser) => browser.pages.get(tabId)).find((found) => found !== undefined)
      return page?.usesCapture?.() === false ? 'back-page' : 'back'
    }
    if (this.callChoices().some((call) => call.tabId === tabId)) return 'move'
    return this.pageMayGo(tabId) ? 'move-page' : null
  }

  /** What File offers to translate on the page on screen: nothing for a page in the target language (the common case leaves the key as it was). */
  private translateFact(tab: TabItem | undefined): Pick<MenuFacts, 'translate'> {
    const settings = this.store.get().settings
    const offer = tab ? translateOffer(settings.translateLocal, tab.url, this.runtime.tabs[tab.id], targetLanguage(settings, getLanguage())) : null
    return offer ? { translate: { state: offer.state, to: offer.to } } : {}
  }

  /** The sidebar of this window for the menu's key: nothing for the full sidebar at the left, the case of every window that changed nothing. */
  private sidebarFact(): Pick<MenuFacts, 'sidebar'> {
    const { right, docked } = this.placement()
    if (!right && !docked) return {}
    return { sidebar: right ? (docked ? 'right-docked' : 'right') : 'left-docked' }
  }

  protected publishHere(): void {
    for (const listener of this.publishListeners) listener()
    // What the card of a tab offers is worked out before the snapshot that carries it; a tab that went takes its card off the window.
    if (this.tabCard?.refresh()) this.layout()
    const snapshot = this.snapshot()
    // The floating sidebar draws nothing while it is hidden: it is sent the snapshot only while it shows, and once more when it stops.
    const showingNow = snapshot.floating !== undefined
    const targets = [this.win.webContents, ...this.surfaces.values()]
    // A view made while it already shows asks for the snapshot itself once its page has loaded (Channel.getSnapshot).
    const floatingView = this.floating.current()
    if (floatingView && floatingNeedsSnapshot(showingNow, this.floatingShown)) targets.push(floatingView.webContents)
    this.floatingShown = showingNow
    // The view of the messages draws nothing while no notice shows: it is sent the snapshot while one does, and once more when it ends.
    const messagesView = this.messagesView?.current()
    if (messagesView && (snapshot.toast || this.messagesShown)) targets.push(messagesView.webContents)
    this.messagesShown = snapshot.toast !== null
    const cardView = this.tabCardView?.current()
    if (cardView && (snapshot.tabCard || this.tabCardShown)) targets.push(cardView.webContents)
    this.tabCardShown = snapshot.tabCard !== undefined
    // The layer of panels draws nothing while it is closed, and each snapshot cost it a whole read of the state: it is sent the snapshot only
    // while a panel is open, and the one it missed when the next panel opens (`sendMissedSnapshot`, from openOverlay).
    const overlayOpen = overlayNeedsSnapshot(this.overlayRequest !== null)
    if (overlayOpen) targets.push(this.overlay.webContents)
    this.overlayMissed = !overlayOpen
    for (const wc of targets) {
      if (!wc.isDestroyed()) wc.send(Channel.snapshot, snapshot)
    }
    // The Extensions page, in the tabs of this window that have it: the reduced snapshot, and only when it changed.
    this.internalPages.publish(snapshot, snapshot.lock?.appLocked === true)
  }

  /** Sends the layer of panels the state it was not sent while it was closed (see `publishHere`): before the panel that opens is shown over it. */
  protected sendMissedSnapshot(): void {
    if (!this.overlayMissed) return
    this.overlayMissed = false
    if (!this.overlay.webContents.isDestroyed()) this.overlay.webContents.send(Channel.snapshot, this.snapshot())
  }
}
