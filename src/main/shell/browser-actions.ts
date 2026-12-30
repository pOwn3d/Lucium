// A layer of the class Browser (browser.ts; the order of the layers: docs/architecture.md). The actions applied to the state (from the
// interface or from the shell), the notices they lead to, and the profiles.

import { erasesSharedContainers } from '@shared/private-route'
import { liveTokenStore } from './live-tokens-electron'
import { foldersOutsideProfiles, mineHosts } from './live-tokens'
import type { ClosedHistory, SidebarState } from '@shared/model'
import { newlyArchived } from '@shared/archive'
import { javascriptHostOf } from '@shared/site-javascript'
import { parseSiteHost } from '@shared/site-data'
import { referencedImages } from '@shared/space-image'
import { activeProfileId, profileLabel, profilesInUse } from '@shared/profiles'
import { tabHistory } from '../tab-history-store'
import { changedSettings, inheritedSettings, privateAction } from '@shared/private-window'
import { guestInherited } from '@shared/guest-window'
import { touchesWindowLook } from '@shared/window-look'
import { PROXY_GIVEN_BACK_MS } from '@shared/toast'
import { containerById } from '@shared/containers'
import { readLaterNotice, readLaterOffersList, readLaterOutcome } from '@shared/read-later'
import { paneClosedUndo } from '@shared/split-bar'
import { tidyNotice, tidyOutcome } from '@shared/tab-grouping'
import { hiddenIds, lockRefusalMessage, lockRefuses, namesHiddenId, sparingLockedSpaces } from '@shared/lock'
import { closedHistoryOf } from '@shared/closed-history'
import { confirmedPurge, unusedProfileIds } from '@shared/profile-purge'
import { profileDeletionRefusal, retiredSettings, retiredToSweep } from '@shared/profile-retire'
import { activeTab, type Action } from '@shared/sidebar'
import type { TabCloseByUser } from '@shared/tab-close'
import { hostOf } from '@shared/url'
import type { Page } from '../engine/types'
import { askToLeave } from '../engine/unload-guard'
import { readerUnavailableNotice } from '@shared/reader'
import { applyWithDeveloperTools } from './devtools-command'
import { EngineSilentError, eraseProfile, eraseProfiles } from './profile-erase'
import { WHOLE_STATE_ACTIONS } from '@shared/site-clear'
import { errorJournal } from '../error-journal'
import { errorLog } from '../error-log'
import { CLEAR_EVERYTHING, CLEAR_PERIODS, identityActions, profilesToClear, takesSiteSettings, type ClearAllScope, type ClearCounts, type ClearRequest, type ClearWhat } from '@shared/clear-all'
import { historyRangeBounds } from '@shared/history-range'
import { changesSession } from '@shared/tab-transfer'
import { windowsAreIndependent } from '@shared/window-tabs'
import { bookmarkNotice, bookmarkOutcome } from '@shared/bookmarks'
import { opensInNewWindow, workViewRemovedUndo, workViewSaved, workViewShown } from '@shared/work-views'
import { favoriteAddedUndo, favoriteRemovedUndo } from '@shared/favorite-undo'
import { liveCtx } from '../store'
import { getOfflineCopies } from '../offline-copies'
import { getKeptCopies } from '../kept-copies'
import { getSessionBackups } from './backups'
import { livingSpacesOf, type LivingSpaces } from '@shared/session-backups'
import { countSiteSettings, settingsOfAllBut } from '@shared/site-own-settings'
import { OfflineCopyTaker } from './offline-copy-taker'
import { getLockService } from '../lock-service'
import { sweepSpaceImages } from './space-images-electron'
import { t, tp } from '@shared/i18n'
import { IMAGE_SWEEP_ACTIONS, PROFILE_ID, RELOAD_ALL_LOAD_LIMIT_MS } from './browser-base'
import { BrowserNetwork } from './browser-network'
import { sidebarCauseOf } from './sidebar-trace'
import { isListedTab } from '@shared/model'

/** Where each tab the interface closed was, by group of windows: what the task manager's « Annuler » needs to put it back (kept in memory only). */
const closedPlaces = new WeakMap<object, Map<string, { window: unknown; index: number; parentId: string | undefined }>>()

/** A page the user clicked or typed in is asked before its tab closes; any other goes at once. */
const asksBeforeClosing = (page: Page | undefined): boolean => page?.release !== undefined && page.touched?.() === true

const spacesOfProfiles = (state: SidebarState, profileIds: readonly string[]): ReadonlySet<string> =>
  new Set(state.spaces.filter((space) => profileIds.includes(space.profileId)).map((space) => space.id))

/** Everything was erased but a copy of the session or of the state still holds tabs. */
class TabsLeftInCopies extends Error {
  constructor() {
    super(t('profile-erase.des-onglets-restent-dans-des-copies'))
  }
}

/**
 * The tabs and archive of whole profiles leave the copies of the session and of the state, and with `livingSpaces` (the profiles are deleted) their
 * favourites and pinned tabs too. Answers false when one of them still holds them.
 */
function forgetKeptProfiles(profileIds: readonly string[], spaces: ReadonlySet<string>, livingSpaces?: LivingSpaces): boolean {
  const profiles = new Set(profileIds)
  const sessions = (getSessionBackups()?.forgetProfiles?.(profiles, spaces, livingSpaces)?.left ?? 0) === 0
  const states = getKeptCopies()?.forget({ kind: 'profiles', profileIds: profiles, ...(livingSpaces ? { livingSpaces } : {}) }, spaces) ?? true
  return sessions && states
}

export abstract class BrowserActions extends BrowserNetwork {
  /** « Proxy rendu » (mock-up PX01): the whole name of the extension, and the way back to the extensions. */
  protected sayProxyGivenBack(words: string): void {
    const window = this.noticeWindow()
    window.showToast(words, { label: t('browser.rouvrir-les-extensions'), run: () => window.openExtensionsTab() }, undefined, { whole: true, exactly: PROXY_GIVEN_BACK_MS })
  }

