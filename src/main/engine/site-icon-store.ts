// The copies of the icons of sites on the disk (site-icons.ts), so that an icon already received is not asked of its site again at each launch: a site
// would learn from it that Lucium just started, for a tab that was not even opened. One folder per profile, in the storage folder of its session, erased
// with its data; one file per icon, named by the SHA-256 of the address: a line that says what the picture is, then its bytes.
// No Electron here: the engine hands the folder in, so the rules are tested against real files.

import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { FAVICON_FILE_MAX } from '@shared/favicon'
import { isRecord } from '@shared/record'
import { renameOverAsync, writeDurableFileAsync } from '../durable-write'

/** The name of the folder, in the storage folder of the session. */
export const SITE_ICONS_FOLDER = 'Site Icons'

/** A picture as it was kept. */
export interface SavedIcon {
  address: string
  /** The host of the page that showed it: an erasure of that site takes it, wherever the picture came from. */
  pageHost: string
  savedAt: number
  bytes: Uint8Array
}

export interface SiteIconStoreLimits {
  files: number
  bytes: number
  /** An icon nothing shows any more goes after this long: a closed tab leaves no name of its site behind. */
  unusedMs: number
}
export const SITE_ICON_STORE_LIMITS: SiteIconStoreLimits = { files: 2000, bytes: 64 * 1024 * 1024, unusedMs: 7 * 86_400_000 }

/** Files written between two passes over the folder. */
const WRITES_PER_SWEEP = 100
const HEADER_MAX = 8192
const FILE_NAME = /^[0-9a-f]{64}\.icon$/
const fileName = (address: string): string => `${createHash('sha256').update(address).digest('hex')}.icon`
const codeOf = (error: unknown): string => (error as NodeJS.ErrnoException | null)?.code ?? (error instanceof Error ? error.name : 'Error')
const isGone = (error: unknown): boolean => codeOf(error) === 'ENOENT'

function parse(file: Buffer): SavedIcon | null {
  const end = file.indexOf(10)
  if (end < 0 || end > HEADER_MAX) return null
  let head: unknown
  try {
    head = JSON.parse(file.toString('utf8', 0, end))
  } catch {
    return null
  }
  if (!isRecord(head) || head['version'] !== 1) return null
  const { address, pageHost, savedAt } = head
  if (typeof address !== 'string' || typeof pageHost !== 'string' || typeof savedAt !== 'number') return null
  return { address, pageHost, savedAt, bytes: file.subarray(end + 1) }
}

export class SiteIconStore {
  /** Writes and erasures one after the other: a copy still being written never survives the erasure asked after it. */
  private tail: Promise<void> = Promise.resolve()
  private readonly writes = new Map<string, number>()
  private readonly limits: SiteIconStoreLimits

  /**
   * `storageOf` gives the storage folder of the session of a profile, null for one that lives in memory. `shown` says whether the state still shows
   * an icon. A line given to `warn` never names an address.
   */
  constructor(
    private readonly deps: { storageOf(profileId: string): string | null; shown(address: string): boolean; warn(line: string): void; now?(): number; limits?: Partial<SiteIconStoreLimits> }
  ) {
    this.limits = { ...SITE_ICON_STORE_LIMITS, ...deps.limits }
  }

  private folderOf(profileId: string): string | null {
    const storage = this.deps.storageOf(profileId)
    return storage ? join(storage, SITE_ICONS_FOLDER) : null
  }

  /** The copy of an icon, or null: none was kept, or the file is not one this module wrote (it is then downloaded again and replaced). */
  async read(profileId: string, address: string): Promise<SavedIcon | null> {
    try {
      const folder = this.folderOf(profileId)
      if (folder === null) return null
      const path = join(folder, fileName(address))
      if ((await stat(path)).size > HEADER_MAX + FAVICON_FILE_MAX) throw new Error('too big')
      const saved = parse(await readFile(path))
      if (saved?.address !== address) throw new Error('not an icon file')
      return saved
    } catch (error) {
      if (!isGone(error)) this.deps.warn(`[icons] a copy of an icon on the disk cannot be read, so it is not used (${codeOf(error)})`)
      return null
    }
  }

