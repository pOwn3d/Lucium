// The full-text index of the pages visited, one file per profile (`page-index.json` for the default profile, `page-index-<id>.json` for the others,
// named as the histories are: history.ts `historyFileName`), in the data folder, never part of state.json nor of an export. Nothing is read from the
// disk until a search or a page needs it, and nothing is written while the setting `pageContentIndex` is off (the caller never reaches this file then).
// The text stays on this machine: no network, no log of it. See shared/page-index.ts for what is kept and the bounds.

import { reportPersistenceNotice } from './persistence-notices'
import { existsSync, lstatSync, readdirSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { PAGE_INDEX_TOTAL_MAX, cleanIndex, excludedFromIndex, indexCharacters, searchIndex, withPage, withoutSite, type IndexExclusions, type IndexedPage, type PageMatch } from '@shared/page-index'
import { PRIVATE_PROFILE_ID, isProfileId } from '@shared/profiles'
import { PROFILE_COPIES_DIR, PROFILE_COPY_MARKER, isPartialCopyName, isPrivatePageIndex } from '@shared/profile-copy'
import { DEFAULT_HISTORY_PROFILE, historyFileName, profileOfHistoryFile } from './history'
import { DATA_FILE_MAX_BYTES, readJsonBounded, setAsideOrHold, writeFileAtomic, writeFileAtomicAsync } from './persist'
import { copiesDirBeside } from './profile-copy'

/** The write waits this long after a change, so that a run of pages is one write. */
export const PAGE_INDEX_SAVE_DELAY_MS = 5_000

/** How many characters of the file the timed write makes before it lets the process go on: a full index is some 20 million. */
const WRITE_PIECE = 256 * 1024

/**
 * The text of `JSON.stringify(pages)`, a piece at a time, each ending between two pages. Nothing more is made once the write is not wanted: the
 * pages of an index erased meanwhile do not go into a temporary file.
 */
function* indexText(pages: readonly IndexedPage[], wanted: () => boolean): Generator<string> {
  let piece = '['
  for (let i = 0; i < pages.length; i++) {
    if (!wanted()) return
    piece += `${i === 0 ? '' : ','}${JSON.stringify(pages[i])}`
    if (piece.length >= WRITE_PIECE) {
      yield piece
      piece = ''
    }
  }
  if (wanted()) yield `${piece}]`
}

/** `history.json` → `page-index.json`, `history-<id>.json` → `page-index-<id>.json`. */
export function pageIndexFileName(profileId: string): string {
  return historyFileName(profileId).replace(/^history/, 'page-index')
}

/** What `persist.ts` leaves next to a file it could not read (`.corrupt-<time>`, `.future-<time>`) or was writing (`.tmp`, `.tmp-async`): still the text of pages. */
const SIDE_SUFFIX = /^(?:\.(?:corrupt|future)-[\w-]+|\.tmp(?:-async)?)$/

const isIndexFile = (name: string): boolean => {
  const at = name.indexOf('.json')
  if (at < 0) return false
  const base = name.slice(0, at + '.json'.length)
  const rest = name.slice(base.length)
  return (base === 'page-index.json' || /^page-index-(?:[a-z0-9_-]|~[a-z])+\.json$/.test(base)) && (rest === '' || SIDE_SUFFIX.test(rest))
}

/** Removes the files set aside next to an index file: a file set aside is kept by `persist.ts` for recovery, but an index rebuilds itself and holds page text. */
function removeSideFiles(path: string): boolean {
  let all = true
  const own = `${basename(path)}.`
  try {
    for (const name of readdirSync(dirname(path))) {
      if (!name.startsWith(own) || !SIDE_SUFFIX.test(name.slice(own.length - 1))) continue
      try {
        rmSync(join(dirname(path), name), { force: true })
      } catch (error) {
        console.error(`[page-index] ${name} could not be removed:`, error)
        all = false
      }
    }
  } catch (error) {
    console.error(`[page-index] cannot list the files next to ${basename(path)}:`, error)
    all = false
  }
  return all
}

class ProfileIndex {
  private pages: IndexedPage[] | null = null
  private timer: NodeJS.Timeout | null = null
  /** Counts the changes of the pages; `onDisk` is the count the file holds. */
  private version = 0
  private onDisk = 0
  private writing = false

  constructor(private readonly path: string) {}

  private load(): IndexedPage[] {
    if (this.pages !== null) return this.pages
    this.pages = []
    if (existsSync(this.path)) {
      try {
        const raw = readJsonBounded(this.path, Math.min(DATA_FILE_MAX_BYTES, PAGE_INDEX_TOTAL_MAX * 4))
        this.pages = cleanIndex(raw)
        // What is no longer kept (a page sent in clear, from an earlier version) leaves the file too, not only the memory.
        if (Array.isArray(raw) && raw.length !== this.pages.length) this.touch()
      } catch (error) {
        // An unreadable file is set aside, never written over unread; the index starts again from none.
        setAsideOrHold(this.path, error, 'page-index')
      }
    }
    return this.pages
  }

  add(page: IndexedPage): void {
    const before = this.load()
    this.pages = withPage(before, page)
    this.touch()
  }

  search(query: string, limit?: number, accept?: (page: IndexedPage) => boolean): PageMatch[] {
    return searchIndex(this.load(), query, limit, accept)
  }

  /** Forgets the pages of the sites and spaces left out; answers how many went. */
  removeExcluded(rules: IndexExclusions): number {
    const before = this.load()
    const next = before.filter((page) => !excludedFromIndex(page.url, page.spaceId, rules))
    if (next.length === before.length) return 0
    this.pages = next
    this.touch()
    return before.length - next.length
  }

  /** Pages kept and the room they take: the file as it is on the disk, or the characters in memory while it is not written yet. */
  stats(): { pages: number; bytes: number } {
    const pages = this.load()
    let bytes = 0
    if (pages.length > 0) {
      try {
        bytes = statSync(this.path).size
      } catch (error) {
        // Not written yet (the timed write waits a few seconds): anything else is said, the size is then the one in memory.
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`[page-index] the size of ${basename(this.path)} could not be read:`, error)
        bytes = indexCharacters(pages)
      }
    }
    return { pages: pages.length, bytes }
  }

  /** Forgets the page at this address; answers whether it was there. */
  remove(url: string): boolean {
    const before = this.load()
    const next = before.filter((page) => page.url !== url)
    if (next.length === before.length) return false
    this.pages = next
    this.touch()
    return true
  }

  /** Forgets the pages of a site; answers how many went. */
  removeSite(host: string, subdomains: boolean): number {
    const before = this.load()
    const next = withoutSite(before, host, subdomains)
    if (next.length === before.length) return 0
    this.pages = next
    this.touch()
    return before.length - next.length
  }

  size(): number {
    return this.load().length
  }

  private touch(): void {
    this.version++
    this.arm()
  }

  private arm(): void {
    if (this.timer === null) this.timer = setTimeout(() => void this.save(), PAGE_INDEX_SAVE_DELAY_MS).unref()
  }

  /**
   * The write the timer makes. The process is not held for the whole index: its text is made piece by piece and written aside, then put in place
   * unless a flush or an erasure has come meanwhile. The list of pages is never changed in place, so the one taken here stays whole.
   */
  private async save(): Promise<void> {
    this.timer = null
    const pages = this.pages
    const version = this.version
    // A write is already in flight (one at a time: they share a temporary file): when it ends it arms a new one if pages came in meanwhile.
    if (this.writing || pages === null || version === this.onDisk) return
    const wanted = (): boolean => this.onDisk < version
    this.writing = true
    try {
      if (await writeFileAtomicAsync(this.path, indexText(pages, wanted), wanted)) this.onDisk = version
    } catch (error) {
      this.writeFailed(error)
    } finally {
      this.writing = false
    }
    if (this.version > version && this.version > this.onDisk) this.arm()
  }

  private failureSaid = false

  private writeFailed(error: unknown): void {
    console.error(`[page-index] ${basename(this.path)} could not be written:`, error)
    // Said once: what is not written is gone at the quit.
    if (!this.failureSaid) reportPersistenceNotice({ kind: 'save-failed', file: basename(this.path), reason: String((error as Error).message ?? error) })
    this.failureSaid = true
  }

  /**
   * Writes the index now when it changed, holding the process until it is on the disk (the quit); answers whether the disk is up to date. A failed
   * write, here or from the timer, is logged and tried again at the next change.
   */
  flush(): boolean {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    if (this.version === this.onDisk || this.pages === null) return true
    try {
      writeFileAtomic(this.path, JSON.stringify(this.pages))
      this.onDisk = this.version
      return true
    } catch (error) {
      this.writeFailed(error)
      return false
    }
  }

  /** Forgets everything, in memory and on the disk. Answers whether the file is gone. */
  erase(): boolean {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    this.pages = []
    // A write in flight is of an older count: it is not put in place.
    this.onDisk = this.version
    let gone = true
    try {
      rmSync(this.path, { force: true })
    } catch (error) {
      console.error(`[page-index] ${basename(this.path)} could not be removed:`, error)
      gone = false
    }
    return removeSideFiles(this.path) && gone
  }
}

