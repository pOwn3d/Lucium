// What « Effacer l'historique », « Tout effacer », « Nouvelle identité » and the deletion of a profile must also reach: the copies Lucium keeps aside.
// The copies of the whole profile made before an update (profile-copy.ts) hold history, page index, cookies and storage in too many files to edit
// one by one: they are removed whole. The copies of the state file (persist.ts) are edited. One that cannot be read cannot be cleaned: it goes with
// whole profiles, and stays (said to the person) when only a history is erased, since it may be the only way back to a lost session.
// The automatic copies of the session are edited by their own service (shell/backups.ts). Only node:fs here, so that every rule is tested on real files.

import { lstatSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { PROFILE_COPY_MARKER, isCopyName, isPartialCopyName, markerSource } from '@shared/profile-copy'
import { stateCopyAfterErasing, type StateErasure } from '@shared/session-backups'
import { DATA_FILE_MAX_BYTES, readTextBounded, sideFiles, writeFileAtomic, type SideKind } from './persist'

export interface KeptCopiesPlace {
  dataDir: string
  /** The folder of the copies of the profile, beside `dataDir`. */
  copiesDir: string
  statePath: string
  /**
   * Whether a copy that does not name its data folder is this one's. False when the data folder was given on the command line: it may sit beside
   * the folder of the installed application, whose copies must stay.
   */
  ownsUnnamed: boolean
}

const STATE_SIDE_KINDS: readonly SideKind[] = ['corrupt', 'future', 'avant-restauration', 'version-change', 'daily']

const gone = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT'

/** Removes the copies of this profile made before an update. Answers whether none is left. Never throws. */
export function removeProfileCopies(place: KeptCopiesPlace): boolean {
  const { copiesDir } = place
  const mine = basename(resolve(place.dataDir))
  let all = true
  let names: string[]
  try {
    // A link is not the folder Lucium made: nothing was copied through it.
    if (!lstatSync(copiesDir).isDirectory()) return true
    names = readdirSync(copiesDir)
  } catch (error) {
    if (gone(error)) return true
    console.error(`[kept-copies] cannot list the copies of the profile in ${copiesDir}:`, error)
    return false
  }
  for (const name of names) {
    const partial = isPartialCopyName(name)
    if (!partial && !isCopyName(name)) continue
    const folder = join(copiesDir, name)
    try {
      if (!lstatSync(folder).isDirectory()) continue
      // An unfinished copy has no marker yet (it is written last); a complete folder without one was made by hand.
      let source: string | null = null
      if (!partial) {
        const marker = join(folder, PROFILE_COPY_MARKER)
        if (!lstatSync(marker).isFile()) continue
        source = markerSource(readFileSync(marker, 'utf8'))
      }
      if (source === null ? !place.ownsUnnamed : source !== mine) continue
      rmSync(folder, { recursive: true })
    } catch (error) {
      if (gone(error)) continue
      all = false
      console.error(`[kept-copies] cannot remove the copy of the profile ${folder}:`, error)
    }
  }
  return all
}

/**
 * Cleans the copies of the state file kept beside it. Answers false when one could not be edited or removed. An unreadable copy that a history
 * erasure keeps is told through `onUnreadableKept`, not counted as a failure. Never throws.
 */
export function cleanStateCopies(statePath: string, erasure: StateErasure, currentSpaces: ReadonlySet<string>, onUnreadableKept?: () => void): boolean {
  let all = true
  for (const kind of STATE_SIDE_KINDS) {
    let files: string[]
    try {
      files = sideFiles(statePath, kind)
    } catch (error) {
      if (gone(error)) continue
      console.error(`[kept-copies] cannot list the ${kind} copies of the state:`, error)
      all = false
      continue
    }
    for (const file of files) {
      try {
        const outcome = stateCopyAfterErasing(readTextBounded(file, DATA_FILE_MAX_BYTES), erasure, currentSpaces)
        if (outcome.kind === 'changed') writeFileAtomic(file, outcome.text)
        else if (outcome.kind === 'left' && erasure.kind !== 'profiles') {
          console.warn(`[kept-copies] the copy ${basename(file)} cannot be cleaned (${outcome.why}): it is kept`)
          onUnreadableKept?.()
        } else if (outcome.kind === 'left') {
          console.warn(`[kept-copies] the copy ${basename(file)} cannot be cleaned (${outcome.why}): it is removed`)
          rmSync(file, { force: true })
        }
      } catch (error) {
        all = false
        console.error(`[kept-copies] the copy ${basename(file)} could not be cleaned:`, error)
      }
    }
  }
  return all
}

export class KeptCopies {
  constructor(private readonly place: KeptCopiesPlace) {}

  /** Answers false when a copy could not be cleaned (see `cleanStateCopies`). */
  forget(erasure: StateErasure, currentSpaces: ReadonlySet<string>, onUnreadableKept?: () => void): boolean {
    const copies = removeProfileCopies(this.place)
    const states = cleanStateCopies(this.place.statePath, erasure, currentSpaces, onUnreadableKept)
    return copies && states
  }

  /** What was chosen for the sites leaves the copies of the state. The copies of the whole profile go with the history (`forget`). Answers as `forget`. */
  forgetSiteSettings(keepHosts: readonly string[], onUnreadableKept?: () => void): boolean {
    return cleanStateCopies(this.place.statePath, { kind: 'site-settings', keepHosts }, new Set(), onUnreadableKept)
  }
}

let current: KeptCopies | null = null
export const setKeptCopies = (copies: KeptCopies | null): void => {
  current = copies
}
/** Null in the engine test and the demonstration, whose data folders are throw-away ones, and before the application has set it up. */
export const getKeptCopies = (): KeptCopies | null => current