  /**
   * An action the interface asks for. The interface was never shown the tabs and folders a lock hides, so an action that names one (an id it
   * could only have forged or kept from before) is refused; the main process' own actions on them go through `dispatch`.
   */
  dispatchFromInterface(action: Action): void {
    if (action.type === 'archive/restore' && action.back === true) return this.restoreInPlace(action.id)
    // The task manager lists the tabs of every window: with windows of their own, the window that lists this one acts (and checks its own lock).
    if ((action.type === 'tab/close' || action.type === 'tab/archive' || action.type === 'tab/select') && !this.store.get().tabs.some((tab) => tab.id === action.id)) {
      const owner = [...this.group].find((browser) => browser !== this && browser.store.get().tabs.some((tab) => tab.id === action.id))
      if (owner) return owner.dispatchFromInterface(action)
    }
    if (this.namesLockedTarget(action)) {
      console.warn(`[lock] refused ${String((action as { type?: unknown }).type).slice(0, 64)} from the interface: it names a tab or a folder a lock hides`)
      return
    }
    if (action.type === 'tab/archive' || action.type === 'tab/remove-pinned') this.notePlace(action.id)
    // A click on a tab asks for its page, whatever this launch held (`holdShownTabs`). It is also the button of the waiting page.
    if (action.type === 'tab/select') this.releaseHeld(action.id)
    // The interface never decides which spaces « Vider l'archive » spares.
    const asked: Action = action.type === 'archive/clear' ? { type: 'archive/clear' } : action
    // An empty tab the user asked for (⌘T, the command bar): it is closed once left unused (shell/blank-tab-watch.ts).
    this.blankTabs.applyFromInterface(asked, () =>
      // The Developer Mode row of the site panel, switched on, shows the page's developer tools too.
      applyWithDeveloperTools(asked, { developerHosts: () => this.store.get().settings.developerHosts, apply: (each) => (each.type === 'tab/archive' || each.type === 'tab/close' || each.type === 'tab/remove-pinned' ? this.closeByUser(each) : this.dispatch(each)), showTools: () => this.devTools('tools') })
    )
  }

  /**
   * The user closes one tab (⌘W, its cross, its menu, a gesture). A page the user clicked or typed in may ask to confirm leaving it (its `beforeunload`:
   * a draft, a form it guards): it is asked before the tab goes, and the answer is the user's. Any other page cannot hold the close (Chromium's own
   * rule), so its tab goes at once, as it always did. A tab closed by the shell or by a page goes through `dispatch`, without a question.
   */
  closeByUser(action: TabCloseByUser): void {
    const owner = this.ownerOf(action.id)
    const page = owner?.pages.get(action.id)
    if (!owner || page === undefined || !asksBeforeClosing(page)) return this.dispatch(action)
    const { leader } = this
    // ⌘W again while the page is being asked, or its question is open: one question for one tab.
    if (leader.closeAsked.has(action.id)) return
    leader.closeAsked.add(action.id)
    // One tab after the other: « Tout fermer » must not open several questions at once.
    leader.closeQueue = leader.closeQueue
      .then(() => owner.mayClosePage(action.id, page))
      // A question that cannot be asked keeps the tab: closing it again asks again, and nothing typed is lost meanwhile.
      .catch((error: unknown) => {
        console.error('[tabs] a page could not be asked whether its tab may close; the tab stays:', error instanceof Error ? error.message : String(error))
        return false
      })
      .then((close) => {
        leader.closeAsked.delete(action.id)
        if (close) this.dispatch(action)
      })
      .catch((error: unknown) => console.error('[tabs] a tab could not be closed after its page was asked:', error instanceof Error ? error.message : String(error)))
  }

  /**
   * The user closes several Today tabs at once (« Fermer 3 onglets »). They leave together, so that one « Annuler » brings them all back; the pages the
   * user touched are asked first, one after the other (`closeByUser`), and the others wait for the answers, so that the notice counts every tab that left.
   */
  closeTogetherByUser(ids: readonly string[]): void {
    // A private window only knows the single-tab action (it has no archive to keep).
    if (this.isPrivate()) return ids.forEach((id) => this.closeByUser({ type: 'tab/archive', id }))
    const asked = ids.filter((id) => asksBeforeClosing(this.ownerOf(id)?.pages.get(id)))
    const rest = ids.filter((id) => !asked.includes(id))
    if (asked.length === 0) return this.dispatch({ type: 'tabs/archive-many', ids: rest })
    const before = this.store.get().archive
    for (const id of asked) this.closeByUser({ type: 'tab/archive', id })
    const { leader } = this
    leader.closeQueue = leader.closeQueue
      .then(() => {
        if (rest.length > 0) this.dispatch({ type: 'tabs/archive-many', ids: rest })
        const n = newlyArchived(before, this.store.get().archive)
        if (n > rest.length) this.showToast(tp('ctx.onglets-archives', n), { label: t('menu.annuler'), run: () => this.dispatch({ type: 'archive/restore-last', count: n }) })
      })
      .catch((error: unknown) => console.error('[tabs] a group of tabs could not be closed after its pages were asked:', error instanceof Error ? error.message : String(error)))
  }

  /** Whether the tab of a page may close: the page lets itself go, or the user leaves it all the same. */
  private async mayClosePage(id: string, page: Page): Promise<boolean> {
    if (this.fullscreenTab === id) await this.leaveHtmlFullscreen(id)
    // A frozen page answers nothing: it runs again first, as for a sleep.
    if (this.frozen.has(id)) await this.thawPage(id)
    if (this.pages.get(id) !== page) return false
    if (await page.release!({ keepShown: true })) return true
    const tab = this.store.get().tabs.find((each) => each.id === id)
    if (this.pages.get(id) !== page || !tab) return false
    // The question is about a page the user sees: a tab behind comes to the front first.
    if (!this.visible.has(id)) this.dispatch({ type: 'tab/select', id })
    const site = hostOf(tab.url) || tab.url
    // The sheet of Lucium; the box of the system when a panel is already open over the window (the list of tabs, the command bar).
    const leave = this.overlayRequest ? await askToLeave(this.win, site) : await this.askLeave(id, site)
    return leave && this.pages.get(id) === page
  }

  private notePlace(id: string): void {
    const state = this.store.get()
    const tab = state.tabs.find((t) => t.id === id)
    if (!tab) return
    const places = closedPlaces.get(this.group) ?? new Map<string, { window: unknown; index: number; parentId: string | undefined }>()
    closedPlaces.set(this.group, places)
    const index = state.tabs.filter((t) => t.spaceId === tab.spaceId && t.pinned === tab.pinned && isListedTab(t)).findIndex((t) => t.id === id)
    places.set(id, { window: this, index, parentId: tab.parentId })
  }

