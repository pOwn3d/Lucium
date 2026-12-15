// Lucium › « Quitter et garder les fenêtres » (⌥⌘Q): quits like ⌘Q, and the next launch brings the windows back where they were even while the setting « les
// fenêtres reviennent où elles étaient » is off. The wish is a marker file next to windows.json: it is written before the quit, read once at the next launch
// and removed then, so that it holds for one launch only and the setting itself is never changed. Only node:fs here.

import { existsSync, rmSync } from 'node:fs'
import { writeDurableFile } from '../durable-write'

export const KEEP_WINDOWS_MARKER = 'keep-windows.once'

/** Writes the marker. False when it cannot be written (logged): the quit then is a plain one, and the person is told by the caller. */
export function markKeepWindows(path: string): boolean {
  try {
    writeDurableFile(path, JSON.stringify({ at: Date.now() }))
    return true
  } catch (error) {
    console.error(`[quit] cannot write ${path}; the windows will not be kept for the next launch:`, error)
    return false
  }
}

/** Whether the last quit asked to keep the windows (the marker is still there). */
export function keepWindowsAsked(path: string): boolean {
  return existsSync(path)
}

/** The launch that follows reads the wish once: the marker goes, and the answer is whether it was there. */
export function takeKeepWindows(path: string): boolean {
  if (!existsSync(path)) return false
  try {
    rmSync(path, { force: true })
  } catch (error) {
    // Left behind, it would only keep the windows one launch more.
    console.error(`[quit] cannot remove ${path}:`, error)
  }
  return true
}
