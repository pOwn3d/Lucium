// A layer of the class Browser (browser.ts; the order of the layers: docs/architecture.md). The pages of the tabs: their creation, their
// events, their adoption by another window, their end, and what follows a change of a page.


import type { PagePost } from '@shared/popup'
import { createPdfOcr } from './pdf-ocr-actions'
import { tellProtectedPlayback } from './protected-playback'
import type { PdfOcr } from '../ocr/pdf-ocr'
import type { PdfOcrState } from '@shared/pdf-ocr'
import { getLockService } from '../lock-service'
import { STORE_VIEW_URL, storeViewShows } from '@shared/store-view'
import { containerSessionKey } from '@shared/private-route'
import { ownSpaceWanted, takesSpace } from '@shared/video-space'
import type { SpaceOwner } from './video-space'
import { Menu, screen, shell } from 'electron'
import { hasSheet, onceWithoutSheet } from '../engine/window-sheets'
import { linkBubbleText } from '@shared/link-bubble'
import { copyTextOfImage } from './image-text'
import { LinkBubble } from './link-bubble'
import type { ClosedHistory, SidebarState, TabItem } from '@shared/model'
import { failedAfter } from '@shared/tab-state'
import { sameData } from '@shared/row-equality'
import type { UnreadReading } from '@shared/tab-messages'
import { isUnreadOff } from '@shared/unread-sites'
import { siteMuteRuleOf, siteMuteStep } from '@shared/muted-sites'
import { notificationClickTab } from '@shared/notification-click'
import { LEAVE_FULLSCREEN, fullscreenReported, type FullscreenStep } from '@shared/html-fullscreen'
import { parseCssColor } from '@shared/theme'
import { profileOfSpace, profileRecordsHistory } from '@shared/profiles'
import { tabHistory } from '../tab-history-store'
import { linkWindowDestination, type LinkDestination } from '@shared/little-modifier'
import { containerForUrl } from '@shared/containers'
import { isOwnSite } from '@shared/party'
import { httpsFallbackNotice } from '@shared/privacy'
import { SCREEN_RECORDING_SETTINGS_URL, screenSettingsLabel } from '@shared/display-media'
import { READ_THEME_COLORS_SCRIPT, pickThemeColor, type ThemeColorMeta } from '@shared/toolbar'
import { markUsed } from '@shared/profile-recovery'
import { activeTab, splitFor } from '@shared/sidebar'
import { notesFile } from '../notes-store'
import { remindSiteNotes } from './site-note-reminder'
import { paneTakesFocus } from '@shared/split'
import { hostOf, isNavigableUrl, resolveInput } from '@shared/url'
import { isInternalPageUrl } from '@shared/internal-page'
import { SAVER_CSS } from '@shared/battery-saver'
import { CERTIFICATE_NOTICE_MS, clientCertificateNotice } from './certificates'
import { isDeveloperUrl } from '@shared/developer-mode'
import type { Page, OpenedWindow, PageEvents, PageUpdate, WindowTaker } from '../engine/types'
import { autoplayModeFor, mustRebuildForAutoplay } from '@shared/autoplay'
import { batterySaver } from './battery-saver'
import { relayEvents } from './tab-transfer'
import { setBounded } from '@shared/bounded'
import { getPasswordService } from './password-service'
import { notifyPageDocument } from './page-annotate'
import { getLanguage, t } from '@shared/i18n'
import { targetLanguage } from '@shared/translate-local'
import { FULLSCREEN_LEAVE_TIMEOUT_MS, MEMORY_MAX, pageRelays, type ProfileHistoryLog } from './browser-base'
import { BrowserTools } from './browser-tools'
import { dayOf, visitOrigin } from '@shared/unused-permissions'
import { getPageIndex } from '../page-index'
import { drawnMenus } from './drawn-menu'
import { isSiteExcluded } from '@shared/sleep'
import { PAGE_INDEX_SCRIPT, PAGE_INDEX_SETTLE_MS, indexableUrl } from '@shared/page-index'

export abstract class BrowserPages extends BrowserTools {
  /** The window a page opened, while the tab for it is being made; `before` are the tabs that were there, none of which is that one. */
  private opening: { window: OpenedWindow; before: ReadonlySet<string> } | null = null

  /** The tab of an empty window a page opened and holds: its page is made of that window at once, even behind (see PageEvents.openScriptWindow). */
  private openScriptWindow(from: TabItem, window: OpenedWindow, disposition: 'foreground' | 'background'): void {
    this.openTabOfWindow(window, () => this.openTabFromPage(from, 'about:blank', disposition, true, true))
  }

  /** Runs the opening of a tab (`open`) and makes the page of the tab it made of `window`, at once, even behind. */
  private openTabOfWindow(window: OpenedWindow, open: () => void): void {
    const before = new Set(this.store.get().tabs.map((item) => item.id))
    this.opening = { window, before }
    try {
      open()
      const made = this.store.get().tabs.find((item) => !before.has(item.id))
      if (made) this.ensurePageOf(made)
    } finally {
      this.opening = null
    }
  }

  /** Where a window the page of this tab asked for goes: a mini window, a Glance or a tab (shared/little-modifier.ts). */
  private destinationOf(tab: TabItem, request: { url: string; disposition: 'foreground' | 'background' | 'peek' | 'little'; byPage: boolean; chromium?: string; features?: string }): LinkDestination {
    const current = this.store.get().tabs.find((item) => item.id === tab.id)
    // A mini window only where one can open (a private or guest window has no opener) and never from a private tab.
    return linkWindowDestination(
      { disposition: request.disposition, byPage: request.byPage, chromium: request.chromium, features: request.features, url: request.url, pageUrl: current?.url, privateTab: (current ?? tab).private === true, littleAvailable: this.littleOpener !== null && !this.isPrivate() },
      this.store.get().settings,
      isOwnSite
    )
  }

  /**
   * See PageEvents.takeWindow. A tab or a mini window that lives in the session of the page can be made of the window; a Glance cannot (yet). A
   * container rule for the address, a page in a container or a space moved to another profile since the page was made keeps the load by the address
   * (the engine would refuse the window).
   */
  private takeWindow(from: TabItem, request: { url: string; disposition: 'foreground' | 'background'; chromium?: string; features?: string }): WindowTaker | null {
    const tab = this.tabNow(from)
    const where = this.destinationOf(tab, { ...request, byPage: true })
    if (where === 'peek') return null
    const settings = this.store.get().settings
    const { url } = request
    if (where === 'little') {
      // The mini window makes its page in the profile of the space the link comes from, outside any container.
      const profile = this.store.get().spaces.find((space) => space.id === tab.spaceId)?.profileId ?? 'default'
      if (this.pageSession.get(tab.id) !== `profile:${profile}`) return null
      return {
        autoplay: autoplayModeFor(settings, url),
        ownSpace: false,
        take: (window) => this.littleOpener?.(url, { spaceId: tab.spaceId, from: this.windowBounds() }, window)
      }
    }
    // The container the new tab will be in, by the same choice as `openTabFromPage` and the reducer.
    const container = tab.private === true ? undefined : (this.inheritedContainer(tab, url).container ?? containerForUrl(settings, url))
    const { container: _opener, ...rest } = tab
    if (this.sessionKeyOf({ ...rest, url, ...(container !== undefined ? { container } : {}) }) !== this.pageSession.get(tab.id)) return null
    return {
      autoplay: autoplayModeFor(settings, url),
      ownSpace: this.preparesOwnSpace(),
      take: (window) => this.openTabOfWindow(window, () => this.openTabFromPage(tab, url, request.disposition, true))
    }
  }

  private storeViewCounter = 0