  /** « Annuler » after « Fermer l'onglet » in the task manager: the tab comes back in the window it was closed in, at its place; in this one when that window is gone. */
  private restoreInPlace(id: string): void {
    const place = closedPlaces.get(this.group)?.get(id)
    const owner = [...this.group].find((browser) => browser === place?.window) ?? this
    const before = new Set(owner.store.get().tabs.map((t) => t.id))
    owner.dispatchFromInterface({ type: 'archive/restore', id })
    const restored = owner.store.get().tabs.find((t) => !before.has(t.id))
    if (place && restored) owner.dispatch({ type: 'tab/move', id: restored.id, toIndex: place.index, pinned: restored.pinned, folderId: restored.folderId, ...(place.parentId ? { parentId: place.parentId } : {}) })
  }

  /**
   * A work view in a window of its own (« Ouvrir dans une nouvelle fenêtre », or a view whose place is « Dans une nouvelle fenêtre »): the window of the group
   * that has it on screen comes to the front; else a new window opens, on the space of the window in front, and the view opens there (its split view comes
   * back when that space has one). Nothing from a private window, which shows no view, nor with the function off.
   */
  openWorkViewInNewWindow(id: string): void {
    const state = this.store.get()
    if (this.isPrivate() || !state.settings.workViewsEnabled || !state.workViews.some((view) => view.id === id)) return
    for (const browser of this.group) {
      const shown = browser.store.get()
      if (workViewShown(shown, id, shown.activeSpaceId)) return void browser.win.focus()
    }
    // The space is the one the new window shows (the reducer reads it from that window's state).
    const opened = this.windowMoves?.open() ?? this
    opened.dispatch({ type: 'view/open', id, here: true })
  }

  /** The tabs the windows of the group have selected, in each of their spaces (a window put away included: its selection is kept for its return). */
  protected tabsShownInGroup(): string[] {
    return [...this.group].flatMap((browser) => Object.values(browser.store.get().activeTabBySpace).filter((id): id is string => typeof id === 'string'))
  }

  /** « Lire » of the reading list: the article of the new tab, on its own, once its page has loaded. A page left meanwhile, or in error, stays as it is. */
  private async openInReader(id: string): Promise<void> {
    const deadline = Date.now() + RELOAD_ALL_LOAD_LIMIT_MS
    do await this.untilLoaded(id, deadline - Date.now())
    while (this.runtime.tabs[id]?.loading === true && Date.now() < deadline)
    const page = this.pages.get(id)
    if (!page || this.runtime.tabs[id]?.loading === true || page.loadFailure() || activeTab(this.store.get())?.id !== id) return
    // Opened, never toggled: a reader the person opened while the page loaded stays.
    if ((await page.openReader()) === 'unavailable') this.showToast(readerUnavailableNotice())
  }

  /** Whether a request from the interface (an action, `{ id }`, `{ ids }`) names a tab, folder, archive entry or split view that a lock hides. */
  namesLockedTarget(request: unknown): boolean {
    const view = getLockService()?.view()
    return view !== undefined && namesHiddenId(request, hiddenIds(this.store.get(), view))
  }

