// Where a download is saved. The name is free on disk, and also not promised to another download that has not written its file yet:
// two downloads of the same name that run together would otherwise pick the same path and write over each other.

import { basename, dirname, extname, join } from 'node:path'
import { FILE_NAME_MAX_BYTES, suggestedFileName } from '@shared/file-names'
import type { PlatformId } from '@shared/platform'

/** The paths promised to downloads in progress, released when they end. */
export class ReservedPaths {
  private readonly held = new Set<string>()

  /** `caseInsensitive` is a fact of the system (PlatformFacts.caseInsensitivePaths): `Report.pdf` and `report.pdf` are then one file. */
  constructor(private readonly caseInsensitive = true) {}

  /** The key a path is kept under. */
  private keyOf(path: string): string {
    return this.caseInsensitive ? path.toLowerCase() : path
  }

  has(path: string): boolean {
    return this.held.has(this.keyOf(path))
  }

  reserve(path: string): void {
    this.held.add(this.keyOf(path))
  }

  release(path: string): void {
    this.held.delete(this.keyOf(path))
  }

  get size(): number {
    return this.held.size
  }
}

/**
 * The name of a download, shortened when the disk would refuse it (255 bytes on ext4 and APFS: the download ends as "interrupted"). Only a name
 * that is too long is touched, and the folder an extension asked for stays. Windows counts a name otherwise and is left as it is.
 */
export function boundedDownloadName(filename: string, platform: PlatformId): string {
  const name = basename(filename)
  if (platform === 'win32' || Buffer.byteLength(name) <= FILE_NAME_MAX_BYTES) return filename
  return filename.slice(0, filename.length - name.length) + suggestedFileName(name)
}

/** `report.pdf` → `report (1).pdf` (then `(2)`…) when the name is on disk or already promised to a download in progress. */
export function uniquePath(dir: string, filename: string, reserved: Pick<ReservedPaths, 'has'>, exists: (path: string) => boolean): string {
  // A tarball keeps its two extensions together: `backup.tar.gz` becomes `backup (1).tar.gz`, not `backup.tar (1).gz` (which no tool would unpack).
  const name = basename(filename)
  const last = extname(name)
  const ext = last !== '' && /.\.tar$/i.test(name.slice(0, name.length - last.length)) ? name.slice(name.length - last.length - 4) : last
  const stem = name.slice(0, name.length - ext.length)
  // An extension may ask for a folder inside the downloads folder ("sub/file.bin"): the number goes in the name, not in the folder.
  const folder = join(dir, dirname(filename))
  const taken = (path: string): boolean => reserved.has(path) || exists(path)
  let candidate = join(dir, filename)
  for (let n = 1; taken(candidate); n++) candidate = join(folder, `${stem} (${n})${ext}`)
  return candidate
}
