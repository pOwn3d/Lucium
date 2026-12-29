// The one synchronisation service of the application, set at the launch (main/index.ts) and read by the IPC handler (shell/sync-ipc.ts) and by what closes it
// (the lock, the Settings window, the quit). The same pattern as the lock service: a module-level reference, `null` where no service was made (a test, a build
// without it). Nothing in it listens: the service holds a switch that is off until the person turns it on.

import type { MacFolderSync } from './mac-folder'
import type { SyncService } from './sync-service'

let current: SyncService | null = null

export const setSyncService = (service: SyncService | null): void => {
  current = service
}

export const getSyncService = (): SyncService | null => current

// The folder shared by the Macs of one person (mac-folder.ts), for the same handler.
let folder: MacFolderSync | null = null

export const setMacFolderSync = (sync: MacFolderSync | null): void => {
  folder = sync
}

export const getMacFolderSync = (): MacFolderSync | null => folder

/** Whether what is removed here is removed from another device too: one of the two switches is on. */
export const syncIsOn = (): boolean => current?.status().enabled === true || folder?.isOn() === true
