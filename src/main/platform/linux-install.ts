// What this running copy is installed as on Linux (shared/linux-install.ts has the rules). The one place the real environment, the real executable and the mark of
// the package are read; everything that decides from it takes the answer as an argument, so that a test plays an AppImage or a package on any machine.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { linuxInstallOf, type LinuxInstall } from '@shared/linux-install'

/** The mark already read, by executable: it never changes while the application runs, and the snapshots of the windows ask often. */
const marks = new Map<string, string | null>()

/** The content of `resources/package-format` beside the executable (the .rpm carries it, electron-builder.yml): `''` without one, null when it cannot be read. */
function packageMark(execPath: string): string | null {
  const known = marks.get(execPath)
  if (known !== undefined) return known
  const file = join(dirname(execPath), 'resources', 'package-format')
  let mark: string | null
  try {
    mark = readFileSync(file, 'utf8')
  } catch (error) {
    const code = (error as { code?: unknown }).code
    if (code === 'ENOENT' || code === 'ENOTDIR') mark = ''
    else {
      console.error(`[update] the mark of the package could not be read (${file}): this copy reads no update address`, error)
      mark = null
    }
  }
  marks.set(execPath, mark)
  return mark
}

/** What this copy is, from `APPIMAGE`, the executable and the mark of its package: nothing off Linux. */
export function currentLinuxInstall(): LinuxInstall {
  return process.platform === 'linux' ? linuxInstallOf(process.env, process.execPath, packageMark(process.execPath)) : { packaging: null }
}
