// A layer of the class Browser (browser.ts; the order of the layers: docs/architecture.md). Sound and media: mute, the media player of the
// sidebar, the volume of a tab.

import { shareableTabs, type ShareTab } from '@shared/display-media'
import { watchTabShare } from './tab-share'
import { tabName } from '@shared/model'
import { MEDIA_PLAYER, addPlayer, prunePlayers, type MediaProbe, type MediaRequest } from '@shared/media-player'
import { activeTab } from '@shared/sidebar'
import { hostOf } from '@shared/url'
import { takesSitePip } from '@shared/floating-video'
import { nameShown, openDetailsLabel, refusedNotice, startedNotice, stopLabel } from '@shared/tab-capture'
import type { Page, PictureInPictureOutcome, TabCaptureEvent } from '../engine/types'
import { t } from '@shared/i18n'
import type { FloatingOwner, FloatingVideo } from './floating-video'
import type { CallOwner, CallWindow } from './call-window'
import type { VideoSpace } from './video-space'
import { onTopHolds, siteToOffer } from '@shared/call-window'
import { getLockService } from '../lock-service'
import { MEDIA_SETTLE_MS } from './browser-base'
import { BrowserActions } from './browser-actions'

export abstract class BrowserMedia extends BrowserActions {
  toggleMute(tabId: string): void {
    const owner = this.ownerOf(tabId)
    if (owner && owner !== this) return owner.toggleMute(tabId)
    const page = this.pages.get(tabId)
    const current = this.runtime.tabs[tabId]
    if (!page || !current) return
    page.setMuted(!current.muted)
    // The sound of this tab is the person's choice from now on: leaving a muted site no longer changes it.
    const held = this.siteMute.get(tabId)
    if (held) this.siteMute.set(tabId, { ...held, lift: false })
    this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [tabId]: { ...current, muted: !current.muted } } }
    this.leader.callWindow?.sessionChanged(tabId)
    this.publish()
  }

  /**
   * The sound of a tab for an extension (shared/tab-capture.ts). An extension that asks while the person has not allowed it is told to them, in the window they
   * are in, with the way to the switch: its details.
   */
  protected onTabCapture(event: TabCaptureEvent): void {
    if (event.kind === 'refused') return this.noticeWindow().showToast(refusedNotice(event.name), { label: openDetailsLabel(), run: () => this.extensionActions?.menu('manage', event.profileId, event.extensionId) }, undefined, { attention: true })
    const pageId = this.engine.pageIdOfTabNumber(event.tabNumber)
    const owner = pageId === undefined ? undefined : this.ownerOf(pageId)
    if (pageId === undefined || !owner) return
    if (event.kind === 'ended') return owner.markCaptured(pageId, undefined, event.muted)
    // The mark of the tab says who listens for as long as it lasts; the notice says it once, with the way to stop it. The name is any text its author wrote: the mark gets it cleaned and cut, as the notice does.
    owner.markCaptured(pageId, nameShown(event.name))
    const title = this.store.get().tabs.find((tab) => tab.id === pageId)?.title ?? ''
    this.noticeWindow().showToast(startedNotice(event.name, title), { label: stopLabel(), run: () => owner.stopTabCapture(pageId) })
  }

  /**
   * An extension left the profile (uninstalled, its folder removed) or is no longer the one the person chose (its folder asks for other permissions, or has another identifier):
   * what the person allowed it to capture goes, so that one that comes back with the same identifier has to be allowed again.
   */
  protected forgetTabCaptureConsent(profileId: string, extensionId: string): void {
    // The new tab it was given goes with it, for the same reason.
    if (this.store.get().settings.profiles[profileId]?.newTabExtension === extensionId) this.dispatch({ type: 'extension/set-new-tab', profileId, extensionId, allowed: false })
    if (this.store.get().settings.profiles[profileId]?.tabCaptureExtensions?.includes(extensionId) !== true) return
    this.dispatch({ type: 'extension/set-tab-capture', profileId, extensionId, allowed: false })
  }

  /**
   * Nor does the agreement to drive the proxy outlive the extension. Removed by the person, it gives its proxy back, and that is said; a folder
   * that changed leaves the route cut (`withProxyForgotten`).
   */
  protected forgetProxyConsent(profileId: string, extensionId: string, removed: boolean): void {
    const held = this.store.get().settings.profiles[profileId]?.proxyPilot
    if (held?.id !== extensionId) return
    this.dispatch({ type: 'extension/forget-proxy-control', profileId, extensionId, removed })
    if (removed && held.server !== undefined) this.sayProxyGivenBack(t('extension-actions.proxy-rendu-name-est-desinstallee', { name: held.name }))
  }

  /** The proxy of a profile failed a page: the mark of the sidebar blinks once, to show where the proxy comes from. */
  blinkProxyMark(profileId: string): void {
    this.proxyFailures[profileId] = (this.proxyFailures[profileId] ?? 0) + 1
    this.publish()
  }

  /** As for the capture: an extension that left the profile, or is no longer the one that was chosen, has to be allowed to run user scripts again. */
  protected forgetUserScriptsConsent(profileId: string, extensionId: string): void {
    if (this.store.get().settings.profiles[profileId]?.userScriptExtensions?.includes(extensionId) !== true) return
    this.dispatch({ type: 'extension/set-user-scripts', profileId, extensionId, allowed: false })
  }

  /**
   * `chrome.proxy.settings` of the extension the person allowed: the route goes in the settings, which apply it (the action does, in `dispatch`).
   * A proxy given back is said: the pages of the profile leave by their own road again from then on.
   */
  protected holdExtensionProxy(profileId: string, extensionId: string, route: { server: string; bypass: string[] } | null): void {
    const held = this.store.get().settings.profiles[profileId]?.proxyPilot
    if (held?.id !== extensionId) return
    this.dispatch({ type: 'extension/set-proxy-route', profileId, extensionId, route })
    if (route === null && held.server !== undefined) this.sayProxyGivenBack(t('browser.name-a-rendu-le-proxy', { name: held.name }))
  }

  /**
   * The mark of a tab an extension captures the sound of (`by`: its name), or none once the capture is over; then `muted` is the state the sound went back to: the
   * speaker of the row follows the real one, which the person may have changed meanwhile.
   */
  markCaptured(tabId: string, by: string | undefined, muted?: boolean): void {
    if (this.win.isDestroyed()) return
    const current = this.runtime.tabs[tabId]
    if (!current) return
    const { capturedBy: _was, ...rest } = current
    this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [tabId]: { ...rest, ...(muted !== undefined ? { muted } : {}), ...(by !== undefined ? { capturedBy: by } : {}) } } }
    // The list of muted sites may have changed while the capture held the page.
    if (by === undefined) this.applySiteMute(tabId)
    this.layout()
    this.publish()
  }

  /** The tabs a call in the tab `askingId` may be offered: none from a private window or a locked space. */
  shareableTabsFor(askingId: string): { space: string; tabs: ShareTab[] } {
    const owner = this.ownerOf(askingId)
    if (owner && owner !== this) return owner.shareableTabsFor(askingId)
    const state = this.store.get()
    const spaceId = state.tabs.find((tab) => tab.id === askingId)?.spaceId
    const space = state.spaces.find((item) => item.id === spaceId)
    if (!space || this.isPrivate() || getLockService()?.lockedSpaces().includes(space.id)) return { space: '', tabs: [] }
    return { space: space.name, tabs: shareableTabs(state.tabs, askingId, (id) => (this.ownerOf(id) ?? this).pages.has(id)) }
  }

  /** A tab was picked for a call: its row and its bar say so while it is captured. */
  tabShared(tabId: string, to: { site: string; tabId: string }): void {
    const owner = this.ownerOf(tabId) ?? this
    owner.markShared(tabId, to)
    watchTabShare({
      captured: () => (this.ownerOf(tabId) ?? this).pages.get(tabId)?.isBeingCaptured?.() === true,
      ended: () => (this.ownerOf(tabId) ?? this).markShared(tabId, undefined)
    })
    const tab = this.store.get().tabs.find((item) => item.id === tabId)
    if (tab) this.showToast(t('share-picker.onglet-partage', { title: tabName(tab), site: to.site }))
  }

  markShared(tabId: string, to: { site: string; tabId: string } | undefined): void {
    if (this.win.isDestroyed()) return
    const current = this.runtime.tabs[tabId]
    if (!current) return
    const { sharedWith: _was, ...rest } = current
    this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [tabId]: { ...rest, ...(to ? { sharedWith: to } : {}) } } }
    this.publish()
  }

  /** The person stops the capture of the sound of a tab (its mark, its menu, the notice): the extension is asked to end its stream and the sound comes back. */
  stopTabCapture(tabId: string): void {
    const owner = this.ownerOf(tabId)
    if (owner && owner !== this) return owner.stopTabCapture(tabId)
    const tabNumber = this.engine.tabNumberOf(tabId)
    if (tabNumber !== undefined) this.engine.stopTabCapture(tabNumber)
  }

  // ---- « Image dans l'image »: Lucium's floating video window (floating-video.ts) ----

  /** Lucium's floating video window, made by index.ts for the whole group: the main window's browser holds it. */
  setFloatingVideo(floating: FloatingVideo): void {
    this.floatingVideo = floating
  }

  /** "Image dans l'image" from the menu: the video of the tab on screen (the pane the user is in). Never in a private window; what keeps it from floating is said, and logged. */
  async floatMainVideo(): Promise<void> {
    this.followPaneFocus()
    const tab = activeTab(this.store.get())
    const page = this.activePage()
    if (!tab || !page || this.isPrivate()) {
      console.info(`[pip] stopped before the page: page ${page ? 'there' : 'missing'}, private ${this.isPrivate()}`)
      return
    }
    await this.floatTabVideo(tab.id)
  }

  /**
   * Floats the video of a tab (the menu, the button of the media player): in Lucium's window when the video is in the page itself; in the system's
   * window when it is in a frame of the page (an embedded player, which Lucium's window cannot bring forward: the user is told), or when Lucium's
   * window cannot take the page (logged). Never for a tab of a private window. True when a video floats.
   * `framed` floats a video of a frame chosen by the person: the page itself is then not looked at, whose own video would float in its place.
   */
  async floatTabVideo(tabId: string, framed?: () => Promise<PictureInPictureOutcome>): Promise<boolean> {
    const owner = this.ownerOf(tabId) ?? this
    const page = owner.pages.get(tabId)
    if (!page || owner.isPrivate()) return false
    // A tab in a call goes whole into the call mini window: one video of it would most likely be the user's own camera. Not a private tab, which never goes there.
    if (page.usesCapture?.() === true && this.callChoices().some((call) => call.tabId === tabId)) return this.openCall(tabId)
    if (framed) return this.tellFramedVideo(await framed())
    const floating = this.leader.floatingVideo
    if (floating) {
      const outcome = await floating.float(owner.floatingOwner(), tabId, page)
      const detail = outcome.ok ? undefined : outcome.detail
      console.info(`[pip] "Image dans l'image" in Lucium's window: ${outcome.ok ? 'ok' : outcome.reason}${detail ? ` (${detail})` : ''}`)
      if (outcome.ok) {
        this.leader.autoPip.floatedByHand()
        return true
      }
      if (outcome.reason === 'busy' || outcome.reason === 'gone') return false
      if (outcome.reason === 'no-video') {
        this.showToast(t('browser.aucune-video-a-faire-flotter'))
        return false
      }
      if (outcome.reason === 'frame') return this.tellFramedVideo((await page.floatFrameVideo?.()) ?? { ok: false as const, reason: 'no-video' as const })
      console.warn(`[pip] Lucium's window could not take the page (${detail ?? outcome.reason}): the system's window instead`)
    }
    const outcome = await page.floatMainVideo()
    if (outcome.ok) this.leader.autoPip.floatedByHand()
    const detail = (outcome as { detail?: string }).detail
    console.info(`[pip] "Image dans l'image": ${outcome.ok ? 'ok' : outcome.reason}${detail ? ` (${detail})` : ''}`)
    if (outcome.ok) return true
    if (outcome.reason === 'already' || outcome.reason === 'gone') return false
    console.error(`[pip] "Image dans l'image" failed (${outcome.reason}): ${outcome.detail ?? ''}`)
    this.showToast(outcome.reason === 'no-video' ? t('browser.aucune-video-a-faire-flotter') : t('browser.image-dans-l-image-n-a-pas-pu-demarrer'))
    return false
  }

  /** The video of a frame went to the system's window, or did not: either way it is said. */
  private tellFramedVideo(outcome: PictureInPictureOutcome): boolean {
    if (outcome.ok) {
      this.leader.autoPip.floatedByHand()
      this.showToast(t('browser.video-d-un-cadre-fenetre-du-systeme'))
      return true
    }
    console.error(`[pip] the video of a frame did not float (${outcome.reason}): ${outcome.detail ?? ''}`)
    this.showToast(outcome.reason === 'no-video' ? t('browser.aucune-video-a-faire-flotter') : t('browser.image-dans-l-image-n-a-pas-pu-demarrer'))
    return false
  }

  /**
   * A tab was left while a video was being watched (the automatic picture): it floats in Lucium's window, or in the system's when Lucium's cannot
   * take the page (a private window, a page that cannot be lent). False when nothing floated (no video being watched, or the system refused).
   */
  protected async floatWatchedVideo(tabId: string, page: Page): Promise<boolean> {
    const floating = this.leader.floatingVideo
    const owner = this.ownerOf(tabId) ?? this
    if (floating && page.watchedVideoCanFloat && !owner.isPrivate()) {
      if (!(await page.watchedVideoCanFloat())) return false
      // The tab may have been chosen again while the page was asked: floating would lend away the view it shows, leaving its page empty.
      if (this.visible.has(tabId)) return false
      const outcome = await floating.float(owner.floatingOwner(), tabId, page)
      if (outcome.ok) return true
      console.warn(`[pip] the automatic picture could not use Lucium's window (${outcome.reason}${outcome.detail ? `: ${outcome.detail}` : ''}): the system's window instead`)
    }
    return page.setPictureInPicture(true, 'tab-switch')
  }

  /**
   * The site's own Picture in Picture button opened the system's window (heard by the media bridge): its design is not Lucium's, so the video is taken
   * into Lucium's floating window instead (`sitePictureInPictureInLucium`). Where that cannot be done (a private window, a page Lucium cannot lend) or
   * fails, the system's window stays or comes back, as the site asked.
   */
  protected async takeSitePictureInPicture(tabId: string): Promise<void> {
    const owner = this.ownerOf(tabId) ?? this
    const page = owner.pages.get(tabId)
    // The site of a call chose which video it floats: taking it into Lucium's window would pick another one, most likely the user's own camera.
    if (page?.usesCapture?.() === true) return
    if (!page || !this.leader.floatingVideo || !takesSitePip({ setting: this.store.get().settings.sitePictureInPictureInLucium, privateWindow: owner.isPrivate(), floatingTab: this.leader.floatingVideo.floatingTab(), tabId })) return
    // Which video the site chose is kept before the system's window closes: the page may hold a larger one that plays (a preview).
    const held = (await page.holdSiteVideo?.()) === true
    if (!held) console.warn('[pip] the video the site opened was not found in the page: the usual choice floats')
    try {
      // The system's window goes first: the video is then free to be taken into ours (and a protected one goes on playing, it is the same page).
      await page.setPictureInPicture(false)
      if (await this.floatTabVideo(tabId)) return
      // Nothing floated in ours (another video was starting, the page refused): the site's request is not left unanswered.
      if (this.leader.floatingVideo.floatingTab() !== tabId) {
        const outcome = await page.floatMainVideo()
        if (!outcome.ok && outcome.reason !== 'gone' && outcome.reason !== 'already') console.warn(`[pip] the site's Picture in Picture could not be given back (${outcome.reason}): ${outcome.detail ?? ''}`)
      }
    } finally {
      if (held && (await page.releaseSiteVideo?.()) === false) console.warn('[pip] the video the site opened left the page while it was taken over: another may have floated')
    }
  }

  /** The mark of a floating tab in the sidebar (`show`: its window comes to the front) or the place of its page (`back`: the video comes back to the tab). */
  floatingVideoTab(tabId: string, command: 'show' | 'back'): void {
    const call = this.leader.callWindow
    if (call?.tab() === tabId) {
      if (command === 'back') call.back(tabId)
      else call.show(true)
      return
    }
    const floating = this.leader.floatingVideo
    if (!floating || floating.floatingTab() !== tabId) return
    if (command === 'back') floating.back(tabId)
    else floating.show()
  }

  // ---- the call mini window (call-window.ts): the whole page of a tab in a call ----

  /** The call mini window, made by index.ts for the whole group; `changed` rebuilds the menus, which list the calls. */
  /** The window of a page's full screen in its own Space, made with the other own windows (own-windows-wiring.ts). */
  setVideoSpace(space: VideoSpace): void {
    this.videoSpace = space
  }

  setCallWindow(window: CallWindow, changed: () => void): void {
    this.callWindow = window
    this.callsListener = changed
  }

  /**
   * Takes the page of a tab, in a call or not, into the mini window (File, the menu of the tab, « Image dans l'image », leaving a listed site). False
   * when nothing went there; a refusal of the page is said, unless `quiet` (nobody asked: leaving a listed site).
   */
  openCall(tabId: string, quiet = false): boolean {
    const window = this.leader.callWindow
    const owner = this.ownerOf(tabId) ?? this
    const page = owner.pages.get(tabId)
    if (!window || !page || !(this.callChoices().some((call) => call.tabId === tabId) || this.pageMayGo(tabId))) {
      console.info(`[call] no mini window for tab ${tabId}: its page may not go there`)
      return false
    }
    if (owner.fullscreenTab === tabId) void owner.leaveHtmlFullscreen(tabId)
    if (window.open(owner.callOwner(), tabId, page, !quiet)) {
      this.leader.autoPip.floatedByHand()
      return true
    }
    console.warn(`[call] the page of tab ${tabId} could not be lent to the mini window`)
    if (!quiet) this.showToast(t(page.usesCapture?.() === false ? 'call-window.echec-page' : 'call-window.echec'))
    return false
  }

  /**
   * A tab of a listed site was left (the layout asks after its pass, the page not being lent in the middle of one): nothing when it is on screen again,
   * here or in another window, or when something is already in the mini window. True when the page went there.
   */
  protected openListedPage(tabId: string): boolean {
    const window = this.leader.callWindow
    if (!window || window.tab() !== null || [...this.leader.group].some((browser) => browser.visible.has(tabId))) return false
    return this.openCall(tabId, true)
  }

  /** The first tab of this window that is in a call and not on screen: never a private one, one a lock hides, or one already in the mini window. */
  protected callElsewhere(): string | undefined {
    const visible = new Set(this.visibleIds())
    return this.store.get().tabs.find((tab) => {
      const info = this.runtime.tabs[tab.id]
      return info?.call !== undefined && !info.callOut && !tab.private && !visible.has(tab.id) && !this.isTabLocked(tab)
    })?.id
  }

  /** The lock changed: a call it hides goes back behind it. */
  releaseLockedCall(): void {
    const lock = getLockService()
    this.leader.callWindow?.releaseLocked((spaceId) => lock?.isAppLocked() === true || (spaceId !== undefined && lock?.isSpaceLocked(spaceId) === true))
    this.leader.callsListener?.()
  }

  /** A page was given the camera, the microphone or a screen: the menus list the call, and the mini window warns of a share. */
  protected onCaptureChanged(): void {
    this.leader.callWindow?.shareChanged()
    // A page taken out by hand that is now in a call: its row and its place name a call.
    const out = this.leader.callWindow?.tab()
    if (out && this.pages.has(out)) this.markCall(out, true)
    this.leader.callsListener?.()
  }

  protected callOwner(): CallOwner {
    return {
      showTab: (tabId, focus) => this.floatingOwner().showTab(tabId, focus),
      callChanged: (tabId, out) => this.markCall(tabId, out),
      siteOf: (tabId) => this.floatingOwner().siteOf(tabId),
      sessionOf: (tabId) => (this.ownerOf(tabId) ?? this).runtime.tabs[tabId]?.call,
      control: (tabId, control) => {
        const page = (this.ownerOf(tabId) ?? this).pages.get(tabId)
        void page?.controlMedia(control).catch((error: unknown) => console.error('[call] the gesture could not be passed to the site:', error instanceof Error ? error.message : String(error)))
      },
      spaceOf: (tabId) => this.store.get().tabs.find((tab) => tab.id === tabId)?.spaceId,
      schemeOf: (tabId) => {
        const owner = this.ownerOf(tabId) ?? this
        return owner.forcedScheme(owner.store.get().tabs.find((tab) => tab.id === tabId)?.spaceId)
      },
      screenShared: () => [...this.leader.group].some((browser) => [...browser.pages.values()].some((page) => page.sharesScreen?.() === true)),
      windowBounds: () => (this.win.isDestroyed() ? null : this.win.getBounds()),
      sidebarRight: () => this.placement().right,
      pageOf: (tabId) => {
        const owner = this.ownerOf(tabId) ?? this
        const tab = owner.store.get().tabs.find((item) => item.id === tabId)
        const state = owner.runtime.tabs[tabId]
        return { title: tab ? tabName(tab) : '', audible: state?.audible === true, muted: state?.muted === true }
      },
      toggleMute: (tabId) => this.toggleMute(tabId),
      offerSite: (tabId) => {
        const owner = this.ownerOf(tabId) ?? this
        const url = owner.store.get().tabs.find((item) => item.id === tabId)?.url ?? ''
        const { miniWindowSites, miniWindowAsked } = this.store.get().settings
        const site = siteToOffer(url, miniWindowSites, miniWindowAsked)
        if (site) this.dispatch({ type: 'settings/update', patch: { miniWindowAsked: [...miniWindowAsked, site] } })
        return site
      },
      alwaysFloat: (site) => {
        const sites = this.store.get().settings.miniWindowSites
        if (!sites.includes(site)) this.dispatch({ type: 'settings/update', patch: { miniWindowSites: [...sites, site] } })
      }
    }
  }

  /** The row of a tab whose call is out carries a mark, and the place of its page says where it is; the page leaves the window or comes back to it. */
  private markCall(tabId: string, out: boolean): void {
    if (this.win.isDestroyed()) return
    const current = this.runtime.tabs[tabId]
    if (current) {
      const { callOut: _was, ...rest } = current
      this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [tabId]: out ? { ...rest, callOut: { onTop: onTopHolds(process.platform, process.env['XDG_SESSION_TYPE']), ...(this.pages.get(tabId)?.usesCapture?.() === false ? { page: true as const } : {}) } } : rest } }
    }
    this.layout()
    this.publish()
    this.leader.callsListener?.()
  }

  /** What the floating video window needs of this window: the tab it shows, its sound, its row and the place of its page. */
  protected floatingOwner(): FloatingOwner {
    return {
      showTab: (tabId, focus) => {
        this.dispatch({ type: 'tab/select', id: tabId })
        if (focus && !this.win.isDestroyed()) {
          this.win.show()
          this.win.focus()
        }
      },
      broughtBack: (tabId) => void this.leader.autoPip.returning(tabId),
      tabMuted: (tabId) => this.runtime.tabs[tabId]?.muted === true,
      // The sidebar's speaker follows: the same change as its own button.
      setTabMuted: (tabId, muted) => {
        if ((this.runtime.tabs[tabId]?.muted === true) !== muted) this.toggleMute(tabId)
      },
      floatingChanged: (tabId, floating) => this.markFloating(tabId, floating),
      siteOf: (tabId) => hostOf(this.store.get().tabs.find((t) => t.id === tabId)?.url ?? ''),
      titleOf: (tabId) => {
        const tab = this.store.get().tabs.find((each) => each.id === tabId)
        return tab ? tabName(tab) : ''
      },
      windowBounds: () => (this.win.isDestroyed() ? null : this.win.getBounds())
    }
  }

  /** The row of a floating tab carries a mark, and the place of its page says where it is; the page leaves the window or comes back to it. */
  private markFloating(tabId: string, floating: boolean): void {
    // A window that is closing (the application quits) has nothing left to lay out.
    if (this.win.isDestroyed()) return
    const current = this.runtime.tabs[tabId]
    if (current) {
      const { floating: _was, ...rest } = current
      this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [tabId]: floating ? { ...rest, floating: true } : rest } }
    }
    this.layout()
    this.publish()
  }

  // ---- media players: the bar at the foot of the sidebar for a tab that plays sound while it is not on screen (media-player.ts) ----

  /** Plays or pauses the media of a tab, whether or not it is the one on screen: what the page does now decides which. */
  toggleMedia(tabId: string): void {
    void this.toggleMediaOf(tabId).catch((error: unknown) => console.error('[media] cannot play or pause the tab:', error instanceof Error ? error.message : String(error)))
  }

  private async toggleMediaOf(tabId: string): Promise<void> {
    const owner = this.ownerOf(tabId) ?? this
    const page = owner.pages.get(tabId)
    const probe = await page?.probeMedia()
    if (!page || !probe) return
    const command = probe.playing ? 'pause' : 'play'
    // What the click did is shown at once; the events of the page then confirm it (or correct it) with a probe of their own.
    if (await page.controlMedia(command)) owner.noteMedia(tabId, { playing: command === 'play' })
    owner.refreshMedia(tabId)
  }

  /** Opens the player of a tab that was just left while it made sound. */
  protected openMediaPlayer(tabId: string, publish = true): void {
    // What the page was asked for an earlier player (a document with no media, say) is not what it holds now: it is asked again.
    const owner = this.ownerOf(tabId) ?? this
    const current = owner.runtime.tabs[tabId]
    if (current) {
      const { media: _media, playing: _playing, video: _video, position: _position, positionAt: _positionAt, duration: _duration, picture: _picture, protected: _protected, ...rest } = current
      owner.runtime = { ...owner.runtime, tabs: { ...owner.runtime.tabs, [tabId]: rest } }
    }
    this.mediaPlayers = addPlayer(this.mediaPlayers, tabId)
    // A tab that is back on screen by now (the picture in picture took a moment to answer) has no use for one.
    this.pruneMediaPlayers()
    this.refreshMedia(tabId)
    if (publish) this.publish()
  }

  /** Takes away the players that no longer make sense, and gives their tabs their own volume back. */
  protected pruneMediaPlayers(): void {
    if (this.mediaPlayers.length === 0) return
    const state = this.store.get()
    const onScreen = new Set(this.visibleIds())
    const group = this.runtimeOfGroup()
    // With the media player switched off the players go, and each tab is given its own volume back.
    const kept = state.settings.mediaPlayer ? prunePlayers(this.mediaPlayers, { exists: (id) => state.tabs.some((t) => t.id === id), visible: (id) => onScreen.has(id), info: (id) => group.tabs[id] }) : []
    if (kept === this.mediaPlayers) return
    const gone = this.mediaPlayers.filter((id) => !kept.includes(id))
    this.mediaPlayers = kept
    for (const id of gone) this.releaseMedia(id)
  }

  /** A player ends: the tab is no longer driven from the sidebar, so it plays at the page's own volume again. */
  protected releaseMedia(tabId: string): void {
    const owner = this.ownerOf(tabId) ?? this
    clearTimeout(owner.mediaDue.get(tabId))
    owner.mediaDue.delete(tabId)
    this.stopMediaClocks(tabId)
    if (owner.runtime.tabs[tabId]?.volume !== undefined) owner.setTabVolume(tabId, 1)
    if (owner.runtime.tabs[tabId]?.rate !== undefined) owner.setTabRate(tabId, 1)
  }

  /** The buttons of a media player. Only a tab that has a player is driven from here. */
  mediaRequest(request: MediaRequest): void {
    const { tabId } = request
    if (!this.mediaPlayers.includes(tabId)) return
    const owner = this.ownerOf(tabId) ?? this
    const page = owner.pages.get(tabId)
    switch (request.command) {
      case 'back':
        owner.dispatch({ type: 'tab/select', id: tabId })
        break
      case 'close':
        this.mediaPlayers = this.mediaPlayers.filter((id) => id !== tabId)
        this.releaseMedia(tabId)
        this.publish()
        break
      case 'toggle':
        this.toggleMedia(tabId)
        break
      case 'previous':
      case 'next':
      case 'rewind':
      case 'forward':
        void page?.controlMedia(request.command).then(
          () => this.refreshMedia(tabId),
          (error: unknown) => console.error('[media] cannot move in the media of the tab:', error instanceof Error ? error.message : String(error))
        )
        break
      case 'pip':
        void this.floatTabVideo(tabId).then(
          // The floating window is the control now.
          (entered) => {
            if (!entered) return
            this.mediaPlayers = this.mediaPlayers.filter((id) => id !== tabId)
            this.releaseMedia(tabId)
            this.publish()
          },
          (error: unknown) => console.error('[pip] cannot enter Picture in Picture:', error)
        )
        break
      case 'volume':
        owner.setTabVolume(tabId, request.volume)
        break
      case 'rate':
        owner.setTabRate(tabId, request.rate)
        break
    }
  }

  /** The level of a whole tab, 0 to 1: its pages scale what their media asks for by it (1 puts it back to the page's own). */
  setTabVolume(tabId: string, volume: number): void {
    const owner = this.ownerOf(tabId) ?? this
    const page = owner.pages.get(tabId)
    const current = owner.runtime.tabs[tabId]
    if (!page || !current) return
    page.setVolume(volume)
    const { volume: _before, ...rest } = current
    owner.runtime = { ...owner.runtime, tabs: { ...owner.runtime.tabs, [tabId]: volume === 1 ? rest : { ...rest, volume } } }
    owner.publish()
  }

  /** The playback speed of a whole tab (1 gives it back to the page), kept while its media player is there, as the volume is. */
  setTabRate(tabId: string, rate: number): void {
    const owner = this.ownerOf(tabId) ?? this
    const page = owner.pages.get(tabId)
    const current = owner.runtime.tabs[tabId]
    if (!page || !current) return
    page.setPlaybackRate(rate)
    const { rate: _before, ...rest } = current
    owner.runtime = { ...owner.runtime, tabs: { ...owner.runtime.tabs, [tabId]: rate === 1 ? rest : { ...rest, rate } } }
    owner.publish()
  }

  /** Asks the page what its media is doing, and keeps the answer for the player. */
  private refreshMedia(tabId: string): void {
    const owner = this.ownerOf(tabId) ?? this
    const page = owner.pages.get(tabId)
    if (!page) return
    void page.probeMedia().then(
      (probe) => (probe ? owner.noteMedia(tabId, probe) : undefined),
      (error: unknown) => console.error('[media] cannot read the media of a page:', error instanceof Error ? error.message : String(error))
    )
  }

  /** What the player shows of a tab's media. A tab whose page has no media left loses its player. */
  private noteMedia(tabId: string, facts: Partial<MediaProbe>): void {
    const current = this.runtime.tabs[tabId]
    if (!current) return
    // A whole answer of the page (it says whether there is media) replaces the times and the picture of the one before.
    const { position: _position, positionAt: _positionAt, duration: _duration, picture, protected: _protected, ...rest } = current
    const kept = facts.media === undefined ? current : { ...rest, ...(facts.picture === undefined && picture !== undefined && facts.media ? { picture } : {}) }
    this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [tabId]: { ...kept, ...facts, ...(facts.position === undefined ? {} : { positionAt: Date.now() }) } } }
    for (const browser of this.group) {
      browser.pruneMediaPlayers()
      browser.watchPlayer(tabId)
    }
    this.publish()
  }

  /** The clocks of a player: a media that plays is looked at again, a card paused for ten minutes goes (planche A02). */
  protected watchPlayer(tabId: string): void {
    if (!this.mediaPlayers.includes(tabId)) return
    const playing = (this.ownerOf(tabId) ?? this).runtime.tabs[tabId]?.playing
    clearTimeout(this.mediaRefresh.get(tabId))
    this.mediaRefresh.delete(tabId)
    if (playing === true) {
      clearTimeout(this.mediaExpiry.get(tabId))
      this.mediaExpiry.delete(tabId)
      this.mediaRefresh.set(tabId, setTimeout(() => this.refreshMedia(tabId), MEDIA_PLAYER.refreshMs))
    } else if (playing === false && !this.mediaExpiry.has(tabId)) {
      this.mediaExpiry.set(
        tabId,
        setTimeout(() => {
          this.mediaPlayers = this.mediaPlayers.filter((id) => id !== tabId)
          this.releaseMedia(tabId)
          this.mediaExpired.add(tabId)
          this.publish()
        }, MEDIA_PLAYER.pausedMs)
      )
    }
  }

  private stopMediaClocks(tabId: string): void {
    clearTimeout(this.mediaRefresh.get(tabId))
    this.mediaRefresh.delete(tabId)
    clearTimeout(this.mediaExpiry.get(tabId))
    this.mediaExpiry.delete(tabId)
  }

  /** The media of a tab started or stopped (an event of the page): when it has a player, it is asked what it does now. */
  protected mediaChanged(tabId: string): void {
    // A card that went after a long pause comes back with the sound.
    if (this.mediaExpired.has(tabId) && (this.ownerOf(tabId) ?? this).runtime.tabs[tabId]?.audible === true) {
      this.mediaExpired.delete(tabId)
      if (this.store.get().settings.mediaPlayer && !this.visibleIds().includes(tabId)) return this.openMediaPlayer(tabId)
    }
    if (!this.mediaPlayers.includes(tabId) || this.mediaDue.has(tabId)) return
    this.mediaDue.set(
      tabId,
      setTimeout(() => {
        this.mediaDue.delete(tabId)
        this.refreshMedia(tabId)
      }, MEDIA_SETTLE_MS)
    )
  }
}