  dispatch(action: Action): void {
    if (this.isPrivate()) {
      const allowed = privateAction(action)
      if (!allowed) return
      action = allowed
    }
    // A work view whose place is a window of its own: that window is opened for it, and asks for the view itself (`here`).
    if (action.type === 'view/open' && action.here !== true && opensInNewWindow(this.store.get(), action.id)) return this.openWorkViewInNewWindow(action.id)
    const lock = getLockService()
    if (lock && lockRefuses(action, lock.lockedSpaces(), this.store.get().activeSpaceId, this.store.get())) {
      console.warn(`[lock] refused ${action.type}: it concerns a locked space`)
      // A native menu or a shortcut reaches here whatever the window shows: the refusal is said, or the click would seem to do nothing.
      this.showToast(lockRefusalMessage(action))
      return
    }
    // « Essayer » of the dead tabs loads pages: the state has nothing to reduce.
    if (action.type === 'tabs/try-dead') return void this.retryDeadTabs(action.ids).catch((error: unknown) => console.warn('[dead-tabs] the tabs could not be tried again:', (error as Error).message))
    // « Lire plus tard » with an offline copy: the entry is made now, the tab is closed once its page has been read.
    if (action.type === 'readlater/add' && action.keepOpen !== true && this.saveWithOfflineCopy(action.tabId)) return
    // What a lock hides is spared by « Vider l'archive » and keeps its theme: added to the action, or removed from it, from the lock alone.
    action = sparingLockedSpaces(action, lock?.lockedSpaces() ?? [])
    // The archive sweep and « Vider Aujourd'hui » spare what every window of the group shows, not only this one (each window's view has its own
    // selection): the tabs selected in their spaces, whatever the interface sent.
    if (action.type === 'archive/sweep' || action.type === 'today/clear') action = { ...action, shownElsewhere: this.tabsShownInGroup() }
    // With windows of their own (independentWindows), this window's view lists its own tabs only: the sweep is made on the state every window shares,
    // or the tabs of the other windows would never be swept.
    const target = action.type === 'archive/sweep' && windowsAreIndependent(this.store.root().get()) ? this.store.root() : this.store
    const state = this.store.get()
    // Every tab of every window, before the action: what the erasure at close compares with (with windows of their own, `state` lists this window's tabs only).
    const everyTab = this.store.root().get()
    if (action.type === 'tab/close') {
      const tab = state.tabs.find((t) => t.id === action.id)
      // A pinned tab is only put to sleep: drop its view so it reloads from the anchor URL. Closing it also ends its « Aperçu mobile »: the tab stays
      // in the state, so nothing else would (an automatic sleep keeps the preview).
      if (tab?.pinned) {
        this.destroyPage(tab.id)
        this.leader.phoneTabs.delete(tab.id)
      }
    }
    // The pinned tab goes back to its anchor: drop its page so it reloads from there when selected.
    if (action.type === 'tab/separate') this.destroyPage(action.id)
    // Pinned tabs sent back to their anchors reload from there.
    if (action.type === 'tabs/reset-pinned') {
      const spaceId = action.spaceId ?? state.activeSpaceId
      for (const tab of state.tabs.filter((t) => t.spaceId === spaceId && t.pinned && t.anchorUrl && t.url !== t.anchorUrl)) this.destroyPage(tab.id)
    }
    // A page is bound to the session (profile) it was created in: a tab that changes profile reloads; in the same profile it keeps its page as it is.
    if (action.type === 'tab/move-to-space') {
      const tab = state.tabs.find((t) => t.id === action.id)
      if (!tab || changesSession(state, tab, action.spaceId)) this.destroyPage(action.id)
    }
    if (action.type === 'space/update' && action.patch.profileId !== undefined) {
      for (const tab of state.tabs.filter((t) => t.spaceId === action.id)) this.destroyPage(tab.id)
    }
    // The spaces handed to another profile reload their tabs there, as one space that changes profile does.
    if (action.type === 'profile/hand-over') {
      const moved = new Set(state.spaces.filter((space) => space.profileId === action.id).map((space) => space.id))
      for (const tab of state.tabs.filter((t) => moved.has(t.spaceId))) this.destroyPage(tab.id)
    }
    // A page is bound to the session (profile) it was created in, and shows the address it is at: a tab the copy holds elsewhere or at another address reloads from there.
    if (action.type === 'backup/restore') {
      const incoming = new Map(action.copy.tabs.map((t) => [t.id, t]))
      for (const tab of state.tabs) {
        const wanted = incoming.get(tab.id)
        if (wanted && (wanted.url !== tab.url || wanted.spaceId !== tab.spaceId)) this.destroyPage(tab.id)
      }
    }
    // The page of the tab a reopening brings back is made while the state is applied: the pages it goes back through must be known by then.
    const reopening = this.reopened.begin(state.tabs.map((t) => t.id), this.reopenedWithHistory(action, state) ?? [])
    try {
      // An action that can move the sidebar of this window says so to the journal (sidebar-trace.ts); the others do not touch it.
      const cause = sidebarCauseOf(action)
      if (cause === null) target.dispatch(action, this.closedHistoryCtx(state))
      else this.sidebarTrace.during(cause, () => target.dispatch(action, this.closedHistoryCtx(state)))
    } finally {
      // What no page took (the tabs that open in the background) waits for its tab's page. A dispatch the shell makes from inside this one ends nothing of ours.
      this.reopened.end(reopening, () => this.store.get().tabs.filter((t) => !this.pages.has(t.id)))
    }
    // A container deleted takes its data with it: the state has dropped it (a refused action leaves it in place), the engine erases the session.
    if (action.type === 'container/delete') {
      const gone = containerById(state.settings, action.id)
      if (gone && !containerById(this.store.get().settings, action.id)) this.eraseDeletedContainer(gone)
    }
    if (!this.isPrivate() && IMAGE_SWEEP_ACTIONS.has(action.type)) this.sweepPictures(state)
    // Closing the last tab of a listed site erases its data (a restore or an import replaces tabs wholesale: nobody closed them).
    if (!WHOLE_STATE_ACTIONS.has(action.type)) this.clearOnClose(everyTab)
    if (action.type === 'tab/back-to-anchor') {
      const tab = this.store.get().tabs.find((t) => t.id === action.id)
      if (tab) this.pages.get(tab.id)?.loadURL(tab.url)
    }
    // One tab closed: the first ⌘W of a session says where the page went; the next ones say nothing (⇧⌘T, ⌘Z and the archive bring it back). A pinned tab
    // taken out, and a tab the back button closed, are said each time: the person may not have meant it.
    const closedOne = action.type === 'tab/archive' && !this.closeNoticeShown
    if ((closedOne || action.type === 'tab/remove-pinned' || action.type === 'tab/back-to-origin') && this.store.get().archive.length > state.archive.length) {
      this.closeNoticeShown = true
      this.showToast(t('browser.onglet-archive'), { label: t('menu.annuler'), run: () => this.dispatch({ type: 'archive/restore-last' }) })
    }
    // Several tabs at once (Vider Aujourd'hui, the tabs above, below or around one, a selection or a branch): the notice says how many, and "Annuler" brings exactly those back.
    if (action.type === 'today/clear' || action.type === 'tab/archive-group' || action.type === 'tabs/archive-many') {
      const n = newlyArchived(state.archive, this.store.get().archive)
      if (n > 0) this.showToast(tp('ctx.onglets-archives', n), { label: t('menu.annuler'), run: () => this.dispatch({ type: 'archive/restore-last', count: n }) })
    }
    // "Ranger les onglets…": one notice for the whole job ("3 dossiers créés"), and one "Annuler" that takes every tab out of the folders and removes the ones that were made.
    if (action.type === 'tabs/tidy') {
      const tidied = tidyOutcome(state, this.store.get())
      if (tidied) this.showToast(tidyNotice(tidied), { label: t('menu.annuler'), run: () => this.dispatch(tidied.undo) })
    }
    // A work view saved says so (its tile appears after the favourites); one removed says so too, and "Annuler" puts it back with the split views it had open.
    const saved = action.type === 'view/save' ? workViewSaved(state, this.store.get()) : undefined
    if (saved) this.showToast(t('work-view.vue-enregistree', { name: saved.name }))
    const removedView = workViewRemovedUndo(state, this.store.get(), action)
    if (removedView) this.showToast(removedView.notice, { label: t('menu.annuler'), run: () => this.dispatch(removedView.undo) })
    const removedFavorite = favoriteRemovedUndo(state, this.store.get(), action)
    if (removedFavorite && this.quietFavorite !== action) this.showToast(removedFavorite.notice, { label: t('menu.annuler'), run: () => this.dispatch(removedFavorite.undo) })
    const addedFavorite = favoriteAddedUndo(state, this.store.get(), action)
    // Its « Annuler » says nothing more: a notice that offers to take back a taking back would never end.
    if (addedFavorite) this.showToast(addedFavorite.notice, { label: t('menu.annuler'), run: () => this.dispatch((this.quietFavorite = addedFavorite.undo)) })
    // « Revenir aux adresses enregistrées »: the panes whose address the state put back load it (a pane with no page yet loads it when it is shown).
    if (action.type === 'view/reset') {
      for (const tab of this.store.get().tabs) {
        const was = state.tabs.find((t) => t.id === tab.id)
        if (was && was.url !== tab.url) this.pages.get(tab.id)?.loadURL(tab.url)
      }
    }
    // A pane that left its split view: the notice names it, and "Annuler" puts the split view back as it was (same panes, same shares).
    const closedPane = paneClosedUndo(state, this.store.get(), action)
    if (closedPane) this.showToast(closedPane.notice, { label: t('menu.annuler'), run: () => this.dispatch(closedPane.undo) })
    if (action.type === 'readlater/add' && action.keepOpen !== true) this.announceReadLater(action.tabId, state)
    if (action.type === 'bookmark/add') this.announceBookmark(action.tabId, state)
    if (action.type === 'readlater/open' && action.reader === true) {
      const opened = activeTab(this.store.get())
      // Only a tab this action made: an entry that is gone opens nothing, and the page on screen is left as it is.
      if (opened && !state.tabs.some((tab) => tab.id === opened.id)) void this.openInReader(opened.id).catch((error: unknown) => console.warn('[reader] the page of the reading list could not be read:', (error as Error).message))
    }
    if (action.type === 'boost/save' || action.type === 'boost/delete' || action.type === 'boost/import') this.boostsChanged(action, state)
    // The row of the site panel and ⌃D both end here: the notice says what the mode does, since the only marks are a small badge and the reload.
    if (action.type === 'developer/site' && this.store.get().settings.developerHosts !== state.settings.developerHosts) {
      this.showToast(action.enabled ? t('browser.mode-developpeur-active-pour-site-l', { site: action.site }) : t('browser.mode-developpeur-desactive-pour-site', { site: action.site }))
    }
    // JavaScript was switched for a site: the response hook follows the list, and the pages of that site (every tab on it, here) load again, since
    // the policy comes with the answer of the server and a page already loaded keeps the scripts it runs.
    if (action.type === 'javascript/site' && this.store.get().settings.siteJavascriptOff !== state.settings.siteJavascriptOff) this.javascriptChanged(action)
    // The languages of sites changed (the site panel, a restored state): the header hook is given the new choices at once.
    if (this.store.get().settings.siteLanguage !== state.settings.siteLanguage) this.configureBlocker()
    // The count of a site was turned off (or back on): the row of every tab of the site, in every window, drops the count it shows now, or takes the next title.
    if (action.type === 'unread/site' && this.store.get().settings.siteUnreadOff !== state.settings.siteUnreadOff) for (const browser of this.group) browser.refreshAllUnread()
    // Muted sites changed (the box, Réglages, an imported or restored state): the open pages of every window follow at once.
    // Compared by content: replacing the settings makes a new list each time (a host holds no comma).
    if (String(this.store.get().settings.siteMuted) !== String(state.settings.siteMuted)) for (const browser of this.group) browser.applySiteMutes()
    // A site's readable mode changed (from its panel, the menu or the command bar): the pages of that site, in every window, are looked at again.
    if (action.type === 'readable/site' && this.store.get().settings.siteReadableMode !== state.settings.siteReadableMode) this.refreshDark()
    // The settings of a site were erased with its data: its pages, in every window, go back to the general ones at once (`refreshPageFont` gives each page its zoom again).
    if (action.type === 'site/forget-settings') {
      this.configureBlocker()
      this.configureAutoplay()
      this.refreshDark()
      this.refreshPageFont()
    }
    // A restored session opens its pages in the background: the notice says how many came back (the command bar has no other feedback).
    if (action.type === 'session/restore') {
      const restored = this.store.get().tabs.length - state.tabs.length
      if (restored > 0) this.showToast(tp('browser.session-restauree', restored))
    }
    // A space put aside is gone from the sidebar with its pages: the notice says where it went and brings it back in one click.
    if (action.type === 'space/aside') {
      const session = this.store.get().sessions.find((s) => s.space?.space.id === action.id)
      if (session && !state.sessions.some((s) => s.id === session.id)) {
        this.showToast(t('browser.espace-name-mis-de-cote', { name: session.space!.space.name }), { label: t('browser.rouvrir'), run: () => this.dispatch({ type: 'space/reopen', id: session.id }) })
      }
    }
    if (action.type === 'space/reopen') {
      const reopened = state.sessions.find((s) => s.id === action.id)
      if (reopened?.space && !this.store.get().sessions.some((s) => s.id === action.id)) this.showToast(t('browser.espace-name-rouvert', { name: reopened.space.space.name }))
    }
    // Switching an extension off may take its proxy away (the reducer does): the pages then leave by the person's own road again, which is said.
    if (action.type === 'extension/set-enabled') {
      const held = state.settings.profiles[action.profileId]?.proxyPilot
      if (held?.server !== undefined && this.store.get().settings.profiles[action.profileId]?.proxyPilot?.server === undefined) {
        this.sayProxyGivenBack(t('extension-actions.proxy-rendu-name-est-desactivee', { name: held.name, profile: profileLabel(state.settings, action.profileId) }))
      }
    }
    // Settings that change what pages receive are applied to the open pages right away.
    // The proxy of a profile follows the pilot at once, and so do the lookups Lucium holds back meanwhile.
    if (action.type === 'extension/set-proxy-control' || action.type === 'extension/set-proxy-route') this.configureBlocker()
    if (action.type === 'settings/update') {
      // Back stops closing tabs: what was remembered goes, so that turning the setting on later does not revive a stale origin.
      if (action.patch.backClosesOpenedTab === false) {
        for (const tab of this.store.get().tabs) if (tab.openerId !== undefined) this.store.dispatch({ type: 'tab/forget-origin', id: tab.id })
      }
      if ('boostsEnabled' in action.patch) this.refreshBoosts()
      if ('pageFont' in action.patch || 'pageFontExceptions' in action.patch) this.refreshPageFont()
      if ('readableMode' in action.patch || 'siteReadableMode' in action.patch) this.refreshDark()
      if (touchesWindowLook(action.patch)) this.applyWindowLook()
      this.configureBlocker()
      this.configureAutoplay()
      this.configureMinimumFontSize()
      this.configureMediaBridge()
      this.configureFileOffer()
      this.configureJsonViewer()
    }
    // The user's own filter lists change what the blocker compiles.
    if (action.type === 'filterlist/add' || action.type === 'filterlist/remove' || action.type === 'filterlist/enable') this.configureBlocker()
  }