  protected ensurePage(tab: TabItem): Page {
    const existing = this.pages.get(tab.id)
    if (existing) return existing
    const space = this.store.get().spaces.find((s) => s.id === tab.spaceId)
    // A private tab (not in a private window, where every tab is) has its page in the private context, whatever space it sits in.
    const isolated = tab.private === true && !this.isPrivate()
    // A tab in a container has its page in the container's session, whatever space it sits in (the space's profile is left alone, as for a private tab).
    const container = this.containerKeyOf(tab)
    const adopt = this.opening && !this.opening.before.has(tab.id) ? this.opening.window : undefined
    if (adopt) this.opening = null
    this.creating.add(tab.id)
    let page: Page
    let made: Page | undefined
    try {
      const autoplay = autoplayModeFor(this.store.get().settings, tab.url)
      const engine = isolated ? this.privateContext(space?.profileId ?? 'default') : container !== '' ? this.containerContext(containerSessionKey(this.store.get().settings.profiles, container, space?.profileId ?? 'default')) : this.engine
      // The events of a page that was destroyed (and perhaps made again under the same id) come late: they say nothing about the tab any more (see `pageEvents`).
      const current = (): boolean => made === undefined || this.pages.get(tab.id) === made
      // Relayed: the page may go to another window as it is, and its events with it (see `adoptPage`).
      const relay = relayEvents(this.pageEvents(tab, current))
      page = engine.createPage({ id: tab.id, profileId: space?.profileId ?? 'default', windowId: this.options.windowId, autoplay, ...(adopt ? { adopt } : {}), ...(this.preparesOwnSpace() ? { ownSpace: true } : {}) }, relay.events)
      made = page
      pageRelays.set(page, relay.retarget)
      this.pages.set(tab.id, page)
      this.pageSession.set(tab.id, this.sessionKeyOf(tab))
      this.pageAutoplay.set(tab.id, autoplay)
      if (isolated) this.privatePages.add(tab.id)
      if (container !== '') this.pageContainer.set(tab.id, container)
      this.guardPage(tab.id)
      if (this.cycleWatching) page.watchKeys(this.cycleKey)
    } finally {
      this.creating.delete(tab.id)
    }
    // The page of a private tab leaves its space's profile alone: nothing is marked as used, no storage is expected on disk for it.
    if (!isolated && container === '') this.noteProfileUsed(space?.profileId)
    this.idleSince.set(tab.id, Date.now())
    this.runtime = {
      ...this.runtime,
      tabs: { ...this.runtime.tabs, [tab.id]: { loading: adopt?.taken !== true || tab.url !== 'about:blank', audible: false, muted: false, awake: true } }
    }
    // Before anything is loaded: a tab of a muted site is never heard.
    this.applySiteMute(tab.id, tab.url)
    const carried = this.carriedHistory.get(tab.id)
    this.carriedHistory.delete(tab.id)
    const history = this.reopened.take(tab)
    // Taken whatever follows: a list is offered once, to the first page the tab gets after its sleep.
    // At the first page of a launch, the list written by the last run (tab-history-store.ts) stands for it.
    const saved = this.isPrivate() ? undefined : tabHistory().take(tab, this.sessionKeyOf(tab))
    const slept = this.leader.slept.take(tab, this.sessionKeyOf(tab)) ?? saved
    // A page rebuilt for the autoplay rule goes back to where it was; a reopened tab goes back through the pages it had, and so does a tab that
    // wakes from a sleep that freed its page; otherwise the address.
    if (adopt?.taken) {
      // The page already holds the window Chromium made: it loads it itself (a form with its body), or the opener writes into it. Loading anything
      // here would replace that load.
    } else if (carried && page.restoreHistory(carried)) {
      // the rebuilt page keeps its own pages
    } else if (history ?? slept) this.restoreHistory(tab, page, (history ?? slept)!)
    else if (this.posting && !this.posting.before.has(tab.id) && this.posting.url === tab.url) {
      page.loadURL(tab.url, this.posting.post)
      this.posting = null
    } else {
      const later = this.laterLoads.get(tab.id)
      if (later?.url === tab.url) page.loadURL(tab.url, later.post)
      else page.loadURL(tab.url)
    }
    this.laterLoads.delete(tab.id)
    this.internalPages.reconcile()
    return page
  }

