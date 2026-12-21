// The pairing code of the folder (docs/synchronisation.md §33.5): 128 bits drawn by Lucium, shown as 26 characters in groups of five (the code of the iPhone, pairing-code.ts).
// The files of the folder are sealed (mac-sync-file.ts) with the code AND the secret phrase the person chose when the group began (`folderSecret`): whoever has only one of the
// two cannot open them. A group begun by 1.1.25 has no phrase: its code alone is the secret (`phrase` null). Both are held in memory by mac-folder.ts, never written, logged,
// put in an address or sent anywhere. The person never chooses the code.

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

/** The least a phrase of the group may be, and the most: with the 26 characters of the code and the separator, the secret stays under the limit of the seal (1024). */
export const FOLDER_PHRASE_MAX = 512

/**
 * The text the files are sealed with: the canonical code, a line break (no character of the code is one, so no two pairs give the same text) and the phrase in NFKC, so that a
 * Mac and a PC that type the same accented letters differently open the same files. With no phrase, the code alone (a group begun before the phrase was asked for).
 */
export function folderSecret(code: string, phrase: string | null): string {
  return phrase === null ? code : `${code}\n${phrase.normalize('NFKC')}`
}