  /** Applies a change of the JavaScript list: configures the response hook, then reloads every tab on the site (the page of a sleeping tab loads it later, by itself). */
  private javascriptChanged(action: { site: string; off: boolean }): void {
    this.configureBlocker()
    const host = javascriptHostOf(action.site) ?? parseSiteHost(action.site)?.host
    if (host === undefined) return
    // The page is not rebuilt with a mark of its own, so the notice says it, and one click brings the scripts back.
    if (action.off === true) this.showToast(t('browser.javascript-desactive-pour-site', { site: host }), { label: t('browser.reactiver'), run: () => this.dispatch({ type: 'javascript/site', site: host, off: false }) })
    // Every window of the group: each holds the pages it shows, and they share one state.
    for (const tab of this.store.get().tabs) if (javascriptHostOf(tab.url) === host) for (const browser of this.group) browser.pages.get(tab.id)?.reload()
  }

  /** Deletes the pictures of spaces that nothing refers to any more. The disk is only looked at when the state that was just replaced had a picture to lose. */
  private sweepPictures(before: SidebarState): void {
    if (referencedImages(before).size === 0) return
    // The store logs what it cannot delete; nothing here throws.
    sweepSpaceImages(this.store.get())
  }

  /** The pages being saved with their offline copy (one window's own). */
  private offlineCopies?: OfflineCopyTaker

