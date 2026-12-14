// The folders loaded by hand are loaded at the launch once the windows are there. The first pages must not leave before them: an extension arriving while
// a page loads can cut its first request (the tab stays blank), and the document has neither its scripts nor its rules.

import type { Engine } from '../engine/types'

/** Tells the engine, before any page is made, that these folders are coming (it bounds the wait); returns what loads them. */
export function holdForLaunchFolders(engine: Pick<Engine, 'holdPagesForExtensions'>, paths: readonly string[], load: (paths: string[]) => Promise<void>): () => Promise<void> {
  if (paths.length === 0) return () => load([])
  let over!: () => void
  engine.holdPagesForExtensions(new Promise<void>((resolve) => (over = resolve)))
  return () => load([...paths]).finally(over)
}
