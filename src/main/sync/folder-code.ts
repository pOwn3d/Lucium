// The pairing code of the folder (docs/synchronisation.md §33.5): 128 bits drawn by Lucium, shown as 26 characters in groups of five (the code of the iPhone, pairing-code.ts).
// The code IS the passphrase of the group: the files of the folder are sealed with it (mac-sync-file.ts), so whoever knows the code and reads the folder opens them. It is a
// secret: held in memory by mac-folder.ts, never written, logged, put in an address or sent anywhere. The person never chooses it.

import { randomBytes } from 'node:crypto'
import { SECRET_BYTES } from './limits'
import { manualCode, readManualCode } from './pairing-code'

/** A new code: 128 bits from the system's generator, as the text the person copies. */
export function newFolderCode(): string {
  return manualCode(randomBytes(SECRET_BYTES))
}

/**
 * What a person typed or pasted, as the one text the files are sealed with, or null. Case, spaces and dashes are ignored (the same reading as the iPhone's code), so two Macs
 * that read the same code seal and open with the same text.
 */
export function readFolderCode(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 64) return null
  const reading = readManualCode(input)
  return reading.ok ? manualCode(reading.secret) : null
}
