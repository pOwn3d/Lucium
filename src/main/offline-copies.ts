// The files of the offline copies of « Lire plus tard » (shared/offline-copy.ts): one JSON file per entry of the list, named by its id, in
// `read-later-copies/` of the data folder, owner-only. They are not part of state.json, of its copies or of an export. A copy goes with its
// entry (`followReadLater`), and all of them with the setting.

import { lstatSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { guardedSpaceIds, isCopyId, offlineCopyRefusal, parseOfflineCopy, OFFLINE_COPY_MAX_BYTES, type OfflineCopy, type OfflineCopyRefusal } from '@shared/offline-copy'
import type { SidebarState } from '@shared/model'
import { readTextBounded, writeFileAtomic } from './persist'

export class OfflineCopies {
  constructor(readonly dir: string) {}

  /** The entries that have a copy. */
  ids(): string[] {
    try {
      return readdirSync(this.dir)
        .filter((name) => name.endsWith('.json'))
        .map((name) => name.slice(0, -'.json'.length))
        .filter(isCopyId)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error(`[offline-copy] cannot list ${this.dir}:`, error)
      return []
    }
  }

  private path(id: string): string {
    return join(this.dir, `${id}.json`)
  }

  /** Writes the copy of an entry (in place of the one it had); null, or why it was not kept. */
  keep(id: string, copy: OfflineCopy): Exclude<OfflineCopyRefusal, 'no-article' | 'locked'> | null {
    if (!isCopyId(id)) return 'failed'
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
    if (!isCopyId(id)) return null
    try {
      return parseOfflineCopy(readTextBounded(this.path(id), OFFLINE_COPY_MAX_BYTES))
    } catch (error) {
      console.error(`[offline-copy] cannot read the copy of ${id}:`, error)
      return null
    }
  }

  remove(id: string): void {
    if (!isCopyId(id)) return
    try {
      // With its temporary file, which a crash in the middle of a write would leave with the text in it.
      rmSync(this.path(id), { force: true })
      rmSync(`${this.path(id)}.tmp`, { force: true })
    } catch (error) {
      console.error(`[offline-copy] cannot erase the copy of ${id}:`, error)
    }
  }

  removeAll(): void {
    try {
      rmSync(this.dir, { recursive: true, force: true })
    } catch (error) {
      console.error(`[offline-copy] cannot erase ${this.dir}:`, error)
    }
  }

  /** Erases what no entry of the list names (a copy left by a crash). Only for a state that was really read: see the call at launch. */
  sweep(kept: ReadonlySet<string>): void {
    for (const id of this.ids()) if (!kept.has(id)) this.remove(id)
    this.dropTemporaries()
  }

  /** The half-written files a crash leaves: text of a page under a name no copy has. */
  private dropTemporaries(): void {
    try {
      for (const name of readdirSync(this.dir)) if (name.endsWith('.tmp')) rmSync(join(this.dir, name), { force: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error(`[offline-copy] cannot clean ${this.dir}:`, error)
    }
  }
}

type Followed = Pick<SidebarState, 'readLater'> & { settings: Pick<SidebarState['settings'], 'readLaterOfflineCopy' | 'lockEnabled' | 'lockedSpaces'> }

/**
 * Keeps the files in step with the state, whatever changed it: an entry that leaves the list (removed, list emptied, another state restored)
 * takes its copy with it, a space that gets locked loses its copies, and switching the setting off erases them all. Only what changes during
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
    if (guarded.some((id) => !already.has(id))) {
      for (const id of copies.ids()) {
        const spaceId = copies.read(id)?.spaceId
        // A copy that cannot be read may be of any space: it goes too.
        if (spaceId === undefined || guarded.includes(spaceId)) copies.remove(id)
      }
    }
  })
}

let current: OfflineCopies | null = null

/** The copies of this run (set at startup); null before it. */
export const getOfflineCopies = (): OfflineCopies | null => current
export function setOfflineCopies(copies: OfflineCopies | null): void {
  current = copies
}
