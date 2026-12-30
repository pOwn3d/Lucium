// The synchronisation service made from the real pieces of the Mac (docs/synchronisation.md §3.3): the data folder of the application, the sealing of `safeStorage`,
// the host name and the network interfaces of the system. Called once at the launch (main/index.ts). Making the service opens nothing (the launch, `start()`, looks at whether it must listen) and reads two small files at most:
// the switch is OFF until the person turns it on, and the Mac listens only when it is on, the application is unlocked and an iPhone is paired (§6.1).

import { hostname, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { electronSecretBox } from './secret-box-electron'
import { IdentityStore } from './identity'
import type { SessionHost } from './apply-snapshot'
import { BaseStore } from './bases'
import { MacFolderSync } from './mac-folder'
import { MarkStore } from './mark-store'
import { SafeClock } from './safe-clock'
import { MAC_FOLDER_MARKS, SYNC_FILES } from './sync-files'
import { SyncService, type SessionPorts, type SyncServiceDeps } from './sync-service'
import { SyncStore } from './sync-store'

export { MAC_FOLDER_MARKS, SYNC_FILES }

/** What the person reads on the iPhone: the host name of the Mac without its `.local`, 80 characters at most. */
export function deviceNameOf(name: string): string {
  const cleaned = name.replace(/\.local$/i, '').trim()
  return [...(cleaned === '' ? 'Mac' : cleaned)].slice(0, 80).join('')
}

export interface SyncWiringOptions {
  userData: string
  isLocked: () => boolean
  /** The state and what the exchange of the data needs of this device (§8); without it the service pairs and says `internal` to a session. */
  session?: Omit<SessionPorts, 'marksFile' | 'basesDir'>
  runSession?: SyncServiceDeps['runSession']
  /** The store of `sync.json`, shared with the folder of the Macs: two stores of one file would each write over what the other changed. */
  store?: SyncStore
}

export function createSyncService(options: SyncWiringOptions): SyncService {
  const box = electronSecretBox()
  return new SyncService({
    store: options.store ?? new SyncStore(join(options.userData, SYNC_FILES.config)),
    identities: new IdentityStore(join(options.userData, SYNC_FILES.identity), box),
    box,
    clock: new SafeClock(),
    hostEnv: () => ({ hostname: hostname(), interfaces: networkInterfaces() }),
    deviceName: () => deviceNameOf(hostname()),
    now: () => Date.now(),
    isLocked: options.isLocked,
    ...(options.session !== undefined ? { session: { ...options.session, marksFile: join(options.userData, SYNC_FILES.marks), basesDir: options.userData } } : {}),
    ...(options.runSession !== undefined ? { runSession: options.runSession } : {})
  })
}

export interface MacFolderWiringOptions {
  userData: string
  /** The same store as the service's (`createSyncService({ store })`). */
  store: SyncStore
  host: SessionHost
  subscribe: (listener: () => void) => () => void
  /** The state of this run is not one to exchange (state-guard.ts): nothing is read or written. */
  stateHeld?: boolean
}

/**
 * The folder shared by the Macs of one person (docs/etude-synchro-mac.md §5): OFF until the person turns it on and chooses a folder and a passphrase (the page of the settings).
 * Making it reads nothing and writes nothing; `start()` at the launch does nothing while it is off.
 */
export function createMacFolderSync(options: MacFolderWiringOptions): MacFolderSync {
  return new MacFolderSync({
    store: options.store,
    box: electronSecretBox(),
    host: options.host,
    subscribe: options.subscribe,
    ...(options.stateHeld === true ? { stateHeld: true } : {}),
    marks: new MarkStore(join(options.userData, MAC_FOLDER_MARKS)),
    bases: new BaseStore(options.userData),
    deviceName: () => deviceNameOf(hostname()),
    now: () => Date.now()
  })
}
