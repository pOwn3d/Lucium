// A dated copy of the profile, made before an update is installed (shared/profile-copy.ts for the names and the limits). Only node:fs here, so
// that every guard is tested against real files. What it must never do: replace or delete the profile, follow a link, write outside the copies
// folder, go over the size limit or the free space, leave a half copy that looks complete, or stop the update. A file the system refuses to read (Windows
// holds some open while Lucium runs) is left out, listed in the marker and said in the log: the rest is copied.

import { constants } from 'node:fs'
import { chmod, copyFile, lstat, mkdir, readFile, readdir, rename, rm, statfs, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve, sep } from 'node:path'
import {
  PROFILE_COPIES_KEPT,
  PROFILE_COPY_MARKER,
  PROFILE_COPY_BYTES_MAX,
  PROFILE_COPY_PARTIAL,
  copiesToPurge,
  copyFolderName,
  isCopyName,
  isLeftOut,
  isPartialCopyName,
  lacksProfileFiles,
  markerText
} from '@shared/profile-copy'

export type ProfileCopyOutcome = { kind: 'copied'; folder: string; bytes: number; missing: readonly string[] } | { kind: 'skipped'; reason: string }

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
  /** Copies one file, never over another; the real one is `copyFile`. */
  copyFile?: (from: string, to: string) => Promise<void>
  /** The names in a folder; the real one is `readdir`. */
  list?: (folder: string) => Promise<string[]>
  log?: (line: string) => void
}

const words = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const inside = (parent: string, child: string): boolean => {
  const a = resolve(parent)
  const b = resolve(child)
  return b === a || b.startsWith(a + sep)
}

const codeOf = (error: unknown): string => (error as NodeJS.ErrnoException).code ?? ''

/** What a system answers for a file it will not let be read now (held open, locked, no right). Anything else (disk full, I/O error) stops the copy. */
const REFUSED = new Set(['EBUSY', 'EPERM', 'EACCES', 'UNKNOWN'])

interface Walk {
  list: (folder: string) => Promise<string[]>
  /** A path of the profile (relative, `/` between the parts) that could not be read. */
  refused: (path: string) => void
  /** A plain file to take; `path` is relative too. */
  file: (path: string, size: number) => Promise<void>
  folder: (path: string) => Promise<void>
  /** Asked before each entry: true ends the walk. */
  enough?: () => boolean
}

/**
 * Goes through what would be copied. A link (a junction of Windows too: `lstat` calls both a link), a socket and the folders Chromium rebuilds are
 * passed over; a file that has gone meanwhile is no longer part of the profile.
 */
async function walk(root: string, visit: Walk, path = ''): Promise<void> {
  let names: string[]
  try {
    names = await visit.list(join(root, path))
  } catch (error) {
    // The profile itself must be readable: only what is inside it may be left out.
    if (path !== '' && codeOf(error) === 'ENOENT') return
    if (path === '' || !REFUSED.has(codeOf(error))) throw error
    return visit.refused(path)
  }
  for (const name of names) {
    if (visit.enough?.()) return
    if (isLeftOut(name)) continue
    const child = path === '' ? name : `${path}/${name}`
    let found
    try {
      found = await lstat(join(root, child))
    } catch (error) {
      if (codeOf(error) === 'ENOENT') continue
      if (!REFUSED.has(codeOf(error))) throw error
      visit.refused(child)
      continue
    }
    if (found.isDirectory()) {
      await visit.folder(child)
      await walk(root, visit, child)
    } else if (found.isFile()) await visit.file(child, found.size)
  }
}

/** The bytes of what would be copied; stops as soon as the limit is passed. */
async function measure(dir: string, limit: number, list: Walk['list']): Promise<number> {
  let total = 0
  // What cannot be read is told by the copy that follows, which meets it again.
  await walk(dir, { list, refused: () => {}, folder: async () => {}, file: async (_path, size) => void (total += size), enough: () => total > limit })
  return total
}