  /** The store of the tab « Boutique »: a page of the profile of the tab's space that is no tab, held to the store (shared/store-view.ts). */
  protected createStorePage(tabId: string): Page | null {
    const state = this.store.get()
    const tab = state.tabs.find((t) => t.id === tabId)
    if (!tab) return null
    const profileId = state.spaces.find((s) => s.id === tab.spaceId)?.profileId ?? 'default'
    const open = (url: string): void => {
      if (/^https?:\/\//i.test(url)) this.dispatch({ type: 'tab/open', url })
    }
    const noop = (): void => {}
    const page = this.engine.createPage(
      { id: this.pageId(`store-view-${++this.storeViewCounter}`), profileId, windowId: this.options.windowId, notATab: true, confine: { allows: storeViewShows, left: open } },
      { update: noop, openWindow: open, focused: noop, domReady: noop, found: noop, searchSelection: noop }
    )
    page.loadURL(STORE_VIEW_URL)
    return page
  }

  protected storeViewAllowed(tabId: string): boolean {
    const tab = this.store.get().tabs.find((t) => t.id === tabId)
    return (
      !this.isPrivate() &&
      this.store.get().settings.webStoreInstall &&
      getLockService()?.isAppLocked() !== true &&
      this.pages.has(tabId) &&
      tab !== undefined &&
      tab.private !== true &&
      tab.container === undefined &&
      isInternalPageUrl(tab.url)
    )
  }

  /**
   * A page keeps the autoplay mode it was made with, so a tab that goes on to a site with another mode gets a new page: it is built again
   * on the address it reached, with the history of the old one carried over (the cost is one more load of that page). Only the tab on screen:
   * a background tab gets the right mode when its page is made next. Two rebuilds of one tab are `AUTOPLAY_REBUILD_GAP_MS` apart at least.
   */
  private autoplayRebuildWanted(id: string): boolean {
    const tab = this.store.get().tabs.find((t) => t.id === id)
    if (!tab || !this.pages.has(id) || !this.visible.has(id) || this.creating.has(id)) return false
    return mustRebuildForAutoplay({ applied: this.pageAutoplay.get(id), wanted: autoplayModeFor(this.store.get().settings, tab.url), lastRebuildAt: this.autoplayRebuiltAt.get(id), now: Date.now() })
  }

  private rebuildForAutoplay(id: string): void {
    const page = this.pages.get(id)
    const tab = this.store.get().tabs.find((t) => t.id === id)
    if (!page || !tab || !this.autoplayRebuildWanted(id)) return
    const now = Date.now()
    setBounded(this.autoplayRebuiltAt, id, now, MEMORY_MAX)
    this.carriedHistory.set(id, page.navigationEntries())
    this.destroyPage(id)
    this.sync()
    // A page that was not made by the sync above (a window being closed…) must not carry the history of a page that is gone into a later one.
    this.carriedHistory.delete(id)
  }

  /** A reopened tab goes back through its pages; when the engine cannot replay them the tab opens at its address, as before. */
  private restoreHistory(tab: TabItem, page: Page, history: ClosedHistory): void {
    void page.restoreClosedHistory(history.entries, history.index).catch((error: unknown) => {
      console.warn(`[archive] the pages of tab ${tab.id} could not be restored:`, (error as Error).message)
      try {
        // A page that failed to load still has its entries: only an empty list needs the address.
        if (page.navigationEntries().entries.length === 0) page.loadURL(tab.url)
      } catch (gone) {
        console.warn(`[archive] tab ${tab.id} was closed before its address could be loaded:`, (gone as Error).message)
      }
    })
  }

  /** The first page of a profile marks it as used: its storage is expected on disk from now on (see profile-recovery.ts). */
  protected noteProfileUsed(profileId: string | undefined): void {
    if (!profileId || this.isPrivate() || markUsed(this.store.get().settings.usedProfiles, profileId) === this.store.get().settings.usedProfiles) return
    // Not now: a page is created while the state is being applied to the windows.
    queueMicrotask(() => this.dispatch({ type: 'profile/used', id: profileId }))
  }

  /** `current` tells whether the page these events belong to is still the tab's page: a page that was destroyed keeps reporting for a while (`close()` is asynchronous). */
  private pageEvents(tab: TabItem, current: () => boolean = () => true): PageEvents {
    return {
      update: (patch) => {
        if (current()) this.onPageUpdate(tab.id, patch)
        // A new address is a new document for the annotation of the page (its layer starts again): see shell/page-annotate.ts.
        const page = this.pages.get(tab.id)
        if (current() && patch.url !== undefined && page) notifyPageDocument(tab.id, page)
      },
      mediaChanged: () => {
        if (current()) this.mediaChanged(tab.id)
      },
      fullscreen: (on) => {
        if (current()) this.htmlFullscreen(tab.id, on)
      },
      hoverLink: (url) => {
        if (current()) this.hoverLink(tab.id, url)
      },
      // The page closed itself: the tab goes with it, as a window closes when its page calls window.close().
      closed: () => this.dispatch({ type: 'tab/close', id: tab.id }),
      httpsFallback: (host) => this.showToast(httpsFallbackNotice(host)),
      authenticate: (challenge) => this.authenticate(tab.id, challenge),
      promptDialog: (request, signal) => this.askPrompt(tab.id, request, signal),
      askLeave: (site) => this.askLeave(tab.id, site),
      askShare: (ask) => this.askShare(tab.id, ask),
      shareableTabs: () => this.shareableTabsFor(tab.id),
      tabShared: (tabId, site) => this.tabShared(tabId, { site, tabId: tab.id }),
      // A form with a password was submitted (the page bridge exists only while the password manager is on, and never in a private context).
      passwordSubmitted: (frameUrl, submission) => getPasswordService()?.submitted(this.passwordWindow(), { tabId: tab.id, privateTab: tab.private === true, frameUrl, untrustedCertificate: this.runtime.tabs[tab.id]?.untrustedCertificate === true }, submission),
      externalLinkFailed: (scheme) => this.showToast(t('browser.aucune-application-n-a-pu-ouvrir-ce-lien-scheme', { scheme })),
      // Said in the window of the tab, with the site: the page may show nothing but a failure, and the reason is not the site's to give.
      askClientCertificate: (site, certificates, withdrawn) => this.askClientCertificate(tab.id, site, certificates, withdrawn),
      clientCertificateRefused: (site) => this.showToast(clientCertificateNotice(site), undefined, CERTIFICATE_NOTICE_MS),
      // The permission is the user's to give: the notice opens the very pane, where Lucium is already listed by the request that just failed.
      screenShareBlocked: (notice, openSettings) =>
        openSettings && process.platform === 'darwin'
          ? this.showToast(notice, { label: screenSettingsLabel(), run: () => void shell.openExternal(SCREEN_RECORDING_SETTINGS_URL).catch((error: unknown) => console.warn('[display-media] cannot open System Settings:', error)) }, 15_000, { attention: true })
          : this.showToast(notice),
      devToolsFailed: (message, retry) => this.devToolsNotice(message, retry),
      formKept: (back) => this.showToast(t(back ? 'form-kept.message' : 'form-kept.message-sans-retour'), back ? { label: t('form-kept.retour'), run: back } : undefined, 12_000),
      // Only for the page the user is looking at: what a tab behind tries has nobody to tell.
      // The notice offers the one window it refused: opened in a tab, on the user's word only (the address was checked by the engine).
      popupBlocked: (site, url) => {
        if (!this.visible.has(tab.id)) return
        const open = () => this.openTabFromPage(tab, url, 'foreground', true)
        // « Toujours autoriser » is for the site on screen (the page that tried), and asks nothing more afterwards.
        const allow = () => {
          const pageUrl = this.store.get().tabs.find((item) => item.id === tab.id)?.url ?? ''
          const host = hostOf(pageUrl)
          const list = this.store.get().settings.popupExceptions
          if (host && !list.includes(host)) this.dispatch({ type: 'settings/update', patch: { popupExceptions: [...list, host] } })
          open()
        }
        // « Toujours autoriser » writes the site in the settings, which are saved: not offered for a private tab, whose site must leave nothing.
        const privateTab = (this.store.get().tabs.find((item) => item.id === tab.id) ?? tab).private === true
        this.showToast(t('browser.fenetre-bloquee-sur-site-la-page-l-a-ouverte-sans-clic', { site }), { label: t('browser.ouvrir-quand-meme'), run: open, ...(privateTab ? {} : { second: { label: t('browser.toujours-autoriser-sur-ce-site'), run: allow } }) }, undefined, { attention: true })
      },
      blobRefused: (site) => {
        if (this.visible.has(tab.id)) this.showToast(t('browser.document-fabrique-par-site-non-affiche', { site }))
      },
      openWindow: (url, disposition, byPage = false, chromium?: string, features?: string, post?: PagePost) => {
        if (disposition === 'split') return this.openLinkInSplit(tab, url)
        // A form keeps what was typed: a tab, which is the one place its load can carry it (no mini window, no Glance).
        if (post?.data) return this.openTabFromPage(tab, url, disposition === 'background' ? 'background' : 'foreground', byPage, false, post)
        const current = this.store.get().tabs.find((t) => t.id === tab.id)
        // ⌥⌘-clic, and a link that would open a new tab on another site, go to a mini window.
        const where = this.destinationOf(tab, { url, disposition, byPage, chromium, features })
        // The window is made with the profile of this tab's space, and archived there: not the space another window happens to show.
        if (where === 'little') this.littleOpener?.(url, { spaceId: (current ?? tab).spaceId, from: this.windowBounds() })
        else if (where === 'peek') this.openPeek(url, tab.id)
        else this.openTabFromPage(tab, url, disposition, byPage, false, post)
      },
      keptPrivate: (url) => {
        const now = this.tabNow(tab)
        if (!this.isPrivate() && now.private !== true) return false
        if (/^https?:\/\//i.test(url)) this.openTabFromPage(now, url, 'foreground', false)
        return true
      },
      openScriptWindow: (window, disposition) => {
        if (current()) this.openScriptWindow(this.tabNow(tab), window, disposition)
      },
      takeWindow: (request) => (current() ? this.takeWindow(tab, request) : null),
      // "Copier l'adresse du lien" in the page's menu: the same cleaning as the other ways to copy an address.
      copyLink: (url) => this.copyable(url),
      pressed: () => this.pressedOutsidePanel(),
      focused: () => {
        // A click or a key in another pane of a split view moves the focus there (the ring, the strip and the selected tab follow).
        const state = this.store.get()
        const active = activeTab(state)
        if (paneTakesFocus(active?.id, active ? splitFor(state, active.id)?.tabIds : undefined, tab.id)) this.dispatch({ type: 'tab/select', id: tab.id })
      },
      // The page's sharing took a window: if it is a window of Lucium, that window is the shared one (see annotateSharedWindow).
      ownWindowShared: (picked: string) => this.annotateSharedWindow(picked),
      captureChanged: () => this.onCaptureChanged(),
      domReady: () => {
        const page = this.pages.get(tab.id)
        if (current() && page) notifyPageDocument(tab.id, page)
        // The page has finished loading: the empty tabs it opened go now, if they are still empty and unused (not before: a popup is still coming).
        this.blankTabs.closeOpenedBy(tab.id)
        // A new document starts at the zoom the tab has: its site's, or the tab's own for a page that has no host (kept until the page goes, `dropPageState`).
        this.applyBoost(tab.id, true)
        this.restoreScrollOnce(tab.id)
        this.applyUserScripts(tab.id)
        this.applyThemeToPage(tab.id, true)
        this.appliedDark.delete(tab.id)
        this.applyDarkToPage(tab.id)
        // A PDF without text gets the banner that proposes to read it (nothing is recognized until it is asked).
        void this.scannedPdfs()?.look(tab.id, this.tabNow(tab).url)
        this.blockerCss.fresh(tab.id)
        this.applyBlockerCss(tab.id)
        this.guardPage(tab.id)
        // A new document starts without the battery saver's stylesheet.
        if (batterySaver().active()) this.pages.get(tab.id)?.applyCss(SAVER_CSS, 'saver')
      },
      found: (result) => {
        if (tab.id !== this.shownTabId || !this.find) return
        // A new result replaces the last one whole: an error or a "more" of the search before must not outlive it.
        const { text, regex } = this.find
        this.find = { text, ...(regex ? { regex } : {}), matches: result.matches, ordinal: result.ordinal, ...(result.error ? { error: result.error } : {}), ...(result.more ? { more: true } : {}) }
        this.publish()
      },
      copyImageText: (copyImage) => copyTextOfImage(copyImage, (message, copied) => this.showToast(message, undefined, undefined, copied ? { done: true } : undefined)),
      translateImage: (at, copyImage) => void this.translateImage(tab.id, at, copyImage).catch((error: unknown) => console.error('[translate] the image could not be translated:', error)),
      translateInWindow: (text, field) => this.translateInWindow(tab.id, text, field),
      copyAsMarkdown: () => void this.copySelectionAsMarkdown(tab.id).catch((error: unknown) => console.error('[markdown] cannot copy the selection:', error)),
      searchSelection: (text) => {
        // In the space the tab is in now, with the search engine of that space's profile.
        const now = this.tabNow(tab)
        const resolved = resolveInput(text, this.searchTemplateFor(now.spaceId))
        if (resolved && !isNavigableUrl(resolved.url)) return this.showToast(t('browser.adresse-invalide'))
        if (resolved) this.dispatch({ type: 'tab/open', url: resolved.url, spaceId: now.spaceId, ...(now.private === true ? { private: true } : this.inheritedContainer(now, resolved.url)), ...this.treeParent(tab.id) })
      },
      clearSiteData: () => void this.quickClearSite(tab.id),
      summarize: (length) => this.openSummaryTab(length),
      // « Traduire en <langue> » / « Afficher l'original »: done at once, without the panel.
      translatePage: () => this.translateTabNow(tab.id),
      translateSelection: (text, at) => void this.translateSelection(tab.id, text, at).catch((error: unknown) => console.error('[translate] the bubble of the selection failed:', error)),
      translateTarget: () => targetLanguage(this.store.get().settings, getLanguage()),
      contactFill: (pageUrl) => void this.fillContactForm(tab.id, pageUrl).catch((error: unknown) => console.error('[passwords] the contact details could not be filled:', error instanceof Error ? error.name : typeof error)),
      canFillContact: () => getPasswordService()?.contactOffered(this.passwordWindow(), tab.private === true) === true,
      fakeFill: (x, y) => void this.fillFakeForm(tab.id, x, y).catch((error: unknown) => console.warn('[fake-fill] the form could not be filled:', error)),
      // The shortcut is for the site the tab shows now, not the one its page was created on.
      ...(tab.private === true ? {} : { createShortcut: () => this.openOverlay({ panel: 'shortcut', url: this.tabNow(tab).url, title: this.tabNow(tab).title }) }),
      canOpenInSplit: () => true,
      canOpenUnsaved: () => this.store.get().settings.openUnsaved,
      toolMessage: (message) => this.onToolMessage(tab.id, message),
      readProgress: (share) => this.keepReadProgress(tab.id, share),
      readerThemes: () => this.readerThemesFor(tab.id),
      readerThemeChanged: (change) => this.changeReaderTheme(tab.id, change),
      notificationClicked: () => this.showNotificationTab(tab.id),
      protectedPlaybackRefused: () => {
        const owner = this.ownerOf(tab.id) ?? this
        tellProtectedPlayback(owner, owner.win, () => owner.store.get().tabs.find((item) => item.id === tab.id))
      },
      fileWanted: (accept, multiple, fresh) => (this.ownerOf(tab.id) ?? this).fileOffers().open(tab.id, accept, multiple, fresh),
      sitePictureInPicture: () => void this.takeSitePictureInPicture(tab.id).catch((error: unknown) => console.error('[pip] the site\'s Picture in Picture could not be taken into Lucium\'s window:', error instanceof Error ? error.message : String(error))),
      pageTools: () => this.toolsFor(tab.id),
      floatVideo: (framed) => void this.floatTabVideo(tab.id, framed).catch((error: unknown) => console.error('[pip] the video of the menu could not float:', error instanceof Error ? error.message : String(error))),
      menuOptions: () => this.menuOptionsFor(tab.id),
      readsArticle: () => !this.store.get().settings.toolbarLayout.hidden.includes('reader'),
      // The menu drawn by Lucium over this window; without it (the tests of the windows), the system's.
      drawMenu: (menu) => drawnMenus()?.show(this.win, menu) ?? false,
      // The language of a page is read only while the translation is on: switched off, nothing runs in the pages for it.
      readsLanguage: () => this.store.get().settings.translateLocal,
      // The sites the user put in Developer Mode (⌃D): their invalid certificate goes through without a question, and the tab says « Non sécurisé ».
      developerSite: (url) => isDeveloperUrl(url, this.store.get().settings.developerHosts),
      qrCode: (url) => this.openOverlay({ panel: 'qr', text: url }),
      toggleGestureSite: () => this.toggleGestureSite(tab.id)
    }
  }

  /**
   * Keeps on disk the Back / Forward list of the page of `id`, for after a relaunch. Never from a private or guest window, nor for a private
   * tab, nor for a profile that keeps no history.
   */
  protected saveTabHistory(id: string): void {
    if (this.isPrivate() || this.isGuest()) return
    const page = this.pages.get(id)
    const state = this.store.get()
    const tab = state.tabs.find((t) => t.id === id)
    if (!page || !tab || tab.private === true) return
    const profileId = profileOfSpace(state, tab.spaceId)
    if (!profileRecordsHistory(state.settings, profileId)) return tabHistory().drop(id)
    tabHistory().record(tab, { profileId, session: this.sessionKeyOf(tab) }, () => page.navigationEntries())
  }

  /**
   * Destroys the page of a tab. `forSleep`: the tab stays and will get a page again (a sleep, the window put away), so its Back / Forward list is
   * kept in memory for that page; every other end of a page (the tab closed, another session, a pinned tab back at its address) keeps nothing.
   */
  protected destroyPage(id: string, forSleep = false): void {
    const page = this.pages.get(id)
    if (!page) return
    if (forSleep) {
      const tab = this.store.get().tabs.find((t) => t.id === id)
      if (tab) this.leader.slept.keep(tab, this.pageSession.get(id) ?? this.sessionKeyOf(tab), () => page.navigationEntries())
      this.saveTabHistory(id)
    } else if (!this.isPrivate()) tabHistory().drop(id)
    // A page that holds the window in full screen leaves it before it is destroyed: Electron does not give the window back when the page goes in full screen.
    if (this.fullscreenTab === id) {
      this.fullscreenTab = null
      this.followOwnSpacePage(null)
      page.hide()
      void this.leaveHtmlFullscreen(id).finally(() => page.destroy())
    } else page.destroy()
    this.dropPageState(id)
  }

  private scanned?: PdfOcr | null

  /** The scanned PDFs of this window's tabs (shell/pdf-ocr-actions.ts); null where the system cannot read them. */
  scannedPdfs(): PdfOcr | null {
    return (this.scanned ??= createPdfOcr(
      (tabId, state) => this.showPdfOcr(tabId, state),
      (tabId) => this.pages.get(tabId),
      (tabId) => this.store.get().tabs.find((tab) => tab.id === tabId)?.private === true
    ))
  }

  private showPdfOcr(id: string, state: PdfOcrState | undefined): void {
    const current = this.runtime.tabs[id]
    if (!current) return
    const { pdfOcr: _old, ...rest } = current
    this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [id]: state ? { ...rest, pdfOcr: state } : rest } }
    this.layout()
    this.publish()
  }

