// A layer of the class Browser (browser.ts; the order of the layers: docs/architecture.md). The sleep of the tabs: freeze, discard, the
// sweep. Reloading every tab and the tabs that reload themselves stand on it (browser-reload.ts).

import type { SidebarState, SleepMode } from '@shared/model'
import { iconSent, iconShown, unmarked, type IconMark } from '@shared/icon-mark'
import { planReleaseLevels, planSweep, sleepToastAction, sleepToastMessage, sleepVerdict, sweepLimits, type MemoryPressure, type PageProbe, type ReleaseLevel, type SleepBlocker, type SleepFacts, type SleepRules, type SleepVerdict, type SleepVerdictMode, type SweepEntry, type SweepPlan } from '@shared/sleep'
import { RELEASE_PARALLEL, RELEASE_TAB_MS, type ReleaseOutcome } from '@shared/resources'
import { TIMED_OUT, mapLimit, withDeadline } from '@shared/deadline'
import { saverSleepMinutes } from '@shared/battery-saver'
import { staleTabIds } from '@shared/sidebar-library'
import type { Page } from '../engine/types'
import { batterySaver } from './battery-saver'
import { t, tp } from '@shared/i18n'
import { newlyArchived } from '@shared/archive'
import { hostOf } from '@shared/url'
import { SLEEP_KEPT_MS } from './browser-base'
import { BrowserContexts } from './browser-contexts'
import { memoryPressure } from './sleep-pressure'

/** What the sweep adds to the facts of a tab: whether it keeps its site awake, and whether the cap wants it asleep (see `planSweep`). */
type SweepMarks = Pick<SleepFacts, 'siteKeeper' | 'overCap'>

/** A frozen page was asked before it was frozen, and has run nothing since: what it said then still holds. */
const ASKED_BEFORE_FREEZING: PageProbe = { pictureInPicture: false, unsentInput: false }

export abstract class BrowserSleep extends BrowserContexts {
  // ---- sleep: freeing the memory (or the CPU) of tabs nobody is looking at ----

  /** What the rules of `sleepVerdict` need to know of a tab. The page itself is asked separately (`probe`), and only when it comes to that. */
  private sleepFacts(id: string): SleepFacts {
    const info = this.runtime.tabs[id]
    const group = [...this.group]
    // One reading of the clock: two readings straddling a millisecond give -1, which the rules take for the delay "never".
    const now = Date.now()
    return {
      awake: this.pages.has(id),
      selected: group.some((b) => b.shownTabId === id),
      visiblePane: group.some((b) => b.visible.has(id)),
      loading: info?.loading === true,
      audible: info?.audible === true,
      downloading: [...this.leader.downloadSources.values()].includes(id),
      // A tab shared with a call has to stay loaded: asleep, there is nothing left to capture.
      capturing: this.pages.get(id)?.usesCapture?.() === true || this.runtime.tabs[id]?.sharedWith !== undefined,
      // Its page is in Lucium's floating window or in the call mini window: on screen there, which the page itself cannot say. Not even « Mettre en veille » takes it.
      floating: this.leader.floatingVideo?.floatingTab() === id || this.leader.callWindow?.tab() === id || this.leader.videoSpace?.tab() === id,
      idleMs: now - (this.idleSince.get(id) ?? now)
    }
  }

  /** Whether the tab is on screen in any window (the selected tab, or a pane of a split view): such a tab cannot be put to sleep. */
  isShown(tabId: string): boolean {
    const facts = this.sleepFacts(tabId)
    return facts.selected || facts.visiblePane
  }

  /** Awake, frozen, or without a page (asleep). */
  sleepStateOf(tabId: string): 'awake' | 'frozen' | 'asleep' {
    if (this.frozen.has(tabId)) return 'frozen'
    return this.pages.has(tabId) ? 'awake' : 'asleep'
  }

