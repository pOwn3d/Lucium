// A dated copy of the profile, made before an update is installed (shared/profile-copy.ts for the names and the limits). Only node:fs here, so
// that every guard is tested against real files. What it must never do: replace or delete the profile, follow a link, write outside the copies
// folder, go over the size limit or the free space, leave a half copy that looks complete, or stop the update.

import { chmod, cp, lstat, mkdir, readdir, rename, rm, statfs, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import {
  PROFILE_COPIES_KEPT,
  PROFILE_COPY_MARKER,
  PROFILE_COPY_BYTES_MAX,
  PROFILE_COPY_PARTIAL,
  copiesToPurge,
  copyFolderName,
  isLeftOut,
  isPartialCopyName
} from '@shared/profile-copy'

export type ProfileCopyOutcome = { kind: 'copied'; folder: string; bytes: number } | { kind: 'skipped'; reason: string }

export interface ProfileCopyDeps {
  /** The profile, as the application opens it (`userData`). Read only. */
  dataDir: string
  /** The folder that holds the copies: beside the profile, never inside it. */
  copiesDir: string
  version: string
  now?: () => Date
  /** The bytes free on the volume of the copies folder; the real one is `statfs`. */
  freeBytes?: (path: string) => Promise<number>
  maxBytes?: number
  keep?: number
  log?: (line: string) => void
}

const words = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const inside = (parent: string, child: string): boolean => {
  const a = resolve(parent)
  const b = resolve(child)
  return b === a || b.startsWith(a + sep)
}

/** The bytes of what would be copied; stops as soon as the limit is passed. A link, a socket and the folders Chromium rebuilds do not count. */
async function measure(dir: string, limit: number): Promise<number> {
  let total = 0
  const walk = async (folder: string): Promise<void> => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (total > limit) return
      if (isLeftOut(entry.name) || entry.isSymbolicLink()) continue
      const path = join(folder, entry.name)
      if (entry.isDirectory()) await walk(path)
      else if (entry.isFile()) total += (await lstat(path)).size
    }
  }
  await walk(dir)
  return total
}

const realFree = async (path: string): Promise<number> => {
  const stats = await statfs(path)
  return stats.bavail * stats.bsize
}

/** The copies folder: made owner-only when new, and refused when it is a link (a link would send the copies elsewhere). */
async function prepareCopiesDir(copiesDir: string): Promise<void> {
  const found = await lstat(copiesDir).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  })
  if (found === null) {
    await mkdir(copiesDir, { recursive: true, mode: 0o700 })
    return
  }
  if (!found.isDirectory()) throw new Error(`${copiesDir} is not a plain folder`)
  // A folder made by hand with looser modes would list the names of the copies: it is brought back to owner-only when it is the user's own.
  if (typeof process.getuid === 'function' && found.uid === process.getuid() && (found.mode & 0o077) !== 0) await chmod(copiesDir, 0o700)
}

/** Removes the oldest copies and any unfinished one: only names of the copy pattern, only plain folders, only inside the copies folder. */
async function purge(copiesDir: string, keep: number, fresh: string, log: (line: string) => void): Promise<void> {
  const names = await readdir(copiesDir)
  // The copy just made is never purged, whatever its date says (a clock set back would sort it oldest).
  const doomed = [...copiesToPurge(names, keep), ...names.filter(isPartialCopyName)].filter((name) => name !== fresh)
  for (const name of doomed) {
    const path = join(copiesDir, name)
    try {
      const found = await lstat(path)
      // A link or a file under the name of a copy is not ours to remove.
      if (!found.isDirectory()) continue
      // A folder that merely has the name of a copy (made by hand) is not ours: only one that holds the marker is removed. An unfinished copy (a quit in
      // the middle of the copy: the marker is written once the copy is whole) has the strict name and is removed without it, or it would stay for ever.
      if (!isPartialCopyName(name) && !(await lstat(join(path, PROFILE_COPY_MARKER)).then((marker) => marker.isFile(), () => false))) continue
      await rm(path, { recursive: true })
    } catch (error) {
      log(`[profile-copy] cannot remove the old copy ${path}: ${words(error)}`)
    }
  }
}

/** Never rejects: a copy that cannot be made is told in the outcome and the log, and the update goes on. */
export async function copyProfile(deps: ProfileCopyDeps): Promise<ProfileCopyOutcome> {
  const log = deps.log ?? ((line: string) => console.warn(line))
  const skipped = (reason: string): ProfileCopyOutcome => {
    log(`[profile-copy] no copy made: ${reason}`)
    return { kind: 'skipped', reason }
  }
  const { dataDir, copiesDir } = deps
  const maxBytes = deps.maxBytes ?? PROFILE_COPY_BYTES_MAX
  try {
    if (inside(dataDir, copiesDir) || inside(copiesDir, dataDir)) return skipped('the copies folder and the profile contain one another')
    const source = await lstat(dataDir).catch((error: unknown) => {
      log(`[profile-copy] cannot look at the profile folder: ${words(error)}`)
      return null
    })
    if (source === null || !source.isDirectory()) return skipped('the profile folder is not there')
    const bytes = await measure(dataDir, maxBytes)
    if (bytes > maxBytes) return skipped(`the profile is larger than ${maxBytes} bytes`)
    await prepareCopiesDir(copiesDir)
    const free = await (deps.freeBytes ?? realFree)(copiesDir)
    if (free < bytes * 2) return skipped(`the volume has ${free} bytes free, less than twice the ${bytes} bytes to copy`)
    const name = copyFolderName((deps.now ?? (() => new Date()))(), deps.version)
    const final = join(copiesDir, name)
    if (await lstat(final).then(() => true, () => false)) return skipped(`${name} already exists`)
    const partial = final + PROFILE_COPY_PARTIAL
    await rm(partial, { recursive: true, force: true })
    try {
      await cp(dataDir, partial, {
        recursive: true,
        errorOnExist: true,
        force: false,
        verbatimSymlinks: true,
        filter: async (from) => {
          if (from === dataDir) return true
          if (isLeftOut(from.slice(from.lastIndexOf(sep) + 1))) return false
          const found = await lstat(from)
          return found.isDirectory() || found.isFile()
        }
      })
      await writeFile(join(partial, PROFILE_COPY_MARKER), 'Lucium profile copy: made before an update; removed by Lucium when older.\n', { mode: 0o600 })
      await chmod(partial, 0o700)
      await rename(partial, final)
    } catch (error) {
      await rm(partial, { recursive: true, force: true }).catch((cleanup: unknown) => log(`[profile-copy] cannot remove the unfinished copy ${partial}: ${words(cleanup)}`))
      throw error
    }
    await purge(copiesDir, deps.keep ?? PROFILE_COPIES_KEPT, name, log)
    log(`[profile-copy] profile copied to ${final} (${bytes} bytes)`)
    return { kind: 'copied', folder: final, bytes }
  } catch (error) {
    return skipped(words(error))
  }
}

/** Beside the profile: `<appData>/lucium-profile-backups`. */
export const copiesDirBeside = (dataDir: string, folderName: string): string => join(dirname(resolve(dataDir)), folderName)
