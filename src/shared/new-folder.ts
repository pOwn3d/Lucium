// A folder made from nothing opens its name for typing (spec § 20.7). The sidebar does not see who made it (the « + » menu lives in another view), so it
// recognises it: an id it had not seen, wearing the default name. Pure, so that the rule is tested.

import type { Folder } from './model'

/**
 * @param known the ids of the folders the previous state had; null on the first state seen, where nothing is new (a window that opens does not rename anything)
 * @param folders the folders now
 * @param defaultName the name « Nouveau dossier » is made with, in the language of the interface
 * @returns the id of the folder to rename (the last one made), or null
 */
export function freshDefaultFolder(known: ReadonlySet<string> | null, folders: readonly Folder[], defaultName: string): string | null {
  if (known === null) return null
  const fresh = folders.filter((folder) => !known.has(folder.id) && folder.name === defaultName && folder.live === undefined)
  return fresh.at(-1)?.id ?? null
}
