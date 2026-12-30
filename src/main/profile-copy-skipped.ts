// The copy of the profile made before an update can be skipped (too large, no room): the run that skips it quits at once, so the reason is noted
// on the disk and said by the next launch.

import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { replaceFileDurably } from './durable-write'
import { reportPersistenceNotice } from './persistence-notices'

const NAME = 'profile-copy-skipped.txt'

export function noteSkippedCopy(dataDir: string, reason: string): void {
  try {
    replaceFileDurably(join(dataDir, NAME), reason.slice(0, 500))
  } catch (error) {
    console.warn('[update] the skipped copy of the profile could not be noted:', error)
  }
}

export function tellSkippedCopy(dataDir: string): void {
  const path = join(dataDir, NAME)
  let reason: string
  try {
    reason = readFileSync(path, 'utf8').slice(0, 500)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('[update] the note of the skipped copy cannot be read:', error)
    return
  }
  reportPersistenceNotice({ kind: 'update-copy-skipped', reason })
  try {
    rmSync(path, { force: true })
  } catch (error) {
    console.warn('[update] the note of the skipped copy stays:', error)
  }
}
