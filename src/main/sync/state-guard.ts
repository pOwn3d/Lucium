// What the synchronisation does at the launch when the state read is not the person's (docs/synchronisation.md §11.8). A state file that is absent, damaged or set aside
// leaves a fresh state (store.ts): compared with what was exchanged before, everything would look deleted, and every other device would delete it. So the memory of the
// exchanges is forgotten before anything is written: with no base, no tombstone and no mark of its own, this device can only add, here and on the others.

import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { SidebarState } from '@shared/model'
import { reportPersistenceNotice } from '../persistence-notices'
import { isHeld, writesRefused } from '../persist'
import { MarkStore } from './mark-store'
import { MarkBook } from './marks'
import { trackedViewOf } from './state-view'
import { MAC_FOLDER_MARKS, SYNC_FILES } from './sync-files'
import type { SyncStore } from './sync-store'

const BASE_FILE = /^sync-base-[A-Za-z0-9_-]{1,64}\.json$/
/** The device of a book that claims nothing: its marks are the zero mark, which names no device. */
const NOBODY = 'state-not-read'

export interface SyncLaunch {
  userData: string
  store: SyncStore
  statePath: string
  loaded: { readable: boolean; state: SidebarState }
}

/** Forgets what was exchanged; null when nothing ever was (a new profile), else whether the folder of the Macs was in it. Throws when it cannot. */
function forgetExchanges({ userData, store, loaded }: SyncLaunch): { folder: boolean } | null {
  const marks = join(userData, SYNC_FILES.marks)
  const folderMarks = join(userData, MAC_FOLDER_MARKS)
  const bases = existsSync(userData) ? readdirSync(userData).filter((name) => BASE_FILE.test(name)) : []
  const config = store.config()
  const phone = existsSync(marks) || config.peers.length > 0
  const folder = existsSync(folderMarks) || config.macFolder.sealedId !== null
  if (!phone && !folder && bases.length === 0) return null
  const view = trackedViewOf(loaded.state)
  if (phone) new MarkStore(marks).save(MarkBook.unspoken(NOBODY, view))
  if (folder) {
    new MarkStore(folderMarks).save(MarkBook.unspoken(NOBODY, view))
    store.forgetMacFolderExchanges()
  }
  for (const name of bases) rmSync(join(userData, name), { force: true })
  return { folder }
}

/**
 * Called once at the launch, after the state is read and before anything of it is written or exchanged. `run` false: nothing is exchanged in this run, because the state in
 * memory will not be written (what another device sends would be lost at the quit, then taken for deleted), or because the memory could not be forgotten.
 */
export function guardSyncMemory(launch: SyncLaunch): { run: boolean } {
  const { statePath, store, loaded } = launch
  const unwritable = isHeld(statePath) || writesRefused(statePath)
  if (unwritable) console.warn('[sync] the state file is not written in this run: nothing is exchanged')
  if (loaded.readable) return { run: !unwritable }
  try {
    const forgotten = forgetExchanges(launch)
    if (forgotten !== null) {
      console.warn('[sync] the state of this device was not read: what was exchanged before is forgotten, the next exchanges only add')
      reportPersistenceNotice({ kind: 'sync-restarted', folder: forgotten.folder })
    }
  } catch (error) {
    console.error('[sync] the state was not read and what was exchanged before cannot be forgotten: the synchronisation is switched off', error)
    // Off for the next launches too: they would read the fresh state as the person's and take everything else for deleted.
    for (const off of [() => store.setEnabled(false), () => store.setMacFolderEnabled(false)]) {
      try {
        off()
      } catch (writeError) {
        console.error('[sync] the switch could not be written off:', writeError)
      }
    }
    reportPersistenceNotice({ kind: 'sync-off' })
    return { run: false }
  }
  return { run: !unwritable }
}
