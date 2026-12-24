// Spotlight (macOS): keeps the index of the system in step with what shared/spotlight.ts says may be found there, through the addon of
// native/spotlight/. Off, nothing is followed and nothing is written; turned off, what was written is taken out. No Electron here: the addon,
// the state and the history come in through `SpotlightDeps`, so each rule is tested with stand-ins (spotlight.test.ts).

import { existsSync, rmSync, writeFileSync } from 'node:fs'
import type { HistoryEntry, SidebarState } from '@shared/model'
import {
  profilesSharedWithLocked,
  spotlightArchived,
  spotlightDiff,
  spotlightEntries,
  spotlightGate,
  spotlightLockedSpaces,
  spotlightStateIds,
  SPOTLIGHT_HISTORY_MAX,
  type SpotlightEntry,
  type SpotlightTarget,
  type SpotlightWritten
} from '@shared/spotlight'
import type { Stop } from './feature-gate'

/** The addon (native/spotlight/spotlight.m). */
export interface SpotlightAddon {
  available(): boolean
  put(domain: string, json: string): Promise<void>
  remove(json: string): Promise<void>
  clear(domain: string): Promise<void>
}

/** The activity type of a click on a result (CSSearchableItemActionType) and the key of the identifier in its `userInfo`. */
export const SPOTLIGHT_ACTIVITY = 'com.apple.corespotlightitem'
export const SPOTLIGHT_IDENTIFIER_KEY = 'kCSSearchableItemActivityIdentifier'

/** The clicks on a result: the first one of a launch arrives before there is a browser to open it in, and waits. */
export class SpotlightClicks {
  private waiting: string | null = null
  private open: ((identifier: string) => void) | null = null

  /** A « continue-activity » of the application: true when it is a result of Spotlight, which is then taken. */
  heard(type: string, userInfo: unknown): boolean {
    if (type !== SPOTLIGHT_ACTIVITY) return false
    const identifier = typeof userInfo === 'object' && userInfo !== null ? (userInfo as Record<string, unknown>)[SPOTLIGHT_IDENTIFIER_KEY] : undefined
    if (typeof identifier !== 'string') console.warn('[spotlight] a result without an identifier was ignored')
    else if (this.open) this.open(identifier)
    else this.waiting = identifier
    return true
  }

  connect(open: (identifier: string) => void): void {
    this.open = open
    const waiting = this.waiting
    this.waiting = null
    if (waiting !== null) open(waiting)
  }
}

export interface SpotlightOpening {
  state(): SidebarState
  dispatch(action: { type: 'tab/select'; id: string } | { type: 'archive/restore'; id: string } | { type: 'tab/open'; url: string; spaceId?: string }): void
  focusMain(): void
}

/** Opens what a result stands for: its tab, or a new tab; a page of the history in a space of its profile. Never in a space set to be locked. */
export function openSpotlightTarget(target: SpotlightTarget, { state, dispatch, focusMain }: SpotlightOpening): void {
  if (target.kind === 'tab') dispatch({ type: 'tab/select', id: target.tabId })
  else if (target.kind === 'archived') dispatch({ type: 'archive/restore', id: target.id })
  else {
    const { spaces, activeSpaceId } = state()
    const locked = spotlightLockedSpaces(state())
    const open = spaces.filter((space) => !locked.has(space.id))
    // A bookmark has no profile: it opens where the person is, unless that space is set to be locked.
    const own = target.kind === 'history' ? open.filter((space) => space.profileId === target.profileId) : locked.has(activeSpaceId) ? open : []
    const space = own.find((candidate) => candidate.id === activeSpaceId) ?? own[0]
    // A profile no space uses any more: the page opens where the person is.
    dispatch({ type: 'tab/open', url: target.url, ...(space ? { spaceId: space.id } : {}) })
  }
  focusMain()
}

