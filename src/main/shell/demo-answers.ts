// What the demonstration mode (`--demo-state`, shared/demo-state.ts) answers in place of the real services. Off by default: until `startDemo` is called, which main/index.ts
// does only for a launch that passed the guards of the flag, every function here answers null and the real handler runs as before. Nothing here reads a file, the keychain
// or the network: the answers are data made up in shared/demo-state.ts.

import { demoImportCommit, demoImportPreview, demoImportSources, demoImportUndo, demoPasswordReply, type DemoSelection } from '@shared/demo-state'
import { parseImportRequest, type ImportReport, type ImportSourceInfo } from '@shared/import-sources'
import type { PasswordReply, PasswordRequest } from '@shared/passwords'
import type { PlatformId } from '@shared/platform'
import { currentPlatform } from '../platform'
import { importAvailable } from '../platform/paths'

let active: DemoSelection | null = null

/** Switches the demonstration on for this run (called once, at the start, for a flag that was accepted). */
export function startDemo(selection: DemoSelection): void {
  active = selection
}

/** Whether this run is a demonstration, and which zone it shows. */
export const demoSelection = (): DemoSelection | null => active

/** The reply of the vault in the demonstration of the vault; null otherwise (the real vault answers). */
export function demoPasswordsAnswer(request: PasswordRequest): PasswordReply | null {
  return active?.zone === 'vault' ? demoPasswordReply(request) : null
}

/** The browsers of the import sheet in any demonstration (the real list is read from the machine's own folders), those of this system only; null otherwise. */
export function demoImportSourcesAnswer(platform: PlatformId = currentPlatform().id): ImportSourceInfo[] | null {
  return active ? demoImportSources().filter((source) => importAvailable(source.id, platform)) : null
}

/**
 * The answer to a request of the import sheet in any demonstration; null otherwise. Whatever the zone, a demonstration never reads another browser's data: `kind` `run` (no caller
 * in the product) and the first-launch guide are refused. The request is checked as the real one is.
 */
export function demoImportAnswer(kind: 'preview' | 'commit' | 'undo' | 'refuse', raw: unknown): ImportReport | null {
  if (!active) return null
  if (kind === 'refuse') return demoImportUndo()
  if (kind === 'undo') return demoImportUndo()
  if (kind === 'commit') return demoImportCommit(raw)
  const request = parseImportRequest(raw)
  return request ? demoImportPreview(request) : demoImportUndo()
}
