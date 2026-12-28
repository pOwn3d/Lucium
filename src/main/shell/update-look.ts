// What the About window says of the updates (board B14): read from what this run already knows. Nothing here asks the network.

import type { AboutUpdateState } from '@shared/about'
import type { InstallerState } from '@shared/auto-update'
import type { UpdateOutcome } from '@shared/update-check'

/** The last look of this run that found nothing newer: when it was made, and whether Lucium made it by itself. */
let upToDate: { checkedAt: number; automatic: boolean } | null = null

/** The newer version the last look found, not downloaded yet: the notice fades and gives up, the About window keeps saying it. */
let waiting: string | null = null

/**
 * The outcome of a look, the menu's or the background one (`automatic`). A failed look keeps what was known. A feed that is out of date
 * (`expired`) cannot say « up to date ».
 */
export function rememberUpdateLook(kind: UpdateOutcome['kind'], automatic = false, expired = false, version?: string): void {
  if (kind === 'up-to-date') upToDate = expired ? null : { checkedAt: Date.now(), automatic }
  else if (kind === 'available' || kind === 'withdrawn') upToDate = null
  // A failed look keeps what was known.
  if (kind !== 'failed') waiting = kind === 'available' ? (version ?? null) : null
}

export function updateState(installer: Pick<InstallerState, 'isReady' | 'readyVersion'> | null): AboutUpdateState {
  if (installer?.isReady()) return { kind: 'ready', version: installer.readyVersion() }
  if (waiting) return { kind: 'available', version: waiting }
  return upToDate ? { kind: 'current', ...upToDate } : null
}

export const forgetUpdateLooks = (): void => {
  upToDate = null
  waiting = null
}