  /** Forgets all this window knew of the page of a tab: the page was destroyed, or went to another window as it is. */
  private dropPageState(id: string): void {
    this.scanned?.forget(id)
    this.pages.delete(id)
    this.privatePages.delete(id)
    this.pageContainer.delete(id)
    this.pageSession.delete(id)
    this.scrollRestored.delete(id)
    this.cancelAuthOf(id)
    this.cancelCertificateOf(id)
    this.cancelDialogsOf(id)
    this.cancelLeaveOf(id)
    this.cancelShareOf(id)
    this.cancelPermissionsOf(id)
    this.volatileZoom.delete(id)
    this.idleSince.delete(id)
    this.unread.forget(id)
    this.forgetTranslation(id)
    this.committed.delete(id)
    this.pageAutoplay.delete(id)
    this.siteMute.delete(id)
    if (!this.store.get().tabs.some((t) => t.id === id)) this.autoplayRebuiltAt.delete(id)
    this.appliedTheme.delete(id)
    this.appliedDark.delete(id)
    this.darkScans.delete(id)
    this.blockerCss.forget(id)
    this.guardOfPage(id)?.forget(id)
    this.visible.delete(id)
    this.colorUnread.delete(id)
    this.frozen.delete(id)
    this.autoFrozen.delete(id)
    // The reason of an empty tab that was unmarked is traced only while the tab exists.
    this.blankTabs.dropTraceIfGone(id)
    this.autoReloader?.forget(id)
    // "Actualiser tous les onglets" stops waiting for a page that is gone from here (its place goes to the next sleeping tab).
    this.loadEnds.get(id)?.()
    clearTimeout(this.mediaDue.get(id))
    clearTimeout(this.mediaRefresh.get(id))
    clearTimeout(this.mediaExpiry.get(id))
    this.mediaExpired.delete(id)
    this.mediaDue.delete(id)
    const { [id]: _gone, ...rest } = this.runtime.tabs
    const tab = this.store.get().tabs.find((t) => t.id === id)
    // A pinned or sleeping tab stays in the sidebar, flagged as not awake.
    this.runtime = {
      ...this.runtime,
      tabs: tab ? { ...rest, [id]: { loading: false, audible: false, muted: false, awake: false } } : rest
    }
    // A page that is gone has no media left to drive.
    this.pruneMediaPlayers()
    this.leader.releasePrivateContext()
    // The console of the extensions is listened to for the pages that exist, and this one no longer does.
    this.internalPages.reconcile()
  }

  /** The session the page of a tab is made in: the private context (a private tab of a normal window), its container's, or the profile of its space. */
  protected sessionKeyOf(tab: TabItem): string {
    const profile = this.store.get().spaces.find((s) => s.id === tab.spaceId)?.profileId ?? 'default'
    if (tab.private === true && !this.isPrivate()) return `private:${profile}`
    const container = this.containerKeyOf(tab)
    return container !== '' ? `container:${containerSessionKey(this.store.get().settings.profiles, container, profile)}` : `profile:${profile}`
  }