/**
 * Removes the index of private windows from the copies of the profile made before an update (profile-copy.ts). Only that file, only in a folder
 * that holds the marker of a copy or has the strict name of an unfinished one (interrupted before its marker, which is written last), and through no
 * link: anything else in the copies folder is the user's.
 */
function erasePrivateIndexCopies(copiesDir: string): void {
  try {
    if (!lstatSync(copiesDir).isDirectory()) return
    for (const copy of readdirSync(copiesDir)) {
      const folder = join(copiesDir, copy)
      try {
        if (!lstatSync(folder).isDirectory()) continue
        if (!isPartialCopyName(copy) && !lstatSync(join(folder, PROFILE_COPY_MARKER)).isFile()) continue
        for (const name of readdirSync(folder)) if (isPrivatePageIndex(name)) rmSync(join(folder, name), { force: true })
      } catch (error) {
        // No marker: not a folder of ours.
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error(`[page-index] the private index could not be removed from the copy ${copy}:`, error)
      }
    }
  } catch (error) {
    // No copy was ever made: nothing to say.
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error(`[page-index] cannot list the copies of the profile in ${copiesDir}:`, error)
  }
}

export class PageIndexBook {
  private readonly indexes = new Map<string, ProfileIndex>()

  constructor(private readonly dir: string) {
    // Versions 1.1.6 to 1.1.21 wrote the text of pages read in private windows: what they left goes at launch, whatever the setting says.
    // No new profile takes this id (`takenProfileIds`), but an older or imported one may have it (private-window.ts): its index goes too, and
    // is built again as its pages are read.
    new ProfileIndex(join(dir, pageIndexFileName(PRIVATE_PROFILE_ID))).erase()
    erasePrivateIndexCopies(copiesDirBeside(dir, PROFILE_COPIES_DIR))
  }