  /** A frozen page is not awake either: the flag tells the row it is not asleep. Waking a page clears it. */
  /** Where a tab's icon mark stands after its page sent an icon address (see shared/icon-mark.ts): true when the tab is marked. */
  protected markIcon(id: string, url: string, loading: boolean, wasMarked: boolean): boolean {
    const next = iconSent({ base: this.iconBase.get(id), marked: wasMarked }, url, loading || id === this.shownTabId)
    if (next.base !== undefined) this.iconBase.set(id, next.base)
    return next.marked
  }

  /** A tab is shown: its icon becomes the base, and the dot of its row goes. */
  protected showIcon(id: string, url: string | undefined): void {
    const next: IconMark = iconShown(url)
    if (next.base === undefined) this.iconBase.delete(id)
    else this.iconBase.set(id, next.base)
    const current = this.runtime.tabs[id]
    if (current?.changedIcon === undefined) return
    this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [id]: unmarked(current) } }
  }

  protected setAwake(id: string, awake: boolean, frozen = false): void {
    const current = this.runtime.tabs[id]
    if (!current || (current.awake === awake && (current.frozen === true) === frozen)) return
    const { frozen: _was, ...rest } = current
    this.runtime = { ...this.runtime, tabs: { ...this.runtime.tabs, [id]: { ...rest, awake, ...(frozen ? { frozen: true as const } : {}) } } }
  }

  /** A frozen page runs again; the tab shows as awake at once and the page follows as soon as the protocol answers. */
  protected thawPage(id: string): Promise<void> {
    this.frozen.delete(id)
    this.autoFrozen.delete(id)
    this.autoReloader?.forget(id)
    this.setAwake(id, true)
    return this.pages.get(id)?.thaw().catch((error: unknown) => console.error(`[sleep] cannot thaw page ${id}:`, error)) ?? Promise.resolve()
  }

  /**
   * « Dégeler l'onglet » (the button on its row, its menu): the frozen page runs again where it was, in the window of the group that holds it,
   * without being shown or reloaded. Its delays start again from now, as for a tab just left: the sweep neither freezes it again (the freeze delay)
   * nor frees it (the delay, and the cap counts it as the newest) before they have passed again. Resolves true when a frozen page was thawed;
   * false for a tab that is gone, not frozen, or of a locked space.
   */
  async thawTab(tabId: string): Promise<boolean> {
    const owner = this.ownerOf(tabId)
    const tab = owner?.store.get().tabs.find((t) => t.id === tabId)
    if (!owner || !tab || owner.isTabLocked(tab) || !owner.frozen.has(tabId)) return false
    owner.idleSince.set(tabId, Date.now())
    const thawed = owner.thawPage(tabId)
    // The row shows the tab awake at once; the page follows as soon as the protocol answers.
    owner.autoReloader?.refresh()
    owner.publish()
    await thawed
    return true
  }

  protected async freezePage(id: string, page: Page): Promise<boolean> {
    if (!(await page.freeze())) return false
    // Shown (or gone) while the protocol was answering: a visible page must not stay frozen.
    if (this.pages.get(id) !== page || this.isShown(id)) {
      await page.thaw()
      return false
    }
    this.frozen.add(id)
    this.autoReloader?.forget(id)
    this.setAwake(id, false, true)
    this.publish()
    return true
  }

  /**
   * Puts a tab to sleep now, whatever the delay and the exclusions say (the user asked, or an extension did): only a page on
   * screen, or a tab with nothing to free, is refused. `discard` drops the web view; `freeze` keeps it in memory and stops it.
   * Resolves true when the tab was put to sleep.
   */
  sleepNow(tabId: string, mode: SleepMode = 'discard'): Promise<boolean> {
    const state = this.store.get()
    const tab = state.tabs.find((t) => t.id === tabId)
    const page = this.pages.get(tabId)
    if (!tab || !page || !sleepVerdict(tab, state.settings, this.sleepFacts(tabId), 'manual').sleep) return Promise.resolve(false)
    if (mode === 'freeze') return this.freezePage(tabId, page)
    return this.releasePage(tabId).then((gone) => {
      // Asked by the user: a page that keeps itself awake says why.
      if (!gone && this.pages.get(tabId)) this.showToast(t('sleep.site-demande-une-confirmation-reste-eveille', { site: hostOf(tab.url) || tab.url }))
      this.publish()
      return gone
    })
  }

  /**
   * Frees the page of a tab for a sleep (the mode that frees the memory). A page that asks to confirm leaving (its `beforeunload` cancels: a draft,
   * a form the site guards, in any of its frames) is not taken without a question, since nobody is there to answer it: it stays awake as it is, and
   * the sweep leaves it out of the cap a while (`sleepKept`). A frozen page runs again first, to be asked. Resolves whether the page went.
   */
  protected async releasePage(id: string): Promise<boolean> {
    const page = this.pages.get(id)
    if (!page) return false
    // A page in full screen is let go the way `destroyPage` knows; an engine without the question destroys as before.
    if (!page.release || this.fullscreenTab === id) {
      this.destroyPage(id, true)
      return true
    }
    if (this.frozen.has(id)) {
      await this.thawPage(id)
      if (this.pages.get(id) !== page) return false
    }
    const gone = await page.release()
    if (this.pages.get(id) !== page) return gone
    if (!gone) {
      this.leader.sleepKept.set(id, Date.now())
      return false
    }
    this.destroyPage(id, true)
    // Shown again while it was asked: it gets a page again.
    if (this.isShown(id)) this.sync()
    return true
  }

  /**
   * « Libérer maintenant » (the resource panel of the sidebar): the tabs a strength of the action takes (`planReleaseLevels`; the rules are those of
   * `sleepVerdict` with `{ level }`) go to sleep now, in every window of the group, whatever the delay and the setting « Jamais » say. The page is
   * freed (the mode `discard`, whatever the setting says, as the point is the memory): « Annuler » then loads it again from its address. Each
   * page is asked last, as for the sweep (Picture in Picture, text not sent, a confirmation on leaving) and stays awake when it holds something;
   * the outcome counts the tabs left by reason. One run at a time for the group (another request is answered `busy`). A run that frees a tab
   * becomes the batch « Annuler » wakes (`undoRelease`).
   */
  releaseLevel(level: ReleaseLevel): Promise<ReleaseOutcome> {
    const leader = this.leader
    if (leader.releasing) return Promise.resolve({ level, slept: 0, refused: { unsent: 0, confirm: 0, other: 0, slow: 0 }, busy: true })
    leader.releasing = this.releaseOnce(level).finally(() => {
      leader.releasing = null
    })
    return leader.releasing
  }

  private async releaseOnce(level: ReleaseLevel): Promise<ReleaseOutcome> {
    const leader = this.leader
    const wanted = new Set(planReleaseLevels(this.sweepEntries(), this.store.get().settings)[level].ids)
    const outcome: ReleaseOutcome = { level, slept: 0, refused: { unsent: 0, confirm: 0, other: 0, slow: 0 } }
    const tabs = [...this.group].flatMap((browser) => [...browser.pages].filter(([id]) => wanted.has(id) && !browser.frozen.has(id)).map(([id, page]) => ({ id, page, window: browser, idle: browser.idleSince.get(id) })))
    // First pass: every page is asked what it holds (text not sent, Picture in Picture, the rules), a few at a time, and nothing is closed yet: no tab
    // goes before every protection has been looked at. A page that does not answer must not hold the run (and the lock of « one run at a time ») for
    // ever: after `RELEASE_TAB_MS` the tab stays as it is. The waits overlap, so a Mac too busy to answer quickly still gets through all the tabs.
    const asked = await mapLimit(tabs, RELEASE_PARALLEL, (tab) => withDeadline(RELEASE_TAB_MS, (expired) => tab.window.releaseAsk(tab.id, tab.page, level, expired)))
    const going: typeof tabs = []
    asked.forEach((result, index) => {
      const tab = tabs[index]!
      if (result === TIMED_OUT) outcome.refused.slow++
      else if (result === 'go') going.push(tab)
      else outcome.refused[result]++
    })
    // Second pass: the tabs that may go are closed, a few at a time. A close that comes after its time is up still happens (it cannot be taken
    // back): the tab then joins the batch « Annuler » wakes, so that nothing the run did is out of its reach.
    const batch: Array<{ id: string; window: BrowserSleep }> = []
    const before = leader.releaseBatch
    const late = (entry: { id: string; window: BrowserSleep }): void => {
      batch.push(entry)
      // Not when a newer run took the batch meanwhile: that one is what « Annuler » wakes now.
      if (leader.releaseBatch === before || leader.releaseBatch === batch) {
        leader.releaseBatch = batch
        this.publish()
      }
    }
    // The tabs this run closed in time: kept apart so that a close that throws still leaves them in the batch « Annuler » wakes.
    const sleptInTime: number[] = []
    let closed: Array<Awaited<ReturnType<BrowserSleep['releaseClose']>> | typeof TIMED_OUT>
    try {
      closed = await mapLimit(going, RELEASE_PARALLEL, (tab, index) =>
        withDeadline(RELEASE_TAB_MS, async (expired) => {
          const result = await tab.window.releaseClose(tab.id, tab.page, level, tab.idle)
          if (result === 'slept') {
            if (expired()) late({ id: tab.id, window: tab.window })
            else sleptInTime.push(index)
          }
          return result
        })
      )
    } catch (error) {
      // The failure is the caller's, but what the run already freed must stay reachable.
      for (const index of sleptInTime) batch.push({ id: going[index]!.id, window: going[index]!.window })
      if (batch.length > 0) {
        leader.releaseBatch = batch
        this.publish()
      }
      throw error
    }
    closed.forEach((result, index) => {
      const tab = going[index]!
      if (result === TIMED_OUT) outcome.refused.slow++
      else if (result === 'slept') {
        outcome.slept++
        batch.push({ id: tab.id, window: tab.window })
      } else outcome.refused[result]++
    })
    if (batch.length > 0) {
      leader.releaseBatch = batch
      this.publish()
    }
    return outcome
  }

  /**
   * The first pass for one tab of a run of « Libérer maintenant »: its verdict, asking the page last. Says whether the tab may be closed (`go`) or why not.
   * `expired` tells that the run gave up on this tab (`RELEASE_TAB_MS`): a page whose verdict comes that late is left awake, the run having counted it among
   * the others and gone on.
   */
  private async releaseAsk(id: string, page: Page, level: ReleaseLevel, expired: () => boolean): Promise<'go' | 'unsent' | 'other'> {
    const verdict = await this.autoVerdict(id, page, { level })
    if (!verdict || this.pages.get(id) !== page || expired()) return 'other'
    if (verdict.sleep) return 'go'
    if (verdict.reason === 'picture-in-picture' || verdict.reason === 'unsent-input') this.leader.sleepKept.set(id, Date.now())
    return verdict.reason === 'unsent-input' ? 'unsent' : 'other'
  }

  /**
   * The second pass for one tab: freed unless something changed since the first pass (shown, a sound, a download, a page that went or came back):
   * the rules are asked again, with what the page said then (it had nothing to keep it, or it would not be here). Says what became of it. A close
   * already asked of the engine cannot be taken back (it has its own limit, `RELEASE_ANSWER_MS`); it finishes by itself.
   * `idle` is the mark of the tab's last departure from the screen as the first pass saw it. On a busy machine the time between the passes is long: a tab
   * visited meanwhile (text typed, a floating video started there) has a newer mark, and stays awake without a new probe of its page. The floating
   * window and the other synchronous facts are read again just above.
   */
  private async releaseClose(id: string, page: Page, level: ReleaseLevel, idle: number | undefined): Promise<'slept' | 'confirm' | 'other'> {
    const state = this.store.get()
    const tab = state.tabs.find((one) => one.id === id)
    if (!tab || this.pages.get(id) !== page || this.frozen.has(id)) return 'other'
    if (this.idleSince.get(id) !== idle) return 'other'
    if (!sleepVerdict(tab, this.sleepRules(state.settings, 'normal').rules, { ...this.sleepFacts(id), probe: ASKED_BEFORE_FREEZING }, { level }).sleep) return 'other'
    if (await this.releasePage(id)) return 'slept'
    return this.pages.has(id) ? 'confirm' : 'other'
  }

  /**
   * One pass of the automatic archive. The state alone says which tabs were left long enough (`staleTabIds`); a tab of those that has a page is
   * then asked what its sleep asks: sound, call, download, floating video, text not sent, Picture in Picture, confirmation on leaving. One that
   * holds something stays, and is seen again at the next pass. A tab without a page was asked when it was put to sleep.
   * Public for the tests. Resolves once the archive is written.
   */
  archiveSweep(): Promise<void> {
    this.archiving ??= this.archiveOnce().finally(() => {
      this.archiving = null
    })
    return this.archiving
  }

  private archiving: Promise<void> | null = null

  private async archiveOnce(): Promise<void> {
    // The state every window shares: with windows of their own, this window's view lists its own tabs only.
    const stale = staleTabIds(this.store.root().get(), Date.now(), this.tabsShownInGroup())
    const only: string[] = []
    for (const id of stale) if (await this.freeForArchive(id)) only.push(id)
    if (only.length === 0) return
    const before = this.store.root().get().archive
    this.dispatch({ type: 'archive/sweep', only })
    this.tellFirstArchive(before)
  }

  /** The first time tabs leave by themselves, say where they went: the list is otherwise just emptier. Once. */
  private tellFirstArchive(before: SidebarState['archive']): void {
    const state = this.store.root().get()
    const count = newlyArchived(before, state.archive)
    if (count === 0 || state.settings.archiveNoticeSeen) return
    this.dispatch({ type: 'settings/update', patch: { archiveNoticeSeen: true } })
    this.showToast(tp('browser.premier-archivage', count), { label: t('browser.premier-archivage-voir'), run: () => this.openOverlay({ panel: 'archive' }) })
  }

  /** Whether the archive may take this tab: its page, if it has one, holds nothing and lets itself be closed (and is then closed). */
  private async freeForArchive(id: string): Promise<boolean> {
    const window = [...this.group].find((browser) => browser.pages.has(id))
    const page = window?.pages.get(id)
    if (!window || !page) return true
    // A frozen page answers nothing: it runs again to be asked.
    if (window.frozen.has(id)) await window.thawPage(id)
    if (window.pages.get(id) !== page) return false
    const idle = window.idleSince.get(id)
    const asked = await withDeadline(RELEASE_TAB_MS, (expired) => window.releaseAsk(id, page, 'medium', expired))
    if (asked !== 'go') return false
    return (await window.releaseClose(id, page, 'medium', idle)) === 'slept'
  }

  /**
   * Puts to sleep every tab that `sleepVerdict` allows: left for the delay, not on screen, not excluded, nothing playing,
   * downloading or typed into. The page is asked last (Picture in Picture, text not sent). Resolves the ids put to sleep.
   * Public for the engine smoke test.
   */
  sleepSweep(): Promise<string[]> {
    // The timer may come round while the previous sweep still waits for a page.
    this.sweeping ??= this.sweepOnce().finally(() => {
      this.sweeping = null
    })
    return this.sweeping
  }

  /**
   * The verdict of the delay for a tab (or of the `reload` rules, see `sleepVerdict`), asking its page when every other rule lets the tab through.
   * Null when the page could not answer. `shownMeanwhile` is asked each time the facts are, for the `reload` verdict.
   */
  protected async autoVerdict(id: string, page: Page, mode: Exclude<SleepVerdictMode, 'manual'> = 'auto', shownMeanwhile: () => boolean = () => false, pressure: MemoryPressure = 'normal', marks: SweepMarks = {}): Promise<SleepVerdict | null> {
    const state = this.store.get()
    const tab = state.tabs.find((t) => t.id === id)
    if (!tab) return null
    const verdict = sleepVerdict(tab, this.sleepRules(state.settings, pressure).rules, { ...this.sleepFacts(id), shownMeanwhile: shownMeanwhile(), ...marks }, mode)
    if (verdict.sleep || verdict.reason !== 'unchecked') return verdict
    const probe = await page.probeForSleep()
    // Whatever happened while the page answered is looked at again.
    const now = this.store.get()
    const again = now.tabs.find((t) => t.id === id)
    if (!probe || !again || this.pages.get(id) !== page) return null
    return sleepVerdict(again, this.sleepRules(now.settings, pressure).rules, { ...this.sleepFacts(id), shownMeanwhile: shownMeanwhile(), ...marks, probe }, mode)
  }

  /**
   * The settings the delay is judged by, and the cap of tabs awake in the background: the battery saver shortens the delay (a tab idle for five
   * minutes sleeps), and only while it is on; a memory pressure shortens it too and lowers the cap (shared/sleep.ts, `sweepLimits`).
   */
  private sleepRules(settings: SidebarState['settings'], pressure: MemoryPressure): { rules: SidebarState['settings']; cap: number } {
    return sweepLimits(batterySaver().active() ? { ...settings, sleepAfterMinutes: saverSleepMinutes(settings.sleepAfterMinutes) } : settings, pressure)
  }

  /** Every page of the window group as the cap sees it. The marks of pages that said they hold something are forgotten once old. */
  protected sweepEntries(): SweepEntry[] {
    const now = Date.now()
    const kept = this.leader.sleepKept
    for (const [id, at] of kept) if (now - at >= SLEEP_KEPT_MS) kept.delete(id)
    return [...this.group].flatMap((browser) => {
      const tabs = new Map(browser.store.get().tabs.map((tab) => [tab.id, tab]))
      return [...browser.pages.keys()].flatMap((id): SweepEntry[] => {
        const tab = tabs.get(id)
        if (!tab) return []
        const frozen = !browser.frozen.has(id) ? 'no' : browser.autoFrozen.has(id) ? 'auto' : 'other'
        return [{ id, tab, facts: browser.sleepFacts(id), frozen, kept: kept.has(id) }]
      })
    })
  }

  /** The plan of a sweep under this pressure, over the whole group: the tabs beyond the cap, and the tab kept awake for each site never put to sleep. */
  private sweepPlan(pressure: MemoryPressure): { plan: SweepPlan; rules: SleepRules } {
    const settings = this.store.get().settings
    const { rules, cap } = this.sleepRules(settings, pressure)
    return { plan: planSweep(this.sweepEntries(), rules, cap, settings.sleepMode), rules }
  }

  /** Why the sweep would leave this tab awake right now (`unchecked` when its page could not answer), or null when it would put it to sleep. */
  async sleepBlockerOf(tabId: string): Promise<SleepBlocker | null> {
    const page = this.pages.get(tabId)
    if (!page || this.frozen.has(tabId)) return 'no-page'
    const pressure = await memoryPressure()
    const { plan } = this.sweepPlan(pressure)
    const verdict = await this.autoVerdict(tabId, page, 'auto', () => false, pressure, { siteKeeper: plan.keepers.has(tabId), overCap: plan.overCap.has(tabId) })
    if (!verdict) return 'unchecked'
    return verdict.sleep ? null : verdict.reason
  }

  /**
   * One pass over the pages of this window. The plan is the group's: the cap of tabs awake in the background counts every window, and the
   * memory pressure, read once here, shortens the delay and lowers the cap. A page left for the delay, or beyond the cap, is put to sleep in
   * the mode of the settings; one left for the freeze delay is frozen first (`sleepFreezeAfterMinutes`) and freed at the delay. A page frozen
   * another way (by hand, or by the mode "Garder en mémoire") cannot answer: it stays as it is until the user wakes it or frees it.
   */
  private async sweepOnce(): Promise<string[]> {
    const slept: string[] = []
    // The pages this sweep froze (they stay in memory): the notice does not call them asleep.
    const froze = new Set<string>()
    const pressure = await memoryPressure()
    const { plan, rules } = this.sweepPlan(pressure)
    for (const id of [...this.pages.keys()]) {
      const page = this.pages.get(id)
      if (!page) continue
      const marks: SweepMarks = { siteKeeper: plan.keepers.has(id), overCap: plan.overCap.has(id) }
      const mode = this.store.get().settings.sleepMode
      if (this.frozen.has(id)) {
        if (mode === 'discard' && this.autoFrozen.has(id) && this.frozenMayGo(id, rules, marks) && (await this.releasePage(id))) slept.push(id)
        continue
      }
      const verdict = await this.autoVerdict(id, page, 'auto', () => false, pressure, marks)
      if (verdict?.sleep) {
        const asleep = mode === 'freeze' ? await this.freezePage(id, page) : await this.releasePage(id)
        if (asleep) slept.push(id)
        if (asleep && mode === 'freeze') froze.add(id)
        continue
      }
      if (verdict?.reason === 'picture-in-picture' || verdict?.reason === 'unsent-input') this.leader.sleepKept.set(id, Date.now())
      else if (verdict?.reason === 'recent') await this.freezeFirst(id, page, pressure, marks)
    }
    if (slept.length > 0) {
      this.publish()
      if (this.store.get().settings.sleepNotify) this.showSleepToast(slept, slept.every((id) => froze.has(id)))
    }
    return slept
  }

  /** A page the sweep froze goes once the rules of the delay (or the cap) let it: it was asked before it was frozen, and has run nothing since. */
  private frozenMayGo(id: string, rules: SleepRules, marks: SweepMarks): boolean {
    const tab = this.store.get().tabs.find((t) => t.id === id)
    return tab !== undefined && sleepVerdict(tab, rules, { ...this.sleepFacts(id), ...marks, probe: ASKED_BEFORE_FREEZING }, 'auto').sleep
  }

  /**
   * The first step of the sweep: a page left for the freeze delay (and not yet for the delay) is frozen, unless it plays sound, uses the camera,
   * the microphone or the screen, downloads, is of a site never put to sleep, floats a video or holds text not sent (the `freeze` verdict).
   */
  private async freezeFirst(id: string, page: Page, pressure: MemoryPressure, marks: SweepMarks): Promise<void> {
    if (!(this.store.get().settings.sleepFreezeAfterMinutes > 0)) return
    const verdict = await this.autoVerdict(id, page, 'freeze', () => false, pressure, marks)
    if (verdict?.sleep && (await this.freezePage(id, page))) this.autoFrozen.add(id)
  }

  /**
   * "Onglet mis en veille — Réveiller": the button selects the tab, which wakes it. With several tabs there is nothing single to wake. When the sweep
   * froze them all (`frozen`) the words are "gelé" and "Dégeler": a frozen page is not asleep, it stays in memory.
   */
  private showSleepToast(ids: string[], frozen: boolean): void {
    const [only] = ids
    this.showToast(sleepToastMessage(ids.length, frozen), ids.length === 1 && only ? { label: sleepToastAction(frozen), run: () => this.dispatch({ type: 'tab/select', id: only }) } : undefined)
  }
}
