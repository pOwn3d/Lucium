// What the About window says of the updates (board B14): read from what this run already knows. Nothing here asks the network.

import type { AboutUpdateState } from '@shared/about'
import type { InstallerState } from '@shared/auto-update'
import type { UpdateOutcome } from '@shared/update-check'

let upToDate = false

/** The outcome of a look, the menu's or the background one. A failed look keeps what was known. A feed that is out of date (`expired`) cannot say « up to date ». */
export function rememberUpdateLook(kind: UpdateOutcome['kind'], expired = false): void {
  if (kind === 'up-to-date') upToDate = !expired
  else if (kind === 'available' || kind === 'withdrawn') upToDate = false
}

export function updateState(installer: Pick<InstallerState, 'isReady' | 'readyVersion'> | null): AboutUpdateState {
  if (installer?.isReady()) return { kind: 'ready', version: installer.readyVersion() }
  return upToDate ? { kind: 'current' } : null
}

export const forgetUpdateLooks = (): void => {
  upToDate = false
}