/** How long the changes are gathered before the index is written. */
export const SPOTLIGHT_SETTLE_MS = 2000
/** How long after a failed erasure it is tried once more. */
export const SPOTLIGHT_RETRY_MS = 5000
const BATCH = 500

export interface SpotlightDeps {
  /** Null when this build cannot write the index (not macOS, not packaged, no addon, a test run). */
  addon(): SpotlightAddon | null
  /** The group this data folder writes under, so that another copy of the application never empties it. */
  domain: string
  /** Exists while the index may hold something: what is left is taken out at the next launch, should the switch be off then. */
  marker: string
  state(): SidebarState
  subscribe(listener: () => void): () => void
  history: {
    profiles(): string[]
    indexable(profileId: string, locked: ReadonlySet<string>, taggedOnly: boolean, limit: number): HistoryEntry[]
  }
  /** A failure the person is told of. */
  report(problem: 'unavailable' | 'failed', error?: unknown): void
}

export class SpotlightService {
  private running = false
  private written: SpotlightWritten = new Map()
  private timer: NodeJS.Timeout | null = null
  private retry: NodeJS.Timeout | null = null
  /** The operations on the index, one after the other: a late write must not land after an erasure. */
  private queue: Promise<void> = Promise.resolve()
  /** How many of them are not over. */
  private busy = 0
  /** An operation failed: what the index holds is not known, and it is emptied before anything else is written. */
  private unknown = false
  private gate = ''

  constructor(private readonly deps: SpotlightDeps) {}

  /** The feature's `start` (feature-gate.ts). The index is emptied first: what it holds of an earlier run is not known. */
  start(): Stop {
    if (!this.addon()) {
      this.deps.report('unavailable')
      return () => {}
    }
    this.running = true
    this.reset()
    const unsubscribe = this.deps.subscribe(() => this.schedule())
    return () => {
      const waiting = this.timer !== null || this.unknown
      this.running = false
      unsubscribe()
      this.cancel()
      // Also called at the quit: the index then stays, it is what is searched while Lucium is closed, so what waits is written now.
      if (!this.deps.state().settings.spotlightIndex) this.erase()
      else if (waiting) this.enqueue(() => this.write())
    }
  }

  /** At launch, after the gate: the switch is off and something was left in the index (an erasure that failed, a crash). */
  recover(): void {
    if (!this.deps.state().settings.spotlightIndex && existsSync(this.deps.marker)) this.erase()
  }

  /** Empties the index and writes it again: the whole history of a profile was erased. */
  reset(): void {
    if (!this.running) return
    this.cancel()
    this.gate = spotlightGate(this.deps.state())
    this.erase()
    this.enqueue(() => this.write())
  }

  /** Writes without delay: something must no longer be found. */
  withdraw(): void {
    if (!this.running) return
    this.cancel()
    this.gate = spotlightGate(this.deps.state())
    this.enqueue(() => this.write())
  }

