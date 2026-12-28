// The files of the offline copies of « Lire plus tard » (shared/offline-copy.ts): one JSON file per entry of the list, named by its id, in
// `read-later-copies/` of the data folder, owner-only. They are not part of state.json, of its copies or of an export. A copy goes with its
// entry (`followReadLater`), with its space, with the data of its profile, and all of them with the setting.

import { lstatSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { guardedSpaceIds, isCopyId, offlineCopyRefusal, parseOfflineCopy, OFFLINE_COPY_MAX_BYTES, type OfflineCopy, type OfflineCopyRefusal } from '@shared/offline-copy'
import type { SidebarState } from '@shared/model'
import { readTextBounded, writeFileAtomic } from './persist'

export class OfflineCopies {
  /** Counts the erasures of many copies at once: a page read before one of them is not written after it. */
  generation = 0

  constructor(readonly dir: string) {}

  /** Whether something else than a folder of ours stands at `dir` (a link would send the writes and the erasures wherever it points). */
  private foreign(): boolean {
    const found = lstatSync(this.dir, { throwIfNoEntry: false })
    return found !== undefined && !found.isDirectory()
  }

  /** As `ids`, but throws when the folder cannot be listed: an erasure must not take that for « nothing there ». */
  private list(): string[] {
    if (this.foreign()) throw new Error(`${this.dir} is not a folder`)
    try {
      return readdirSync(this.dir)
        .filter((name) => name.endsWith('.json'))
        .map((name) => name.slice(0, -'.json'.length))
        .filter(isCopyId)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
  }

  /** The entries that have a copy. */
  ids(): string[] {
    try {
      return this.list()
    } catch (error) {
      console.error(`[offline-copy] cannot list ${this.dir}:`, error)
      return []
    }
  }

  private path(id: string): string {
    return join(this.dir, `${id}.json`)
  }

  /** Writes the copy of an entry (in place of the one it had); null, or why it was not kept. */
  keep(id: string, copy: OfflineCopy): Exclude<OfflineCopyRefusal, 'no-article' | 'locked'> | null {
    if (!isCopyId(id) || this.foreign()) return 'failed'
    const text = JSON.stringify(copy)
    try {
      mkdirSync(this.dir, { recursive: true, mode: 0o700 })
      const others = this.ids().filter((other) => other !== id).map((other) => lstatSync(this.path(other)).size)
      const refusal = offlineCopyRefusal(others, Buffer.byteLength(text, 'utf8'))
      if (refusal) return refusal
      writeFileAtomic(this.path(id), text)
      return null
    } catch (error) {
      console.error(`[offline-copy] cannot keep the copy of ${id}:`, error)
      return 'failed'
    }
  }

  read(id: string): OfflineCopy | null {
    if (!isCopyId(id) || this.foreign()) return null
    try {
      return parseOfflineCopy(readTextBounded(this.path(id), OFFLINE_COPY_MAX_BYTES))
    } catch (error) {
      console.error(`[offline-copy] cannot read the copy of ${id}:`, error)
      return null
    }
  }

  /** Erases one copy; false when its file may still be there. */
  remove(id: string): boolean {
    if (!isCopyId(id)) return true
    try {
      if (this.foreign()) throw new Error(`${this.dir} is not a folder`)
      // With its temporary file, which a crash in the middle of a write would leave with the text in it.
      rmSync(this.path(id), { force: true })
      rmSync(`${this.path(id)}.tmp`, { force: true })
      return true
    } catch (error) {
      console.error(`[offline-copy] cannot erase the copy of ${id}:`, error)
      return false
    }
  }

  removeAll(): boolean {
    this.generation++
    try {
      // A link in the place of the folder is removed itself; what it points at is not ours.
      rmSync(this.dir, { recursive: true, force: true })
      return true
    } catch (error) {
      console.error(`[offline-copy] cannot erase ${this.dir}:`, error)
      return false
    }
  }

  /** Erases the copies that answer `goes`; one that cannot be read may be any of them, and goes too. False when something may be left. */
  private removeWhere(goes: (copy: OfflineCopy) => boolean): boolean {
    this.generation++
    let ids: string[]
    try {
      ids = this.list()
    } catch (error) {
      console.error(`[offline-copy] cannot list ${this.dir}:`, error)
      return false
    }
    let erased = true
    for (const id of ids) {
      const copy = this.read(id)
      if (!copy || goes(copy)) erased = this.remove(id) && erased
    }
    return this.dropTemporaries() && erased
  }

  /** The data of a profile is erased: so are the pages read in its session. False when something may be left. */
  removeProfile(profileId: string): boolean {
    return this.removeWhere((copy) => copy.profileId === profileId)
  }

  removeSpaces(spaceIds: ReadonlySet<string>): void {
    this.removeWhere((copy) => spaceIds.has(copy.spaceId))
  }

  /** Erases what no entry of the list names (a copy left by a crash). Only for a state that was really read: see `settle`. */
  sweep(kept: ReadonlySet<string>): void {
    for (const id of this.ids()) if (!kept.has(id)) this.remove(id)
    this.dropTemporaries()
  }

  /**
   * At launch. A state that was not read lists none of the pages: their text must not stay where no list shows it. One that was read but cannot
   * be trusted (a later version wrote it, a set-aside copy waits beside it) keeps them.
   */
  settle(launch: { readable: boolean; trusted: boolean; fresh: boolean }, state: Followed): void {
    // Set aside or held, the state may be taken back: its copies stay. Only a new profile has none to keep.
    if (!launch.readable) return void (launch.fresh && this.removeAll())
    if (!launch.trusted) return
    if (!state.settings.readLaterOfflineCopy) return void this.removeAll()
    this.sweep(new Set(state.readLater.map((item) => item.id)))
  }

  /** The half-written files a crash leaves: text of a page under a name no copy has. */
  private dropTemporaries(): boolean {
    try {
      if (this.foreign()) return false
      for (const name of readdirSync(this.dir)) if (name.endsWith('.tmp')) rmSync(join(this.dir, name), { force: true })
      return true
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return true
      console.error(`[offline-copy] cannot clean ${this.dir}:`, error)
      return false
    }
  }
}

type Followed = Pick<SidebarState, 'readLater' | 'spaces' | 'sessions'> & { settings: Pick<SidebarState['settings'], 'readLaterOfflineCopy' | 'lockEnabled' | 'lockedSpaces'> }

/** The spaces that exist: those of the sidebar, and those put aside in a session, which come back with their pages. */
export const heldSpaces = (state: Pick<SidebarState, 'spaces' | 'sessions'>): Set<string> => new Set([...state.spaces.map((space) => space.id), ...state.sessions.flatMap((session) => (session.space ? [session.space.space.id] : []))])

/**
 * Keeps the files in step with the state, whatever changed it: an entry that leaves the list (removed, list emptied, another state restored)
 * takes its copy with it, a space that gets locked or is deleted loses its copies, and switching the setting off erases them all. Only what changes during
 * the run counts: a state that could not be read starts empty, and must not take the copies with it. Returns what ends the watch.
 */
export function followReadLater(store: { get(): Followed; subscribe(listener: (state: Followed) => void): () => void }, copies: OfflineCopies): () => void {
  let before = store.get()
  return store.subscribe((state) => {
    const was = before
    before = state
    // Off, no file is touched: they were all erased when it went off.
    if (!state.settings.readLaterOfflineCopy) return was.settings.readLaterOfflineCopy ? copies.removeAll() : undefined
    if (state.readLater !== was.readLater) {
      const held = new Set(state.readLater.map((item) => item.id))
      for (const item of was.readLater) if (!held.has(item.id)) copies.remove(item.id)
    }
    const guarded = guardedSpaceIds(state.settings)
    const already = new Set(guardedSpaceIds(was.settings))
    const lost = new Set(guarded.filter((id) => !already.has(id)))
    if (state.spaces !== was.spaces || state.sessions !== was.sessions) {
      const held = heldSpaces(state)
      for (const id of heldSpaces(was)) if (!held.has(id)) lost.add(id)
    }
    if (lost.size > 0) copies.removeSpaces(lost)
  })
}

let current: OfflineCopies | null = null

/** The copies of this run (set at startup); null before it. */
export const getOfflineCopies = (): OfflineCopies | null => current
export function setOfflineCopies(copies: OfflineCopies | null): void {
  current = copies
}