  /** Keeps a copy. A failure is said in the log and costs one request at the next launch. */
  write(profileId: string, icon: SavedIcon): Promise<void> {
    return this.queue(async () => {
      try {
        const folder = this.folderOf(profileId)
        if (folder === null) return
        await mkdir(folder, { recursive: true, mode: 0o700 })
        await this.put(join(folder, fileName(icon.address)), icon)
        const written = this.writes.get(profileId) ?? 0
        this.writes.set(profileId, written + 1)
        if (written % WRITES_PER_SWEEP === 0) await this.sweep(folder)
      } catch (error) {
        this.deps.warn(`[icons] a copy of an icon could not be written on the disk (${codeOf(error)})`)
      }
    })
  }

  /**
   * Erases the copies of a profile: all of them, or those whose page or address is on a host that `goes`. Rejects when one is still there, so that
   * nobody says "erased" for a copy that stayed.
   */
  erase(profileId: string, goes?: (host: string) => boolean): Promise<void> {
    return this.queue(async () => {
      const folder = this.folderOf(profileId)
      if (folder === null) return
      if (!goes) return rm(folder, { recursive: true, force: true })
      for (const name of await this.list(folder)) {
        const saved = FILE_NAME.test(name) ? parse(await readFile(join(folder, name))) : null
        // What cannot be told to be of another site goes.
        const hosts = saved && URL.canParse(saved.address) ? [saved.pageHost, new URL(saved.address).host] : null
        if (hosts === null || hosts.some(goes)) await rm(join(folder, name), { force: true, recursive: true })
      }
    })
  }

  /**
   * Erases every copy of a profile but those `keptUnder` gives a page host for, rewritten when it is not the one they had; what cannot be read
   * as a copy goes. Rejects like `erase`.
   */
  keepOnly(profileId: string, keptUnder: (saved: SavedIcon) => string | null): Promise<void> {
    return this.queue(async () => {
      const folder = this.folderOf(profileId)
      if (folder === null) return
      for (const name of await this.list(folder)) {
        const saved = FILE_NAME.test(name) ? parse(await readFile(join(folder, name))) : null
        const pageHost = saved && keptUnder(saved)
        if (!saved || pageHost === null) await rm(join(folder, name), { force: true, recursive: true })
        else if (pageHost !== saved.pageHost) await this.put(join(folder, name), { ...saved, pageHost })
      }
    })
  }

  private async put(path: string, icon: SavedIcon): Promise<void> {
    const head = JSON.stringify({ version: 1, address: icon.address, pageHost: icon.pageHost, savedAt: icon.savedAt })
    await writeDurableFileAsync(`${path}.tmp`, Buffer.concat([Buffer.from(`${head}\n`, 'utf8'), icon.bytes]))
    await renameOverAsync(`${path}.tmp`, path, () => true)
  }

  /** What nothing shows any more goes once it is old, then the oldest ones past the limits. */
  private async sweep(folder: string): Promise<void> {
    const now = (this.deps.now ?? Date.now)()
    const kept: Array<{ path: string; savedAt: number; size: number }> = []
    for (const name of await this.list(folder)) {
      const path = join(folder, name)
      const file = FILE_NAME.test(name) ? await readFile(path) : null
      const saved = file && parse(file)
      if (!file || !saved || (now - saved.savedAt > this.limits.unusedMs && !this.deps.shown(saved.address))) await rm(path, { force: true, recursive: true })
      else kept.push({ path, savedAt: saved.savedAt, size: file.length })
    }
    kept.sort((a, b) => b.savedAt - a.savedAt)
    let bytes = 0
    for (const [index, entry] of kept.entries()) {
      bytes += entry.size
      if (index >= this.limits.files || bytes > this.limits.bytes) await rm(entry.path, { force: true })
    }
  }

  private async list(folder: string): Promise<string[]> {
    try {
      return await readdir(folder)
    } catch (error) {
      if (isGone(error)) return []
      throw error
    }
  }

  private queue(work: () => Promise<void>): Promise<void> {
    const done = this.tail.then(work)
    // The failure is the caller's; the next in line runs all the same.
    this.tail = done.catch(() => undefined)
    return done
  }
}