  /** Something that is indexed may have changed. What only adds or renames waits for the changes to settle. */
  schedule(): void {
    if (!this.running) return
    if (this.takesAway()) return this.withdraw()
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = null
      this.enqueue(() => this.write())
    }, SPOTLIGHT_SETTLE_MS)
    this.timer.unref?.()
  }

  /** Whether the index is not yet what it should be: the quit then waits for `drain`. */
  pending(): boolean {
    return this.timer !== null || this.busy > 0 || this.unknown
  }

  /**
   * Writes what waits and answers once it is done, or after `limit` ms: a system that does not answer must not keep Lucium open. What failed is
   * taken up once more: after the quit, nothing would before the next launch.
   */
  drain(limit: number): Promise<void> {
    if (this.running && (this.timer || this.unknown)) this.withdraw()
    return new Promise((resolve) => {
      const given = setTimeout(() => {
        console.warn('[spotlight] the index was not up to date when Lucium quit')
        resolve()
      }, limit)
      const again = (): Promise<void> | void => {
        if (!this.unknown) return
        this.cancelRetry()
        if (this.deps.state().settings.spotlightIndex) this.enqueue(() => this.write())
        else this.erase(false)
        return this.queue
      }
      void this.queue.then(again).then(() => {
        clearTimeout(given)
        resolve()
      })
    })
  }

  /**
   * What a clicked result opens, or null. It is looked for in what may be indexed *now*: a tab that became private to a lock since it was
   * written is not opened, and neither is anything while the feature is off.
   */
  find(identifier: unknown): SpotlightTarget | null {
    if (typeof identifier !== 'string') return null
    return this.entries().find((entry) => entry.id === identifier)?.target ?? spotlightArchived(this.deps.state(), identifier)
  }

  /** Settles what is waiting (a test). */
  idle(): Promise<void> {
    return this.queue
  }

  private takesAway(): boolean {
    const state = this.deps.state()
    if (spotlightGate(state) !== this.gate) return true
    const kept = spotlightStateIds(state)
    for (const id of this.written.keys()) if (!id.startsWith('history:') && !kept.has(id)) return true
    return false
  }

  private addon(): SpotlightAddon | null {
    const addon = this.deps.addon()
    return addon?.available() ? addon : null
  }

  private cancelRetry(): void {
    if (this.retry) clearTimeout(this.retry)
    this.retry = null
  }

  /** Switched off, nothing else would write again: the erasure that failed is tried once more. On, the next write empties the index first. */
  private retryLater(): void {
    if (this.running) return
    this.cancelRetry()
    this.retry = setTimeout(() => {
      this.retry = null
      if (this.unknown && !this.running) this.erase(false)
    }, SPOTLIGHT_RETRY_MS)
    this.retry.unref?.()
  }

  private cancel(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private entries(): SpotlightEntry[] {
    const state = this.deps.state()
    if (!state.settings.spotlightHistory) return spotlightEntries(state)
    const locked = spotlightLockedSpaces(state)
    const shared = profilesSharedWithLocked(state)
    const histories = this.deps.history.profiles().map((profileId) => ({
      profileId,
      pages: this.deps.history.indexable(profileId, locked, shared.has(profileId), SPOTLIGHT_HISTORY_MAX)
    }))
    return spotlightEntries(state, histories)
  }

  private enqueue(operation: () => Promise<void>): void {
    this.busy++
    this.queue = this.queue
      .then(operation)
      .catch((error: unknown) => {
        this.unknown = true
        this.written = new Map()
        this.deps.report('failed', error)
      })
      .finally(() => {
        this.busy--
      })
  }

  private async write(): Promise<void> {
    const addon = this.addon()
    if (!addon) return
    // Nothing is written over an index that may still hold what was taken away.
    if (this.unknown) await this.clear(addon)
    const { put, remove, written } = spotlightDiff(this.written, this.entries())
    if (put.length === 0 && remove.length === 0) return
    writeFileSync(this.deps.marker, '1', { mode: 0o600 })
    // Remembered before the system answers, so that a page closed meanwhile is seen as taken away. A failure forgets it (`enqueue`).
    this.written = written
    // What must no longer be found goes first.
    if (remove.length > 0) await addon.remove(JSON.stringify(remove))
    for (let i = 0; i < put.length; i += BATCH) await addon.put(this.deps.domain, JSON.stringify(put.slice(i, i + BATCH)))
  }

  private async clear(addon: SpotlightAddon): Promise<void> {
    this.written = new Map()
    await addon.clear(this.deps.domain)
    this.unknown = false
  }

  private erase(again = true): void {
    this.enqueue(async () => {
      const addon = this.addon()
      // The marker stays: a build that can write the index empties it later.
      if (!addon) return
      try {
        await this.clear(addon)
      } catch (error) {
        if (again) this.retryLater()
        throw error
      }
      rmSync(this.deps.marker, { force: true })
    })
  }
}