  of(profileId: string): ProfileIndex {
    const id = isProfileId(profileId) ? profileId : DEFAULT_HISTORY_PROFILE
    let index = this.indexes.get(id)
    if (!index) this.indexes.set(id, (index = new ProfileIndex(join(this.dir, pageIndexFileName(id)))))
    return index
  }

  /** Forgets the index of one profile (its history was erased). */
  erase(profileId: string): boolean {
    return this.of(profileId).erase()
  }

  /** Forgets every index, those only on the disk included (the setting went off, or « Effacer l’index » was chosen). Answers whether nothing is left. */
  eraseAll(): boolean {
    let all = true
    for (const index of this.indexes.values()) if (!index.erase()) all = false
    try {
      for (const name of readdirSync(this.dir)) {
        if (!isIndexFile(name)) continue
        try {
          rmSync(join(this.dir, name), { force: true })
        } catch (error) {
          console.error(`[page-index] ${name} could not be removed:`, error)
          all = false
        }
      }
    } catch (error) {
      console.error(`[page-index] cannot list ${this.dir}:`, error)
      all = false
    }
    return all
  }

  /** The ids of the profiles that have an index, in memory or on the disk. */
  private ids(): string[] {
    const ids = new Set(this.indexes.keys())
    try {
      for (const name of readdirSync(this.dir)) {
        const id = name.startsWith('page-index') ? profileOfHistoryFile(name.replace(/^page-index/, 'history')) : null
        if (id !== null) ids.add(id)
      }
    } catch (error) {
      console.error(`[page-index] cannot list ${this.dir}:`, error)
    }
    return [...ids]
  }

  /** The pages kept and the room taken, all profiles together. */
  stats(): { pages: number; bytes: number } {
    let pages = 0
    let bytes = 0
    for (const id of this.ids()) {
      const one = this.of(id).stats()
      pages += one.pages
      bytes += one.bytes
    }
    return { pages, bytes }
  }

  /** Forgets, in every profile, the pages of the sites and spaces left out. */
  removeExcluded(rules: IndexExclusions): void {
    for (const id of this.ids()) this.of(id).removeExcluded(rules)
  }

  flush(): boolean {
    let all = true
    for (const index of this.indexes.values()) if (!index.flush()) all = false
    return all
  }
}

interface IndexSettings {
  pageContentIndex: boolean
  pageIndexExcludedHosts: readonly string[]
  pageIndexOffSpaces: readonly string[]
}

/**
 * Erases every index as soon as the setting goes off (and only then: not at launch, where a state that could not be read starts from the defaults and
 * must not take the index with it), and the pages of a site or a space as soon as it is left out. Answers how to stop listening.
 */
export function followIndexSettings(
  store: { get(): { settings: IndexSettings }; subscribe(listener: (state: { settings: IndexSettings }) => void): () => void },
  book: Pick<PageIndexBook, 'eraseAll' | 'removeExcluded'>
): () => void {
  let before = store.get().settings
  return store.subscribe((state) => {
    const now = state.settings
    if (before.pageContentIndex && !now.pageContentIndex) book.eraseAll()
    else if (before.pageIndexExcludedHosts !== now.pageIndexExcludedHosts || before.pageIndexOffSpaces !== now.pageIndexOffSpaces) {
      // Only what is newly left out costs a reading of the indexes: taking a site off the list removes nothing.
      const added = (next: readonly string[], was: readonly string[]): boolean => next.some((one) => !was.includes(one))
      if (added(now.pageIndexExcludedHosts, before.pageIndexExcludedHosts) || added(now.pageIndexOffSpaces, before.pageIndexOffSpaces)) {
        book.removeExcluded({ hosts: now.pageIndexExcludedHosts, spaces: now.pageIndexOffSpaces })
      }
    }
    before = now
  })
}

let current: PageIndexBook | null = null

/** The book of this run (set at startup); null before it, and in a window that keeps none. */
export const getPageIndex = (): PageIndexBook | null => current
export function setPageIndex(book: PageIndexBook | null): void {
  current = book
}