  /**
   * Takes the live page of a tab from another window of the group as it is: a call, a video, a form go on, nothing loads again. Only a page made in
   * the session the tab has here, that the engine can carry, and that does not hold its window in full screen. False when it cannot (nothing
   * changed): the caller lets the page go, and the tab loads again here as before. What belongs to the screen of the other window (a box it asked
   * for the page, its timers) ends there; what the page is (zoom, autoplay mode, frozen) comes along.
   */
  protected adoptPage(owner: this, id: string): boolean {
    const page = owner.pages.get(id)
    // From the state every window shares: with windows that have tabs of their own, a tab dropped here is listed here only once the page has come.
    const tab = this.store.root().get().tabs.find((t) => t.id === id)
    const retarget = page ? pageRelays.get(page) : undefined
    if (!page || !tab || !retarget || owner === this || this.pages.has(id) || this.creating.has(id) || owner.creating.has(id) || owner.fullscreenTab === id || this.leader.videoSpace?.tab() === id) return false
    if (owner.engine !== this.engine || owner.isPrivate() || this.isPrivate() || owner.pageSession.get(id) !== this.sessionKeyOf(tab)) return false
    // A page lent to the floating video window comes back to its tab first: it goes from there, not from the floating window.
    this.leader.floatingVideo?.release(id)
    this.leader.callWindow?.release(id)
    if (page.moveToWindow?.(this.options.windowId) !== true) return false
    this.pages.set(id, page)
    this.pageSession.set(id, this.sessionKeyOf(tab))
    if (owner.privatePages.has(id)) this.privatePages.add(id)
    const container = owner.pageContainer.get(id)
    if (container !== undefined) this.pageContainer.set(id, container)
    const autoplay = owner.pageAutoplay.get(id)
    if (autoplay !== undefined) this.pageAutoplay.set(id, autoplay)
    const siteMute = owner.siteMute.get(id)
    if (siteMute !== undefined) this.siteMute.set(id, siteMute)
    const rebuiltAt = owner.autoplayRebuiltAt.get(id)
    if (rebuiltAt !== undefined) setBounded(this.autoplayRebuiltAt, id, rebuiltAt, MEMORY_MAX)
    const zoom = owner.volatileZoom.get(id)
    if (zoom !== undefined) this.volatileZoom.set(id, zoom)
    if (owner.committed.has(id)) this.committed.add(id)
    if (owner.frozen.has(id)) this.frozen.add(id)
    if (owner.autoFrozen.has(id)) this.autoFrozen.add(id)
    if (owner.colorUnread.has(id)) this.colorUnread.add(id)
    this.idleSince.set(id, Date.now())
    // Not what the other window knew of a scanned PDF: its buttons would answer to nothing here. This window looks at the document itself, below.
    const { pdfOcr: _there, ...moved } = owner.runtime.tabs[id] ?? { loading: false, audible: false, muted: false, awake: true }
    this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [id]: moved } }
    // The player the other window opened for it as it left its screen has nothing to show there: the page is on screen here.
    if (owner.mediaPlayers.includes(id)) {
      owner.mediaPlayers = owner.mediaPlayers.filter((player) => player !== id)
      owner.releaseMedia(id)
    }
    this.adoptCertificatesOf(owner, id)
    // The other window forgets it first: its guard may be this window's too (a private tab, a container), and must not forget what is applied below.
    owner.dropPageState(id)
    retarget(this.pageEvents(tab, () => this.pages.get(id) === page))
    page.watchKeys(this.cycleWatching ? this.cycleKey : null)
    this.guardPage(id)
    this.internalPages.reconcile()
    void this.scannedPdfs()?.look(id, tab.url)
    return true
  }

  /**
   * The history a visit of this tab goes to: the one of the profile of its space, whichever space is shown, and which records the space (a locked space
   * keeps its pages to itself, see history.ts). Null for a private tab, and for a tab in a container (the profile's history would tell what was browsed in another identity).
   */
  private historyOf(tab: TabItem): ProfileHistoryLog | null {
    return tab.private !== true && this.containerKeyOf(tab) === '' ? this.history.of(profileOfSpace(this.store.get(), tab.spaceId), tab.spaceId) : null
  }

  /**
   * Whether the text of the pages of this space may be kept: the setting is on, and the profile of the space keeps its history (`profileRecordsHistory`, as `HistoryBook` does:
   * `historyOf` still answers a store when the history is off, only its `record` is silent). Text of pages must not outlive a history that was switched off.
   * Never in a private window: its tabs carry no `private` flag and `NO_HISTORY` still answers a store, so only the window itself can say so.
   */
  private indexingOn(spaceId: string): boolean {
    if (this.isPrivate()) return false
    const state = this.store.get()
    return state.settings.pageContentIndex && !state.settings.pageIndexOffSpaces.includes(spaceId) && profileRecordsHistory(state.settings, profileOfSpace(state, spaceId))
  }

  /**
   * The text of a page just loaded goes to the full-text index (page-index.ts) a moment later, once its scripts have drawn it, if the setting is still on and the
   * tab still shows the same page. Only a tab whose visit the history keeps gets here: not a private tab, not a container's (`historyOf`), not a private window (`indexingOn`).
   * A page the script refuses (a password field) or that fails to answer is not indexed; a failure is logged with the host of the page only.
   */
  private scheduleIndexing(id: string, tab: TabItem): void {
    const { url, spaceId } = tab
    // A site left out is not even read (the list is asked again after the wait, below: it may change meanwhile).
    const leftOut = (): boolean => isSiteExcluded(url, this.store.get().settings.pageIndexExcludedHosts)
    if (!indexableUrl(url) || leftOut()) return
    setTimeout(() => {
      const now = this.store.get()
      const current = now.tabs.find((candidate) => candidate.id === id)
      const book = getPageIndex()
      const page = this.pages.get(id)
      if (!this.indexingOn(spaceId) || book === null || page?.runPageIndex === undefined || !current || current.url !== url || current.private === true || page.showsError()) return
      const profileId = profileOfSpace(now, spaceId)
      void page.runPageIndex(PAGE_INDEX_SCRIPT).then(
        (answer) => {
          // Read again after the wait: the setting may have gone off, and the page may have changed under the script.
          if (typeof answer !== 'string' || !this.indexingOn(spaceId) || leftOut()) return
          const after = this.store.get().tabs.find((candidate) => candidate.id === id)
          if (after?.url !== url) return
          // The page may have been forgotten, or the history erased, during the wait: no text of a page the history no longer holds.
          if (this.history.of(profileId, spaceId).get(url) === undefined) return
          book.of(profileId).add({ url, title: after.title, text: answer, at: Date.now(), spaceId })
        },
        (error: unknown) => console.warn(`[page-index] the text of a page of ${hostOf(url)} could not be read:`, error)
      )
    }, PAGE_INDEX_SETTLE_MS).unref()
  }

  /** A click on a notification of a tab's page: this window comes to the front and shows the tab, in its space. Nothing for a private or locked tab. */
  protected showNotificationTab(tabId: string): void {
    const target = notificationClickTab(this.store.get(), tabId, { privateWindow: this.isPrivate(), isLocked: (tab) => this.isTabLocked(tab) })
    if (target === null || this.win.isDestroyed()) return
    if (this.win.isMinimized()) this.win.restore()
    this.win.show()
    this.win.focus()
    this.dispatch({ type: 'tab/select', id: target })
  }

  /**
   * Cuts or gives back the sound of the page of a tab as the muted sites say for the address it is at (shared/muted-sites.ts). True when the row changed.
   * A page whose sound an extension captures is held silent by the capture: it is looked at again when the capture ends.
   */
  protected applySiteMute(id: string, url?: string): boolean {
    const page = this.pages.get(id)
    const current = this.runtime.tabs[id]
    if (!page || !current || current.capturedBy !== undefined) return false
    const tab = this.store.get().tabs.find((t) => t.id === id)
    // A private tab of a normal window follows no list: it has no box to take a site off it. A private window has a list of its own.
    const rule = tab?.private === true ? null : siteMuteRuleOf(this.store.get().settings.siteMuted, url ?? tab?.url ?? '')
    const step = siteMuteStep(this.siteMute.get(id), rule, current.muted)
    if (step.held) this.siteMute.set(id, step.held)
    else this.siteMute.delete(id)
    if (step.muted === undefined || step.muted === current.muted) return false
    page.setMuted(step.muted)
    this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [id]: { ...current, muted: step.muted } } }
    return true
  }

  /** The list of muted sites changed: every page of this window is looked at again. */
  applySiteMutes(): void {
    let changed = false
    for (const id of Object.keys(this.runtime.tabs)) changed = this.applySiteMute(id) || changed
    if (changed) this.publish()
  }

  /** What the row of a tab may show of its unread messages: nothing for a site whose count is turned off (the memory of its titles is dropped, so that turning it back on starts from the next title). */
  private shownUnread(id: string): UnreadReading | undefined {
    const url = this.store.get().tabs.find((t) => t.id === id)?.url ?? ''
    if (isUnreadOff(this.store.get().settings.siteUnreadOff, url)) {
      this.unread.forget(id)
      return undefined
    }
    return this.unread.current(id)
  }

  /** The list of sites without a count changed: every row is looked at again, so that a count already on screen goes now. */
  refreshAllUnread(): void {
    for (const id of Object.keys(this.runtime.tabs)) this.refreshUnread(id)
  }

  /** What the row of a tab shows of its unread messages changed with no title to say it (a held badge ran out, or the tab came on screen): the windows are told. */
  protected refreshUnread(id: string): void {
    const entry = this.runtime.tabs[id]
    if (!entry) return
    const { unread: _count, unreadMark: _mark, ...rest } = entry
    const shown = this.shownUnread(id)
    const next = { ...rest, ...(shown?.count !== undefined ? { unread: shown.count } : {}), ...(shown?.mark !== undefined ? { unreadMark: shown.mark } : {}) }
    if (sameData(entry, next)) return
    this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [id]: next } }
    this.publish()
  }

  /** A title arrived: what it says is read for a site that shows counts; a site without one keeps no memory of its titles. */
  private readTitleUnread(id: string, title: string): UnreadReading | undefined {
    const url = this.store.get().tabs.find((t) => t.id === id)?.url ?? ''
    if (isUnreadOff(this.store.get().settings.siteUnreadOff, url)) {
      this.unread.forget(id)
      return undefined
    }
    return this.unread.title(id, title, url)
  }

  private onPageUpdate(id: string, patch: PageUpdate): void {
    // What a page off screen changes (its title, its icon, its loading) reaches the windows grouped over a moment, the store's own publication
    // included (it runs inside the dispatch below); the page on screen, at once.
    const background = !this.visible.has(id)
    const leader = this.leader
    if (background) leader.backgroundEvents++
    try {
      this.handlePageUpdate(id, patch)
    } finally {
      if (background) leader.backgroundEvents--
    }
  }

  /** The site of a page the tab committed was visited today: the reducer keeps the day for a site that holds an answer, and only if it is a new day. */
  private noteSiteVisit(url: string): void {
    const origin = visitOrigin(url)
    if (origin !== null) this.store.dispatch({ type: 'permission/visit', origin, day: dayOf(Date.now()) })
  }

  /** The first banner refused for the user is said once, with the way to the setting; the shield of the address shows the next ones. */
  private noteRefusedBanner(id: string): void {
    const tab = this.store.get().tabs.find((item) => item.id === id)
    // Not for a tab behind (nobody is looking), nor a private one or a private window (the site's name must not outlive it, and nothing there
    // could record that the notice was seen).
    if (!tab || tab.private === true || this.isPrivate() || !this.visible.has(id) || this.toast !== null || this.store.get().settings.cookieRefusalNoticeSeen) return
    this.dispatch({ type: 'settings/update', patch: { cookieRefusalNoticeSeen: true } })
    this.showToast(t('cookie-banner.refused-notice', { site: hostOf(tab.url) }), { label: t('cookie-banner.settings'), run: () => this.openOverlay({ panel: 'settings', pane: 'protection' }) }, 12_000)
  }

  /** The sites this window has already reminded of their notes. */
  private readonly remindedNoteSites = new Set<string>()

  private remindNotesOfSite(tab: TabItem): void {
    remindSiteNotes(tab, {
      settings: this.store.get().settings,
      privateWindow: this.isPrivate(),
      read: () => notesFile()?.read() ?? [],
      busy: this.toast !== null,
      reminded: this.remindedNoteSites,
      show: (message, action) => this.showToast(message, action),
      openNotes: () => this.openOverlay({ panel: 'notes' })
    })
  }

  private handlePageUpdate(id: string, patch: PageUpdate): void {
    const { title, faviconUrl, loading, audible, canGoBack, canGoForward, trackActions, callSession } = patch
    // What the interface is shown of this tab before the event: an event that changes none of it publishes nothing (see the end).
    const before = { entry: this.runtime.tabs[id], canGoBack: this.runtime.canGoBack, canGoForward: this.runtime.canGoForward }
    // Chromium reports its error page as a navigation; keep the URL the user actually asked for.
    const url = patch.url?.startsWith('chrome-error://') ? undefined : patch.url
    if (url !== undefined) this.committed.add(id)
    // An address the page committed (not the blank one) makes the tab a used one: it is never closed as an empty tab.
    if (url !== undefined) this.blankTabs.addressCommitted(id, url)
    // A page with something behind it has been navigated: the tab is a tab like any other from now on, Back goes back in it.
    if (canGoBack === true && this.store.get().tabs.some((t) => t.id === id && t.openerId !== undefined)) this.store.dispatch({ type: 'tab/forget-origin', id })
    if (url !== undefined || title !== undefined || faviconUrl !== undefined) {
      // The engine reports the address its page committed: when that is the Extensions page (a Back or a Forward onto it, or a tab that was sent away and came back), the state
      // follows the page, so that the tab is the page again for its gate. Only in a window that has extensions; the reducer refuses it for a private tab or a container's.
      const onPage = url !== undefined && isInternalPageUrl(url) && !this.isPrivate()
      this.store.dispatch({ type: 'tab/update', id, patch: { url, title, faviconUrl }, ...(onPage ? { allowInternalPages: true } : {}) })
    }
    if (url !== undefined || title !== undefined) this.saveTabHistory(id)
    // A page that reached another site takes that site's sound, or gets its own back.
    if (url !== undefined) this.applySiteMute(id, url)
    // Only a page whose mode is not the one its address wants costs anything (a timer, outside the page's own event: the page is destroyed and made again).
    if (url !== undefined && this.autoplayRebuildWanted(id)) setTimeout(() => this.rebuildForAutoplay(id), 0).unref()
    if (loading === false) {
      const tab = this.store.get().tabs.find((t) => t.id === id)
      // The page belongs to the history of the profile of its space, whichever space is shown. A private tab leaves no trace in it.
      // A tab in a container leaves none either: the profile's history would tell what was browsed in another identity.
      // Neither does a load that came to no page: a frame that loaded inside the page (`visit` false), a download, or one of our error pages (the site does not answer).
      if (tab && patch.visit !== false && this.pages.get(id)?.showsError() !== true) {
        const log = this.historyOf(tab)
        log?.record(tab.url, tab.title)
        // A site that holds an answer was visited today (the reducer writes it once a day at most, and only while the feature is on).
        if (log !== null && this.store.get().settings.forgetUnusedPermissionsDays > 0) this.noteSiteVisit(tab.url)
        if (log !== null && this.indexingOn(tab.spaceId)) this.scheduleIndexing(id, tab)
        if (id === this.shownTabId) this.remindNotesOfSite(tab)
      }
      // The colour is read by a script in the page, which only the bar above a page on screen shows: a page that loaded off screen has it
      // read when it comes on screen (sync), not at each load of a tab in the background.
      if (this.visible.has(id)) void this.refreshPageColor(id)
      else this.colorUnread.add(id)
      if (tab) this.discoverSearch(id, tab.url)
    }
    // A page names itself once it has loaded: the history keeps the title it ended with (see `HistoryStore.retitle`), not the one of the page before.
    if (title !== undefined && loading !== false) {
      const tab = this.store.get().tabs.find((t) => t.id === id)
      if (tab && this.pages.get(id)?.showsError() !== true) this.historyOf(tab)?.retitle(tab.url, tab.title)
    }
    // A frozen page cannot start loading by itself: someone navigated it, which gives it a live document again.
    if (loading === true && this.frozen.delete(id)) this.setAwake(id, true)
    const { failed: wasFailed, unread: _wasUnread, unreadMark: _wasMark, changedIcon: wasIcon, untrustedCertificate: wasUntrusted, certificateRefused: wasRefused, pageLanguage: wasLanguage, translation: wasTranslation, cookieBanner: wasBanner, reader: wasReader, noArticle: wasNoArticle, ...current } =
      this.runtime.tabs[id] ?? { loading: false, audible: false, muted: false, awake: true }
    // A new document: the language and the translation of the one before are over. The language a page tells is another one than the target (or '').
    const fresh = patch.newDocument === true
    const pageLanguage = patch.pageLanguage ?? (fresh ? '' : (wasLanguage ?? ''))
    const translation = fresh ? undefined : wasTranslation
    const reader = patch.reader ?? wasReader === true
    // A new document, or another address within one, is not known to lack an article.
    const noArticle = patch.article !== undefined ? patch.article === false : fresh || url !== undefined ? false : wasNoArticle === true
    const cookieBanner = patch.cookieBanner !== undefined ? { state: patch.cookieBanner, at: Date.now() } : fresh ? undefined : wasBanner
    // The icon's address is only compared (the image is never read, nothing is sent): a change while the tab is in the background gets its dot, if the switch is on.
    const iconMarked =
      faviconUrl !== undefined && this.store.get().settings.tabStateBadges
        ? this.markIcon(id, faviconUrl, (loading ?? this.runtime.tabs[id]?.loading) === true, wasIcon === true)
        : false
    // A load that ended on one of our error pages marks the tab as failed (the row's red dot); the next load clears it.
    const failed = failedAfter(wasFailed === true, loading, loading === false && this.pages.get(id)?.showsError() === true)
    // Our page about a refused certificate is on screen, or on its way: it stays so while the address loads again over it, until another document is
    // there. A new document is told while our page still counts as shown, hence the first case.
    const refused =
      fresh && url !== undefined
        ? false
        : url !== undefined || loading !== undefined
          ? this.pages.get(id)?.showsError() === true && this.pages.get(id)?.loadFailure()?.kind === 'certificate'
          : wasRefused === true
    // The unread messages are read from the title the page sent, not from the tab's title: a pinned tab keeps a tidied title that has no count (tidy.ts). A page
    // that blinks its title does not make the badge blink: what a title said is held for a moment (shell/unread-watch.ts).
    const known = this.runtime.tabs[id]
    const unread: UnreadReading | undefined =
      title === undefined ? (known?.unread !== undefined ? { count: known.unread } : known?.unreadMark !== undefined ? { mark: known.unreadMark } : undefined) : this.readTitleUnread(id, title)
    // A certificate let through for the page's site (« Non sécurisé »): the page tells it with each address it commits, and when something it loads came over one.
    const untrusted = patch.untrustedCertificate ?? wasUntrusted === true
    this.runtime = {
      canGoBack: id === this.shownTabId && canGoBack !== undefined ? canGoBack : this.runtime.canGoBack,
      canGoForward: id === this.shownTabId && canGoForward !== undefined ? canGoForward : this.runtime.canGoForward,
      tabs: {
        ...this.runtime.tabs,
        [id]: {
          ...current,
          ...(failed ? { failed: true as const } : {}),
          ...(untrusted ? { untrustedCertificate: true as const } : {}),
          ...(refused ? { certificateRefused: true as const } : {}),
          ...(unread?.count !== undefined ? { unread: unread.count } : {}),
          ...(unread?.mark !== undefined ? { unreadMark: unread.mark } : {}),
          ...(iconMarked ? { changedIcon: true as const } : {}),
          ...(pageLanguage !== '' ? { pageLanguage } : {}),
          ...(translation ? { translation } : {}),
          ...(cookieBanner ? { cookieBanner } : {}),
          ...(reader ? { reader: true as const } : {}),
          ...(noArticle ? { noArticle: true as const } : {}),
          loading: loading ?? current.loading,
          audible: audible ?? current.audible,
          ...(trackActions ? { previous: trackActions.previous, next: trackActions.next } : {}),
          // A call keeps the time it started while it goes on.
          ...(callSession === undefined ? {} : { call: callSession ? { since: current.call?.since ?? Date.now(), commands: callSession.commands } : undefined }),
          ...(canGoBack !== undefined ? { canGoBack } : {}),
          ...(canGoForward !== undefined ? { canGoForward } : {})
        }
      }
    }
    // The translation of the document before is over (after the runtime above, which no longer shows it: nothing more is published for it). A page that
    // tells another language than the target is translated by itself when « Toujours traduire » says so.
    if (callSession !== undefined || audible !== undefined || title !== undefined) this.leader.callWindow?.sessionChanged(id)
    if (fresh) this.forgetTranslation(id)
    if (patch.pageLanguage) this.translateIfAlways(id, patch.pageLanguage)
    if (patch.cookieBanner === 'refused') this.noteRefusedBanner(id)
    // A page that finished loading starts its automatic reload's countdown again, and one that "Actualiser tous les onglets" woke may go back to sleep.
    const countdownBefore = loading === false ? this.autoReloader?.countdownOf(id)?.at : undefined
    if (loading === false) this.autoReloader?.loaded(id)
    if (loading === false) this.loadEnds.get(id)?.()
    // Sound that starts or stops, and a page that finished loading, are the other signs (besides the media events) that a player's tab changed what it does.
    if (audible !== undefined || loading === false) this.mediaChanged(id)
    // Only a change is published: a title, an icon or an address go through the store, which publishes its own change; what is left is the
    // life of the tab (loading, sound, unread count, history…) and its countdown. A frame that ends its loading in a page that already shows
    // as loaded, the same title sent again, publish nothing to the windows.
    const changed =
      !sameData(before.entry, this.runtime.tabs[id]) ||
      before.canGoBack !== this.runtime.canGoBack ||
      before.canGoForward !== this.runtime.canGoForward ||
      (loading === false && this.autoReloader?.countdownOf(id)?.at !== countdownBefore)
    if (changed) this.publish()
  }

  /** The address of a hovered link, in a bubble at the foot of its page (SPEC § 6.2; shared/link-bubble.ts). */
  protected readonly linkBubble = new LinkBubble(this.win)

  /**
   * The link under the pointer of a tab's page changed (`url`, '' when the pointer left it): its address is shown at the foot of the page, out of the way of
   * the pointer, for a page on screen only and never over a page in full screen; anything else takes the bubble off.
   */
  protected hoverLink(tabId: string, url: string): void {
    const text = linkBubbleText(url)
    const bounds = text !== null && this.visible.has(tabId) && this.fullscreenTab === null ? this.pages.get(tabId)?.shownBounds?.() : null
    if (text === null || !bounds) return this.linkBubble.hide()
    const cursor = screen.getCursorScreenPoint()
    const content = this.win.getContentBounds()
    void this.linkBubble.show(text, bounds, { x: cursor.x - content.x, y: cursor.y - content.y }, this.forcedScheme())
  }

  /** A page went in or out of HTML full screen: while one holds the window it fills it (shared/html-fullscreen.ts). */
  private htmlFullscreen(tabId: string, on: boolean): void {
    // A page that takes or gives back the window moves the foot of the page the bubble of a hovered link was drawn at: the next link shows it again.
    this.linkBubble.hide()
    // A page lent to the call mini window has no window to fill: it is asked out at once (the window of its tab would go full screen without it).
    if (on && this.leader.callWindow?.tab() === tabId) return void this.leaveHtmlFullscreen(tabId)
    if (this.spaceFullscreen(tabId, on)) return
    // Read before the window has had the time to move: a page of its own Space does not move it, the window follows it (followOwnSpacePage).
    if (on && this.pages.get(tabId)?.ownSpace !== true && !this.win.isFullScreen()) {
      this.pageTookWindow = true
      let entered = false
      this.win.once('enter-full-screen', () => (entered = true))
      // The one of the page before would take a late end of its own exit for this page's, and forget that the window is owed.
      if (this.pageOut) this.win.removeListener('leave-full-screen', this.pageOut)
      // Once out, by whatever way (the user, the system, a page gone without a word), the window is no longer a page's.
      const out = (): void => {
        // Not the end of an exit still under way when the page asked (the window says it is out as soon as one starts): this page's turn comes after it.
        if (!entered && this.fullscreenTab !== null) return
        this.win.removeListener('leave-full-screen', out)
        this.pageTookWindow = false
      }
      this.pageOut = out
      this.win.on('leave-full-screen', out)
      this.watchEntry()
    }
    const step: FullscreenStep = fullscreenReported(this.fullscreenTab, tabId, on, this.visible)
    const changed = step.tab !== this.fullscreenTab
    this.fullscreenTab = step.tab
    this.followOwnSpacePage(step.tab)
    if (step.leave !== null) void this.leaveHtmlFullscreen(step.leave)
    if (!on && step.tab === null && this.pageTookWindow) this.pageLeftWindow(tabId)
    if (changed) {
      this.layout()
      this.publish()
    }
  }

  /**
   * The page of `tabId` left the full screen it had taken the window into, and Electron asked the window out. Two cases where that is not enough:
   * - the window is still moving into full screen: Electron tells the page it is in it until the window is out, and nothing tells it afterwards;
   * - a box of the system hangs on the window: macOS drops the exit without a word, and Electron waits for its end for good, queueing every later
   *   request. Only the command of the system (⌃⌘F) still moves the window: it is sent once the box is gone.
   */
  private pageLeftWindow(tabId: string): void {
    this.win.once('leave-full-screen', () => this.pages.get(tabId)?.sendSizeAgain?.())
    if (this.windowOwed) return
    if (!hasSheet(this.win)) {
      this.pageTookWindow = false
      return
    }
    this.windowOwed = true
    onceWithoutSheet(this.win, (free) => {
      if (free) this.toggleWhenFocused()
    })
  }

  /**
   * A box of the system that comes before macOS has started to move the window drops the entry without a word (engine/window-sheets.ts): the page is told
   * it is in full screen, `exitFullscreen()` is never answered, and the window ignores every later request. Only the command of the system still moves it:
   * it is sent once the box is gone, and brings the window to where the page was told it is (Electron then runs an exit asked meanwhile).
   */
  private watchEntry(): void {
    this.stopWatchingEntry?.()
    if (this.entryOwed) return
    // A window on its way says it is in full screen already: macOS finishes that entry under the box.
    const dropped = (): boolean => !this.win.isDestroyed() && !this.win.isFullScreen()
    const boxed = (): void => {
      if (!dropped()) return
      stop()
      this.entryOwed = true
      this.enterWhenFocused()
    }
    const stop = (): void => {
      clearTimeout(late)
      this.win.removeListener('sheet-begin', boxed)
      this.win.removeListener('enter-full-screen', stop)
    }
    // The window starts to move within a tenth of a second: a box that comes after this long has dropped nothing.
    const late = setTimeout(stop, FULLSCREEN_LEAVE_TIMEOUT_MS)
    this.stopWatchingEntry = stop
    this.win.on('sheet-begin', boxed)
    this.win.once('enter-full-screen', stop)
    if (hasSheet(this.win)) boxed()
  }

  /** Once the boxes are gone and the window has the keyboard, sends the command for an entry macOS dropped, unless the window moved all the same. */
  private enterWhenFocused(): void {
    onceWithoutSheet(this.win, (free) => {
      if (!free) return void (this.entryOwed = false)
      // The time for a window that was not dropped after all to start moving.
      setTimeout(() => {
        if (this.win.isDestroyed() || this.win.isFullScreen()) return void (this.entryOwed = false)
        if (hasSheet(this.win)) return this.enterWhenFocused()
        if (!this.win.isFocused()) return void this.win.once('focus', () => this.enterWhenFocused())
        this.entryOwed = false
        console.warn('[fullscreen] a box of the system came before the window moved: the window enters full screen by the command of the system')
        // A page that left meanwhile has its exit queued in Electron; one that went without a word has not.
        this.win.once('enter-full-screen', () =>
          setTimeout(() => {
            if (this.fullscreenTab === null && !this.win.isDestroyed() && this.win.isFullScreen()) this.win.setFullScreen(false)
          }, 0)
        )
        Menu.sendActionToFirstResponder('toggleFullScreen:')
      }, FULLSCREEN_LEAVE_TIMEOUT_MS)
    })
  }

  /** The command goes to the window that has the keyboard: this one is waited for. Nothing is done if a page holds it again, or it is out already. */
  private toggleWhenFocused(): void {
    if (this.win.isDestroyed()) return
    // Not a window that got out meanwhile: if it is in full screen again, the user put it there.
    if (this.fullscreenTab === null && this.pageTookWindow && this.win.isFullScreen()) {
      if (!this.win.isFocused()) return void this.win.once('focus', () => this.toggleWhenFocused())
      this.pageTookWindow = false
      Menu.sendActionToFirstResponder('toggleFullScreen:')
    }
    this.windowOwed = false
  }

  /** Whether a page made now is prepared for a Space of its own. Never in a private window: it has no window of that kind, so its pages keep the usual full screen. */
  protected preparesOwnSpace(): boolean {
    return !this.isPrivate() && ownSpaceWanted(this.store.get().settings.fullscreenOwnSpace, process.platform)
  }

  /**
   * A prepared page that stays in the browser window (the Space is taken, the page could not be lent) does not take the window full screen by
   * itself: the window follows it, and comes back when no page holds it, only if it was this that took it there.
   */
  protected followOwnSpacePage(tabId: string | null): void {
    if (tabId !== null && this.pages.get(tabId)?.ownSpace === true) {
      if (this.win.isFullScreen()) return
      this.followedFullscreen = true
      this.win.setFullScreen(true)
    } else if (tabId === null && this.followedFullscreen) {
      this.followedFullscreen = false
      // After the boxes of the system that hang on the window: macOS would drop the request. A window that got out meanwhile is left as the user has it.
      let out = false
      this.win.once('leave-full-screen', () => (out = true))
      onceWithoutSheet(this.win, (free) => {
        if (!free || out || this.win.isDestroyed()) return
        // Another page took the window while the box was there: the window is still following one.
        if (this.fullscreenTab) this.followedFullscreen = true
        else this.win.setFullScreen(false)
      })
    }
  }

  /** The full screen of a page prepared for a Space of its own (shared/video-space.ts). True when its window has it: the browser window does nothing. */
  private spaceFullscreen(tabId: string, on: boolean): boolean {
    const space = this.leader.videoSpace
    if (!space) return false
    if (!on) {
      if (space.tab() !== tabId) return false
      space.release(tabId)
    } else {
      const page = this.pages.get(tabId)
      const facts = { ownSpace: page?.ownSpace === true, shown: this.visible.has(tabId), inCallWindow: this.leader.callWindow?.tab() === tabId, floating: this.leader.floatingVideo?.floatingTab() === tabId }
      if (!page || !takesSpace(facts) || !space.open(this.spaceOwner(), tabId, page)) return false
    }
    this.layout()
    this.publish()
    return true
  }

  /** What the window of a Space of its own needs of this one. */
  protected spaceOwner(): SpaceOwner {
    return {
      win: this.win,
      urlOf: (tabId) => this.store.get().tabs.find((t) => t.id === tabId)?.url,
      askOut: (tabId) => this.leaveHtmlFullscreen(tabId)
    }
  }

  /**
   * Asks a page to leave full screen, and resolves when it did (or gave up: a page that does not answer in a second). If the page cannot be asked (it is gone, it
   * does not answer), the window it held in full screen is given back so that it does not stay stuck there.
   */
  protected async leaveHtmlFullscreen(tabId: string): Promise<void> {
    const page = this.pages.get(tabId)
    const giveBack = (reason: string): void => {
      console.warn(`[fullscreen] page ${tabId} could not be asked to leave full screen (${reason}): the window leaves it`)
      // A page in a Space of its own is taken back from there; the browser window keeps its own full screen.
      if (this.leader.videoSpace?.tab() === tabId) return this.leader.videoSpace.release(tabId)
      if (this.win.isDestroyed() || !this.win.isFullScreen()) return
      onceWithoutSheet(this.win, (free) => {
        if (free && !this.win.isDestroyed()) this.win.setFullScreen(false)
      })
    }
    if (!page) return giveBack('no page')
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const answered = await Promise.race([page.evaluate(LEAVE_FULLSCREEN).then(() => true), new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(false), FULLSCREEN_LEAVE_TIMEOUT_MS)))])
      if (!answered) giveBack('no answer')
    } catch (error) {
      giveBack(error instanceof Error ? error.message : String(error))
    } finally {
      if (timer !== undefined) clearTimeout(timer)
    }
  }

  /** Reads the colour a page declares (its `theme-color`) once it has loaded: the panels over the page follow it; the toolbar above does not (it keeps the colour of the theme). */
  protected async refreshPageColor(id: string): Promise<void> {
    const page = this.pages.get(id)
    if (!page) return
    let color: string | null = null
    try {
      const metas = await page.evaluate(READ_THEME_COLORS_SCRIPT)
      color = Array.isArray(metas) ? parseCssColor(pickThemeColor(metas as ThemeColorMeta[])) : null
    } catch (error) {
      console.warn(`[toolbar] cannot read the colour of page ${id}:`, (error as Error).message)
    }
    const current = this.runtime.tabs[id]
    if (!current || current.color === (color ?? undefined)) return
    const before = this.toolbarLine()
    const { color: _old, ...rest } = current
    this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [id]: color ? { ...rest, color } : rest } }
    // A light bar has a line that takes a row of the page's place: the page moves when the colour (and so the line) changes.
    if (this.toolbarLine() !== before) this.layout()
    this.publish()
  }

  /**
   * A page lives in the session it was made in (`sessionKeyOf`): a tab that went into a container, left one, whose container is gone, or whose space
   * now belongs to another profile gets a new page (it loads its address again, with the cookies of the new one). Each window looks at its own pages
   * at its sync: the window that changed the profile of a space dropped its pages at once (`dispatch`), the others held theirs in the old session.
   */
  protected rebuildPagesOfChangedSession(state: SidebarState): void {
    if (this.pages.size === 0) return
    const tabs = new Map(state.tabs.map((t) => [t.id, t]))
    for (const id of [...this.pages.keys()]) {
      const tab = tabs.get(id)
      const made = this.pageSession.get(id)
      if (tab && made !== undefined && made !== this.sessionKeyOf(tab)) this.destroyPage(id)
    }
  }
}
