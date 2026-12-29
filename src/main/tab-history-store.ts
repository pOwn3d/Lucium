// The Back / Forward list of each tab across a relaunch: `tab-history.json` in the data folder, next to state.json but never part of it, so that
// it is neither published to the windows, nor copied into the session backups, the exports or the synchronisation. Bounded like the list of a
// closed tab (closed-history.ts: web pages only, 20 at most). A private or guest window and a private tab never reach it (shell/browser-pages.ts),
// nor does a profile that keeps no history. It is history: forgetting the history of a profile, of a site or of a span takes it from here too.
// Written a few seconds after the last change and at quit. A file that cannot be read is logged and written over: a copy of it set aside would
// keep addresses the person can no longer erase. One memory for all the windows, as the scroll memory is.

import { existsSync } from 'node:fs'
import { isHeld, readTextBounded, writeFileAtomic } from './persist'
import { cleanClosedHistory, closedHistoryAfter, closedHistoryOf, isOnSite, type ClosedPagesScope } from '@shared/closed-history'
import { setBounded } from '@shared/bounded'
import type { ClosedHistory } from '@shared/model'

/** How long after a change the file is written. */
export const TAB_HISTORY_SAVE_DELAY_MS = 5000
/** How many tabs keep a list; past it the lists left unchanged the longest go. */
export const TAB_HISTORY_MAX = 500
/** Above what `TAB_HISTORY_MAX` full lists weigh: a larger file is not one of ours. */
const FILE_MAX_BYTES = 32 * 1024 * 1024

interface Kept {
  profileId: string
  /** The session the page was in (`sessionKeyOf`): a tab that changed session since gets nothing back. */
  session: string
  url: string
  history: ClosedHistory
}

type PagesRead = () => { entries: ReadonlyArray<{ url: string; title: string }>; index: number }

/** The lists of a file, each rebuilt under the rules of a closed tab. Throws on a text that is not this file. */
function parse(text: string): Map<string, Kept> {
  const tabs = (JSON.parse(text) as { tabs?: unknown } | null)?.tabs
  if (typeof tabs !== 'object' || tabs === null || Array.isArray(tabs)) throw new Error('not a file of tab histories')
  const kept = new Map<string, Kept>()
  for (const [id, raw] of Object.entries(tabs as Record<string, unknown>)) {
    const { profileId, session, url, history } = (raw ?? {}) as Partial<Record<keyof Kept, unknown>>
    if (typeof profileId !== 'string' || typeof session !== 'string' || typeof url !== 'string') continue
    const clean = cleanClosedHistory(history, url)
    if (clean) setBounded(kept, id, { profileId, session, url, history: clean }, TAB_HISTORY_MAX)
  }
  return kept
}

export class TabHistoryStore {
  private kept = new Map<string, Kept>()
  /** The tabs whose list came from the file and has not been given to a page yet. */
  private readonly waiting = new Set<string>()
  /**
   * Addresses forgotten while their tab had a page: the engine still lists them, and the next reading must not write them back. An address
   * the tab is on again is visited again, and leaves the set. In memory only.
   */
  private readonly forgotten = new Map<string, Set<string>>()
  /**
   * Every address of the last reading of each page: the file keeps 20 of them at most, the engine lists more, and an erasure reaches them all.
   * In memory only.
   */
  private readonly seen = new Map<string, { profileId: string; urls: string[] }>()
  private loaded = false
  private dirty = false
  private timer: ReturnType<typeof setTimeout> | null = null

  /** `path` null: a memory that lives in the process only (a test). */
  constructor(private readonly path: string | null) {}

  private load(): void {
    if (this.loaded) return
    this.loaded = true
    if (this.path === null || isHeld(this.path) || !existsSync(this.path)) return
    try {
      this.kept = parse(readTextBounded(this.path, FILE_MAX_BYTES))
      for (const id of this.kept.keys()) this.waiting.add(id)
    } catch (error) {
      console.warn(`[tab-history] ${this.path} cannot be read; the tabs start at their address alone:`, (error as Error).message)
      this.markDirty()
    }
  }

  /** The list of the last run for the first page of `tab`, once: only while the tab is at the address and in the session it was written with. */
  take(tab: { id: string; url: string }, session: string): ClosedHistory | undefined {
    this.load()
    if (!this.waiting.delete(tab.id)) return undefined
    const kept = this.kept.get(tab.id)
    return kept && kept.session === session && kept.url === tab.url ? kept.history : undefined
  }

