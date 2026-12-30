// What the About window says of the updates (board B14): read from what this run already knows. Nothing here asks the network.

import type { AboutUpdateState } from '@shared/about'
import type { InstallerState } from '@shared/auto-update'
import type { UpdateOutcome } from '@shared/update-check'
import { compareVersions } from '@shared/versions'

/** The last look of this run that found nothing newer: when it was made, and whether Lucium made it by itself. */
let upToDate: { checkedAt: number; automatic: boolean } | null = null

/** The newer version the last look found, not installed yet: the notice fades and gives up, the About window and the sidebar's button keep saying it. */
let waiting: string | null = null
/** Writes it in the profile (main(), `followWaitingVersion`): it then survives a restart. */
let write: (version: string | null) => void = () => {}

/** At launch: takes back the version the profile kept, unless this copy has caught up with it, and writes every change from now on. */
export function followWaitingVersion(kept: string | undefined, running: string, keep: (version: string | null) => void): void {
  waiting = kept !== undefined && compareVersions(kept, running) > 0 ? kept : null
  write = keep
  if (kept !== undefined && waiting === null) keep(null)
}

/**
 * The outcome of a look, the menu's or the background one (`automatic`). A failed look keeps what was known. A feed that is out of date
 * (`expired`) cannot say « up to date ».
 */
export function rememberUpdateLook(kind: UpdateOutcome['kind'], automatic = false, expired = false, version?: string): void {
  if (kind === 'up-to-date') upToDate = expired ? null : { checkedAt: Date.now(), automatic }
  else if (kind === 'available' || kind === 'withdrawn') upToDate = null
  // A failed look keeps what was known. A withdrawn running version names the one to install, when there is a newer one.
  if (kind === 'failed') return
  const found = kind === 'up-to-date' ? null : (version ?? null)
  if (found === waiting) return
  waiting = found
  write(found)
}

export function updateState(installer: Pick<InstallerState, 'isReady' | 'readyVersion'> | null): AboutUpdateState {
  if (installer?.isReady()) return { kind: 'ready', version: installer.readyVersion() }
  if (waiting) return { kind: 'available', version: waiting }
  return upToDate ? { kind: 'current', ...upToDate } : null
}

export const forgetUpdateLooks = (): void => {
  upToDate = null
  waiting = null
  write = () => {}
}