  private saveWithOfflineCopy(tabId: string): boolean {
    this.offlineCopies ??= new OfflineCopyTaker()
    // The page may be held by another window of the group.
    const page = this.ownerOf(tabId)?.pages.get(tabId)
    return this.offlineCopies.save(tabId, {
      state: () => this.store.get(),
      copies: getOfflineCopies,
      read: page && (() => page.readArticle()),
      saveKeepingOpen: () => this.dispatch({ type: 'readlater/add', tabId, keepOpen: true }),
      closeTab: () => this.dispatch({ type: 'tab/close', id: tabId }),
      measured: (id, minutes) => this.dispatch({ type: 'readlater/measure', id, minutes }),
      announce: (before, done) => this.announceReadLater(tabId, before, done)
    })
  }

  /** "Lire plus tard" closes the tab it ran on: the toast says what became of the page, and "Annuler" takes the page out of the list and brings the tab back. */
  private announceReadLater(tabId: string, before: SidebarState, done?: { entryId: string; copy: string | null; closed: boolean }): void {
    const tab = before.tabs.find((t) => t.id === tabId)
    if (!tab) return
    const outcome = readLaterOutcome(before.readLater, tab)
    const saved = outcome === 'saved' ? this.store.get().readLater.find((item) => (done ? item.id === done.entryId : item.url === tab.url)) : undefined
    const undo = saved
      ? {
          label: t('menu.annuler'),
          run: () => {
            this.dispatch({ type: 'readlater/remove', id: saved.id })
            // Only a tab that was closed is brought back.
            if (!tab.pinned && done?.closed !== false) this.dispatch({ type: 'tab/open', url: tab.url, spaceId: tab.spaceId })
          }
        }
      : undefined
    // Whatever became of the page, the notice offers the list it went to (or is in); "Annuler" stays the first button when there is one.
    const list = readLaterOffersList(outcome) ? { label: t('read-later.ouvrir-la-liste'), run: () => this.openOverlay({ panel: 'readlater' }) } : undefined
    // The copy goes with the entry the page is in: the new one, or the one that already held this address.
    const entry = saved ?? (outcome === 'already' ? this.store.get().readLater.find((item) => item.url === tab.url) : undefined)
    const copy = done ? done.copy : entry ? this.offlineCopies?.without(this.store.get(), tab, entry.id, getOfflineCopies()) : null
    this.showToast(copy ? `${readLaterNotice(outcome)} · ${copy}` : readLaterNotice(outcome), undo && list ? { ...undo, second: list } : (undo ?? list))
  }

  /** "Ajouter aux signets" keeps the tab open: the toast says what became of the page, and "Annuler" takes it out of the library again. */
  private announceBookmark(tabId: string, before: SidebarState): void {
    const tab = before.tabs.find((t) => t.id === tabId)
    if (!tab || tab.private === true || !before.settings.bookmarkManager) return
    const outcome = bookmarkOutcome(before.bookmarks, tab)
    const saved = outcome === 'saved' ? this.store.get().bookmarks[0] : undefined
    this.showToast(bookmarkNotice(outcome), saved ? { label: t('menu.annuler'), run: () => this.dispatch({ type: 'bookmark/remove', id: saved.id }) } : undefined)
  }

  // ---- the pages of a closed tab (rules: shared/closed-history.ts) ----

  /** The context an archiving action is reduced with: with the setting on, the pages each tab that leaves went through (read before its page is dropped). Undefined otherwise. */
  private closedHistoryCtx(state: SidebarState): ReturnType<typeof liveCtx> | undefined {
    if (!state.settings.reopenHistory) return undefined
    return {
      ...liveCtx(),
      closedHistory: (tabId) => {
        const tab = state.tabs.find((t) => t.id === tabId)
        const owner = this.ownerOf(tabId)
        const page = owner?.pages.get(tabId)
        if (!tab) return undefined
        // A page closed just before (the pass of the automatic archive) left its list with the sleeping tabs.
        // A tab not opened since the launch has its list in the file of the last run.
        if (!page) return this.leader.slept.take(tab, this.sessionKeyOf(tab)) ?? tabHistory().take(tab, this.sessionKeyOf(tab))
        try {
          const { entries, index } = page.navigationEntries()
          return closedHistoryOf(entries, index, tab.url)
        } catch (error) {
          // A page that is gone or cannot answer: the entry keeps its address alone.
          console.warn(`[archive] the pages of tab ${tabId} could not be read, only its address is kept:`, (error as Error).message)
          return undefined
        }
      }
    }
  }

  /** The archive entries a reopening action brings back that have a list of pages (with the setting on): the oldest first, as their tabs are made. */
  private reopenedWithHistory(action: Action, state: SidebarState): Array<{ url: string; history: ClosedHistory }> | null {
    if (!state.settings.reopenHistory) return null
    const entries =
      action.type === 'archive/restore'
        ? state.archive.filter((entry) => entry.id === action.id)
        : action.type === 'archive/restore-last'
          ? state.archive.slice(0, Math.min(Math.max(1, Math.floor(Number(action.count)) || 1), state.archive.length)).reverse()
          : []
    const withHistory = entries.filter((entry) => entry.history)
    return withHistory.length > 0 ? withHistory.map((entry) => ({ url: entry.url, history: entry.history! })) : null
  }

