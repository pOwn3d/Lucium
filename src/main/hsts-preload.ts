// The copy of the HSTS preload list of Chromium on this machine (shared/hsts-preload.ts): two packed files of the application's resources folder,
// read the first time a certificate is refused and kept. They change with the versions of Lucium only; this file opens no connection.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import { preloadCovers, type PreloadSets } from '@shared/hsts-preload'
import { SafeSet } from '@shared/safe-set'
import { isBuiltApp } from './runtime'

/**
 * What is still held strict when the files cannot be read: top-level domains preloaded as a whole, the registry requiring https for every name.
 * A floor, not the list.
 */
const FLOOR_TLDS: ReadonlySet<string> = new Set([
  'android', 'app', 'bank', 'boo', 'channel', 'chrome', 'dad', 'day', 'dev', 'eat', 'esq', 'fly', 'foo', 'gle', 'gmail', 'google', 'hangout',
  'ing', 'insurance', 'meet', 'meme', 'mov', 'new', 'nexus', 'page', 'phd', 'play', 'prof', 'rsvp', 'search', 'youtube', 'zip'
])

const FLOOR: PreloadSets = { subdomains: FLOOR_TLDS, exact: new Set<string>() }

/** Where the files are: next to the other resources of a packaged application, in the repository while developing. */
function preloadFolder(): string {
  return isBuiltApp() ? join(process.resourcesPath, 'hsts-preload') : join(app.getAppPath(), 'resources/hsts-preload')
}

function readSet(folder: string, file: string): SafeSet {
  const set = SafeSet.read(new Uint8Array(readFileSync(join(folder, file))))
  if (set === null || set.size === 0) throw new Error(`${file} is not a list of this version`)
  return set
}

/** The two sets of a folder, or the floor with the reason told on the console. */
export function readPreload(folder?: string): PreloadSets {
  try {
    const from = folder ?? preloadFolder()
    return { subdomains: readSet(from, 'subdomains.bin'), exact: readSet(from, 'exact.bin') }
  } catch (error) {
    console.warn('[hsts-preload] the preload list cannot be read, only whole top-level domains are held strict:', (error as Error).message)
    return FLOOR
  }
}

let loaded: PreloadSets | null = null

/** Whether `host` (lower case, no final dot) is preloaded as strict in Chromium. */
export function isPreloadedStrictHost(host: string): boolean {
  loaded ??= readPreload()
  return preloadCovers(loaded, host)
}