  /** Reads the list of the page of `tab` and keeps it. A page that cannot answer is logged and leaves what was kept. */
  record(tab: { id: string; url: string }, where: { profileId: string; session: string }, read: PagesRead): void {
    this.load()
    let pages: ReturnType<PagesRead>
    try {
      pages = read()
    } catch (error) {
      console.warn(`[tab-history] the pages of tab ${tab.id} could not be read:`, (error as Error).message)
      return
    }
    let { entries, index } = pages
    setBounded(this.seen, tab.id, { profileId: where.profileId, urls: entries.map((entry) => entry.url) }, TAB_HISTORY_MAX)
    const gone = this.forgotten.get(tab.id)
    if (gone) {
      gone.delete(entries[index]?.url ?? '')
      const current = entries[index]
      entries = entries.filter((entry) => entry === current || !gone.has(entry.url))
      index = current ? entries.indexOf(current) : -1
    }
    const history = closedHistoryOf(entries, index, tab.url)
    // Nothing to write, but the page lives on: what it listed is still remembered.
    if (!history) return this.unwrite(tab.id)
    this.waiting.delete(tab.id)
    const before = this.kept.get(tab.id)
    const next: Kept = { ...where, url: tab.url, history }
    if (before && JSON.stringify(before) === JSON.stringify(next)) return
    setBounded(this.kept, tab.id, next, TAB_HISTORY_MAX)
    this.markDirty()
  }

  /** The page of a tab ended for good (the tab closed, another session): its list goes. */
  drop(tabId: string): void {
    this.seen.delete(tabId)
    this.unwrite(tabId)
  }

  private unwrite(tabId: string): void {
    this.load()
    this.waiting.delete(tabId)
    if (this.kept.delete(tabId)) this.markDirty()
  }

  /** The tabs that are gone take their lists with them, and so do those of a profile that keeps no history. */
  prune(live: ReadonlySet<string>, records: (profileId: string) => boolean): void {
    this.load()
    for (const [id, kept] of [...this.kept]) if (!live.has(id) || !records(kept.profileId)) this.drop(id)
    for (const id of [...this.forgotten.keys()]) if (!live.has(id)) this.forgotten.delete(id)
    for (const [id, page] of [...this.seen]) if (!live.has(id) || !records(page.profileId)) this.seen.delete(id)
  }

  /** The history of a profile, or of one of its sites, is forgotten. Written at once: an erasure does not wait. */
  forgetPages(scope: ClosedPagesScope): void {
    const { site } = scope
    this.cut(scope.profileId, (url) => site === undefined || isOnSite(url, site), (kept) => closedHistoryAfter(kept.history, kept.url, site))
  }

  /** These addresses left the history of a profile (a span erased, the automatic purge): they leave the lists too. */
  forgetUrls(profileId: string, urls: readonly string[]): void {
    if (urls.length === 0) return
    const gone = new Set(urls)
    this.cut(profileId, (url) => gone.has(url), (kept) => {
      const { entries, index } = kept.history
      if (!entries.some((page) => gone.has(page.url))) return kept.history
      const left = entries.filter((page) => !gone.has(page.url))
      return cleanClosedHistory({ entries: left, index: entries.slice(0, index).filter((page) => !gone.has(page.url)).length }, kept.url)
    })
  }

  /** An erasure that was undone: the next reading of a live page may write this address again. */
  recallUrl(profileId: string, url: string): void {
    for (const [id, page] of this.seen) if (page.profileId === profileId) this.forgotten.get(id)?.delete(url)
  }

  private remember(tabId: string, urls: readonly string[]): void {
    if (urls.length === 0) return
    const gone = this.forgotten.get(tabId) ?? new Set<string>()
    for (const url of urls) gone.add(url)
    this.forgotten.set(tabId, gone)
  }

  private cut(profileId: string, erased: (url: string) => boolean, after: (kept: Kept) => ClosedHistory | undefined): void {
    this.load()
    for (const [id, page] of this.seen) if (page.profileId === profileId) this.remember(id, page.urls.filter(erased))
    for (const [id, kept] of [...this.kept]) {
      if (kept.profileId !== profileId) continue
      const history = after(kept)
      if (history === kept.history) continue
      const left = new Set(history?.entries.map((page) => page.url))
      this.remember(id, kept.history.entries.map((page) => page.url).filter((url) => !left.has(url)))
      if (history) this.kept.set(id, { ...kept, history })
      else this.kept.delete(id)
      this.markDirty()
    }
    this.flush()
  }

  /** Writes now what is waiting to be written. A failure is logged; the next change tries again. */
  flush(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    if (!this.dirty || this.path === null) return
    try {
      writeFileAtomic(this.path, JSON.stringify({ version: 1, tabs: Object.fromEntries(this.kept) }))
      this.dirty = false
    } catch (error) {
      console.error(`[tab-history] cannot write ${this.path}:`, error)
    }
  }

  private markDirty(): void {
    this.dirty = true
    if (this.timer !== null || this.path === null) return
    this.timer = setTimeout(() => this.flush(), TAB_HISTORY_SAVE_DELAY_MS)
    // A timer must not keep the application alive at quit: `flush` is called there.
    this.timer.unref()
  }
}

let service = new TabHistoryStore(null)

/** The lists of the application (in the process only until `initTabHistory` gave them a file). */
export const tabHistory = (): TabHistoryStore => service

export function initTabHistory(path: string | null): TabHistoryStore {
  service = new TabHistoryStore(path)
  return service
}