  /** A private window follows the main window's settings (search engine, blocking, shortcuts…), a guest window only the few that carry nothing of the owner: applied here, past the filter of `dispatch`. */
  inheritSettings(mainSettings: SidebarState['settings']): void {
    const patch = changedSettings(this.store.get().settings, this.options.guest === true ? guestInherited(mainSettings) : inheritedSettings(mainSettings))
    if (Object.keys(patch).length === 0) return
    this.store.dispatch({ type: 'settings/update', patch })
    if ('readableMode' in patch || 'siteReadableMode' in patch) this.refreshDarkHere()
    if ('windowVibrancy' in patch || 'sidebarOpacity' in patch) this.applyWindowLookHere()
    this.configureBlocker()
  }

  /** Whether the erasure of `erased` empties the sessions the containers share too. */
  protected takesSharedContainers(erased: readonly string[]): boolean {
    const state = this.store.get()
    return erasesSharedContainers(state.settings.profiles, profilesInUse(state), erased)
  }

  /** Erases a profile's cookies, storage, cache, container sessions and visit history; its open tabs reload so they do not keep showing a signed-in page (see `eraseProfile`). */
  async clearProfile(profileId: string, keepHosts: readonly string[] = [], erased: readonly string[] = [profileId], onUnreadableKept?: () => void, what: ClearWhat = CLEAR_EVERYTHING): Promise<void> {
    if (!PROFILE_ID.test(profileId)) throw new Error(`Invalid profile id: ${JSON.stringify(String(profileId)).slice(0, 40)}`)
    await eraseProfile(
      {
        // The pages read in this profile's session and kept for later go whole, the spared sites too, like the history.
        // The kept pages were read with the sites' sessions: they go with the site data.
        eraseOfflineCopies: (id) => (what.siteData ? (getOfflineCopies()?.removeProfile(id) ?? true) : true),
        clearEngine: async (id) => {
          if (what.siteData || what.cache) await this.engine.clearProfileData(id, keepHosts, this.takesSharedContainers(erased), { siteData: what.siteData, cache: what.cache })
        },
        // Through `eraseHistory`, so that the “Récents” list and the sites offered their search (hosts of visited pages) go with the history.
        eraseHistory: (id) => (what.history ? this.eraseHistory(id, onUnreadableKept) : true),
        // In every window of the group: a window that shows a space of the profile would keep a signed-in page on screen.
        reloadTabs: (id) => {
          if (!what.siteData && !what.cache) return
          // The windows of a group share one state; each holds the pages it shows, so a tab of the profile may have its page in another window.
          const spaceIds = new Set(this.store.get().spaces.filter((s) => s.profileId === id).map((s) => s.id))
          for (const tab of this.store.get().tabs.filter((t) => spaceIds.has(t.spaceId))) for (const browser of this.group) browser.pages.get(tab.id)?.reload()
        }
      },
      profileId
    )
  }

  /**
   * « Tout effacer »: the data of the profile in front, or of every profile a space uses, sparing the sites on `clearAllKeepHosts` (cookies and storage;
   * the history goes whole, and with it the archive of closed tabs and the tabs the copies of the session and of the state hold: nothing restores them). A private window has no profile data (its session is thrown away with it): refused. A profile that cannot be erased does not
   * stop the others; the ones that kept something are named in the error.
   */
  async clearEverything(scope: ClearAllScope, onUnreadableKept?: () => void, request?: ClearRequest, announced?: readonly string[]): Promise<number> {
    if (this.isPrivate()) throw new Error(t('clear-all.indisponible-dans-une-fenetre-privee'))
    const state = this.store.get()
    const keep = state.settings.clearAllKeepHosts
    const erased = announced ?? profilesToClear(state, activeProfileId(state), scope)
    // A period only forgets pages of the history: cleanClearChoice refuses the boxes the engine cannot bound in time.
    if (request && request.period !== 'all') {
      for (const id of erased) this.forgetHistoryRange(request.period, id, request.now)
      return erased.length
    }
    const what = request ? { history: request.history, siteData: request.siteData, cache: request.cache, siteSettings: request.siteSettings } : CLEAR_EVERYTHING
    // The error journal of this machine and the lines in memory, which may name a site, go with the history. What fails during the erasure is written after.
    let journalKept = false
    if (what.history) {
      errorLog.clear()
      try {
        errorJournal.erase()
      } catch (error) {
        journalKept = true
        console.error('[clear-all] the error journal could not be removed:', error)
      }
    }
    // « Tout effacer » takes the tokens of the live folders with the data of the sites: those no folder of another profile uses.
    if (what.siteData) {
      try {
        liveTokenStore().keepOnly(mineHosts(foldersOutsideProfiles(state, erased)))
      } catch (error) {
        console.error('[clear-all] the tokens of the live folders could not be removed:', error)
      }
    }
    // The unreadable copy goes with the archive just below: it is only said when the erasure stops before reaching it.
    let unreadable = false
    let count: number
    try {
      count = await eraseProfiles((id) => this.clearProfile(id, keep, erased, () => (unreadable = true), what), erased)
    } catch (error) {
      if (unreadable) onUnreadableKept?.()
      throw error
    }
    // Only once the whole erasure went through: neither what was closed nor what was chosen for a site can be brought back afterwards.
    // An unreadable copy is said here only when the history stays: it goes with the archive just below otherwise.
    const settingsKept = what.siteSettings && takesSiteSettings(state, erased) && !this.forgetSettingsOfSites(keep, what.history ? undefined : onUnreadableKept)
    if (what.history) this.forgetClosedTabs(erased)
    if (settingsKept) throw new Error(t('profile-erase.des-copies-gardent-encore-ce-qui-est-efface'))
    if (journalKept) throw new Error(t('clear-all.journal-non-efface'))
    return count
  }

  /** What was chosen for the sites, but the spared ones, leaves the state and its copies. Answers false when a copy still holds it. */
  private forgetSettingsOfSites(keepHosts: readonly string[], onUnreadableKept?: () => void): boolean {
    this.dispatch({ type: 'site/forget-settings', keepHosts })
    return getKeptCopies()?.forgetSiteSettings(keepHosts, onUnreadableKept) ?? true
  }