/** Copies the profile into `to` (made here); answers how many files were taken and the paths the system refused. */
async function copyTree(from: string, to: string, list: Walk['list'], copy: (from: string, to: string) => Promise<void>): Promise<{ files: number; missing: string[] }> {
  let files = 0
  const missing: string[] = []
  await mkdir(to, { mode: 0o700 })
  await walk(from, {
    list,
    refused: (path) => void missing.push(path),
    folder: async (path) => void (await mkdir(join(to, path), { mode: 0o700 })),
    file: async (path) => {
      const source = join(from, path)
      try {
        await copy(source, join(to, path))
        files++
      } catch (error) {
        const gone = codeOf(error) === 'ENOENT' && (await lstat(source).then(() => false, (again: unknown) => codeOf(again) === 'ENOENT'))
        if (!gone && !REFUSED.has(codeOf(error))) throw error
        // A file cut short by the refusal must not pass for a copy of it.
        await rm(join(to, path), { force: true })
        if (!gone) missing.push(path)
      }
    }
  })
  return { files, missing }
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
  // Only the folders Lucium made count toward what is kept: one that merely has the name of a copy (made by hand) holds no marker, takes no place and is never removed.
  const ours: string[] = []
  const lacking = new Set<string>()
  for (const name of names.filter(isCopyName)) {
    try {
      if (!(await lstat(join(copiesDir, name))).isDirectory() || !(await lstat(join(copiesDir, name, PROFILE_COPY_MARKER))).isFile()) continue
      if (lacksProfileFiles(await readFile(join(copiesDir, name, PROFILE_COPY_MARKER), 'utf8'))) lacking.add(name)
      ours.push(name)
    } catch (error) {
      if (codeOf(error) !== 'ENOENT') log(`[profile-copy] cannot look at the copy ${join(copiesDir, name)}, which is left there: ${words(error)}`)
    }
  }
  // The copy just made is never purged, whatever its date says (a clock set back would sort it oldest). An unfinished copy (a quit in the middle of the
  // copy: the marker is written last) has the strict name and is removed without a marker, or it would stay for ever.
  const doomed = [...copiesToPurge(ours, keep, lacking), ...names.filter(isPartialCopyName)].filter((name) => name !== fresh)
  for (const name of doomed) {
    const path = join(copiesDir, name)
    try {
      const found = await lstat(path)
      // A link or a file under the name of a copy is not ours to remove.
      if (!found.isDirectory()) continue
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
    const list = deps.list ?? ((folder: string) => readdir(folder))
    const bytes = await measure(dataDir, maxBytes, list)
    if (bytes > maxBytes) return skipped(`the profile is larger than ${maxBytes} bytes`)
    await prepareCopiesDir(copiesDir)
    const free = await (deps.freeBytes ?? realFree)(copiesDir)
    if (free < bytes * 2) return skipped(`the volume has ${free} bytes free, less than twice the ${bytes} bytes to copy`)
    const name = copyFolderName((deps.now ?? (() => new Date()))(), deps.version)
    const final = join(copiesDir, name)
    if (await lstat(final).then(() => true, () => false)) return skipped(`${name} already exists`)
    const partial = final + PROFILE_COPY_PARTIAL
    await rm(partial, { recursive: true, force: true })
    let missing: string[]
    try {
      const taken = await copyTree(dataDir, partial, list, deps.copyFile ?? ((from, to) => copyFile(from, to, constants.COPYFILE_EXCL)))
      missing = taken.missing
      if (taken.files === 0 && missing.length > 0) throw new Error(`none of the files could be read (${missing.length} refused)`)
      await writeFile(join(partial, PROFILE_COPY_MARKER), markerText(missing, basename(resolve(dataDir))), { mode: 0o600 })
      await chmod(partial, 0o700)
      await rename(partial, final)
    } catch (error) {
      await rm(partial, { recursive: true, force: true }).catch((cleanup: unknown) => log(`[profile-copy] cannot remove the unfinished copy ${partial}: ${words(cleanup)}`))
      throw error
    }
    await purge(copiesDir, deps.keep ?? PROFILE_COPIES_KEPT, name, log)
    // The paths of the refused files may name sites: they stay in the marker, inside the copy, and the log only counts them.
    const lacks = missing.length === 0 ? '' : `; ${missing.length} could not be read and are not in it, listed in its ${PROFILE_COPY_MARKER} file`
    log(`[profile-copy] profile copied to ${final} (${bytes} bytes)${lacks}`)
    return { kind: 'copied', folder: final, bytes, missing }
  } catch (error) {
    return skipped(words(error))
  }
}

/** Beside the profile: `<appData>/lucium-profile-backups`. */
export const copiesDirBeside = (dataDir: string, folderName: string): string => join(dirname(resolve(dataDir)), folderName)