  /**
   * The archive of the spaces of whole profiles is emptied, and their tabs and archive leave the copies of the session and of the state. Throws when
   * a copy still holds them.
   */
  private forgetClosedTabs(profileIds: readonly string[]): void {
    const state = this.store.get()
    const spaces = spacesOfProfiles(state, profileIds)
    this.dispatch({ type: 'archive/clear', keepSpaces: state.spaces.map((space) => space.id).filter((id) => !spaces.has(id)) })
    if (!forgetKeptProfiles(profileIds, spaces)) throw new TabsLeftInCopies()
  }

  /** What the sheet of « Tout effacer » shows for the profiles of a scope. The pages of a period are counted as `forgetHistoryRange` forgets them. */
  async clearCounts(erased: readonly string[], now: number): Promise<ClearCounts> {
    const state = this.store.get()
    const pages = { hour: 0, today: 0, week: 0, all: 0 }
    const sites = new Set<string>()
    let cacheBytes = 0
    const shared = this.takesSharedContainers(erased)
    for (const [index, id] of erased.entries()) {
      const log = this.history.of(id)
      for (const period of CLEAR_PERIODS) {
        const { from, to } = historyRangeBounds(period, now)
        pages[period] += period === 'all' ? log.size() : log.between(from, to).length
      }
      // The containers the profiles share are counted once.
      const data = await this.engine.countProfileData(id, state.settings.clearAllKeepHosts, shared && index === 0)
      for (const site of data.cookieSites) sites.add(site)
      cacheBytes += data.cacheBytes
    }
    const settingSites = takesSiteSettings(state, erased) ? countSiteSettings(state, settingsOfAllBut(state.settings.clearAllKeepHosts)).sites : null
    return { pages, cookieSites: sites.size, cacheBytes, settingSites }
  }

  /**
   * « Nouvelle identité »: « Tout effacer », then the tabs of the erased profiles are closed and their archive emptied (rules: `identityActions`). When
   * something could not be erased the error goes up and no tab is closed: the identity is not new, and the user keeps what they had to try again.
   */
  async newIdentity(scope: ClearAllScope, onUnreadableKept?: () => void, announced?: readonly string[]): Promise<void> {
    const before = this.store.get()
    const profiles = announced ?? profilesToClear(before, activeProfileId(before), scope)
    try {
      await this.clearEverything(scope, onUnreadableKept, undefined, profiles)
    } catch (error) {
      // All the rest is erased and only a copy still holds tabs: the tabs are closed all the same, and the check below says it.
      if (!(error instanceof TabsLeftInCopies)) throw error
    }
    const spaces = spacesOfProfiles(this.store.get(), profiles)
    for (const action of identityActions(this.store.get(), profiles)) this.dispatch(action)
    // The tabs just closed are still in what Lucium keeps aside: the copies of the session and of the state.
    if (!forgetKeptProfiles(profiles, spaces)) throw new TabsLeftInCopies()
  }

  /**
   * "Supprimer le profil et ses données": everything the profile holds is erased (its Chrome Web Store extensions and the storage of every extension
   * too), then its name and settings go and its id is retired, so that a profile made again under the same name starts empty in a folder of its own
   * (shared/profile-retire.ts). Refused for the default profile and for a profile a space uses. When something could not be erased, the profile
   * stays listed and the error says what (as `clearProfile`). One exception: the session answers nothing at all (a keychain request nobody answers) and
   * the rest went: the profile is deleted, the next launch removes its folders, and the error says so.
   */
  async deleteProfile(profileId: string): Promise<void> {
    const refusal = profileDeletionRefusal(this.store.get(), profileId)
    if (refusal !== null) throw new Error(`Refused to delete the profile ${JSON.stringify(profileId).slice(0, 40)}: ${refusal}`)
    let silent = false
    try {
      await eraseProfile(
        {
          eraseOfflineCopies: (id) => getOfflineCopies()?.removeProfile(id) ?? true,
          clearEngine: (id) => this.engine.deleteProfileData(id),
          eraseHistory: (id) => this.eraseProfileHistory(id, true),
          reloadTabs: () => {}
        },
        profileId
      )
    } catch (error) {
      if (!(error instanceof EngineSilentError)) throw error
      silent = true
    }
    if (!forgetKeptProfiles([profileId], spacesOfProfiles(this.store.get(), [profileId]), livingSpacesOf(this.store.get()))) throw new Error(t('profile-erase.des-onglets-restent-dans-des-copies'))
    this.store.dispatch({ type: 'settings/update', patch: retiredSettings(this.store.get().settings, profileId) })
    if (silent) throw new Error(t('profile-erase.supprime-effacement-au-demarrage'))
  }

  /**
   * At launch, before any page: the folders of the profiles deleted earlier go, and their ids are free again. Nothing when the state was not read at
   * this launch (`stateTrusted`), and never for a profile that exists again. Answers the ids whose folders were removed.
   */
  sweepRetiredProfiles(stateTrusted: boolean): string[] {
    if (this.isPrivate() || this.isSecondary()) return []
    const ids = retiredToSweep(this.store.get(), stateTrusted)
    if (ids.length === 0) return []
    const failed = this.engine.removeRetiredProfiles(ids)
    const removed = ids.filter((id) => !failed.includes(id))
    if (removed.length > 0) this.store.dispatch({ type: 'settings/update', patch: { retiredProfileIds: this.store.get().settings.retiredProfileIds.filter((id) => !removed.includes(id)) } })
    return removed
  }

  /** The profiles that hold data (a session, a history) and that no space uses (a deleted space, an old import): what "Nettoyer" lists before it erases. */
  unusedProfileIds(): string[] {
    // A space put aside is waiting for its profile's cookies and logins: it uses them still (profilesInUse counts it).
    return unusedProfileIds({ stored: this.engine.storedProfileIds(), withHistory: this.history.profiles(), used: profilesInUse(this.store.get()) })
  }

  /** Erases the data of the profiles the user confirmed, history included, if no space uses them still. Returns how many were cleaned. */
  async purgeUnusedProfiles(confirmed: readonly string[]): Promise<number> {
    return eraseProfiles((id) => this.clearProfile(id), confirmedPurge(confirmed, this.unusedProfileIds()))
  }
}
