// The dated copy of the profile made before an update is installed (main/profile-copy.ts does the files; this is the pure part: names, what is
// left out, what is purged). Pure: no Electron, no fs, so that every rule is tested without a disk.

/** The folder, beside the data folder, that holds the copies. Docs name the same one (docs/drm.md §6, docs/mise-a-jour-chromium.md). */
export const PROFILE_COPIES_DIR = 'lucium-profile-backups'

/** How many copies are kept, the new one included: the older ones are purged once a new copy is complete. */
export const PROFILE_COPIES_KEPT = 2

/** A copy larger than this is not made (the install goes on without it); the volume must also have twice the size of the copy free. */
export const PROFILE_COPY_BYTES_MAX = 2 * 1024 * 1024 * 1024

/** The file inside every copy that says Lucium made it: a folder is purged only when it holds this file, a name alone is not enough. */
export const PROFILE_COPY_MARKER = '.lucium-copy'

const MISSING_HEAD = 'Files that could not be read and are not in this copy:'

const SOURCE_HEAD = 'Data folder: '

/** The name of the data folder a copy was made from, or null for a copy that does not say (made before 1.1.29). */
export function markerSource(marker: string): string | null {
  const line = marker.split('\n').find((each) => each.startsWith(SOURCE_HEAD))
  return line === undefined ? null : line.slice(SOURCE_HEAD.length)
}

/**
 * What the marker holds: the sentence that makes the folder ours, the name of the data folder copied (several may sit beside one copies folder: an
 * erasure only removes its own), then, for a copy that lacks files, their paths inside the profile (`/` between the parts).
 */
export function markerText(missing: readonly string[], source: string): string {
  const base = `Lucium profile copy: made before an update; removed by Lucium when older.\n${SOURCE_HEAD}${source}\n`
  return missing.length === 0 ? base : `${base}${MISSING_HEAD}\n${missing.join('\n')}\n`
}

/**
 * Whether a copy lacks something at the top of the profile, where Lucium keeps its state, tabs and vault. The files Chromium holds open on Windows
 * (cookies) are deeper, and do not make a copy lack them.
 */
export function lacksProfileFiles(marker: string): boolean {
  const [, list] = marker.split(`${MISSING_HEAD}\n`)
  return list !== undefined && list.split('\n').some((path) => path !== '' && !path.includes('/'))
}

/** Suffix of a copy that is not complete: it is renamed without it once done, and removed when found. */
export const PROFILE_COPY_PARTIAL = '.partial'

/**
 * Names of folders that are rebuilt by Chromium and weigh a lot: never copied. Anything that is not a plain file or folder (a link, a socket) is
 * left out too, by the file module.
 */
const LEFT_OUT = new Set([
  'Cache',
  'Code Cache',
  'GPUCache',
  'DawnGraphiteCache',
  'DawnWebGPUCache',
  'GrShaderCache',
  'ShaderCache',
  'CacheStorage',
  'ScriptCache',
  // The offline copies of « Lire plus tard »: the text of pages, which must go when its entry goes. A copy of the profile would keep it.
  'read-later-copies',
  // The copies of the icons of sites (engine/site-icon-store.ts): each names a site, and an erasure must reach them.
  'Site Icons',
  'blob_storage',
  'Crashpad',
  'SingletonLock',
  'SingletonSocket',
  'SingletonCookie',
  // Held locked while Lucium runs and made again at each launch (the instance lock of Windows, the lock files of LevelDB): no data in them.
  'lockfile',
  'LOCK'
])

/** The index of the pages of private windows, and the files set aside next to it: versions 1.1.6 to 1.1.21 wrote them (main/page-index.ts). */
export const isPrivatePageIndex = (name: string): boolean => name.startsWith('page-index-private.json')

export const isLeftOut = (name: string): boolean => LEFT_OUT.has(name) || isPrivatePageIndex(name)

const pad = (value: number, size = 2): string => String(value).padStart(size, '0')

/** `YYYYMMDD-HHMMSS-<version>` in local time; the version keeps only characters that are safe in a file name. */
export function copyFolderName(now: Date, version: string): string {
  const stamp = `${pad(now.getFullYear(), 4)}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const safe = version.replace(/[^0-9A-Za-z.+-]/g, '').slice(0, 32)
  return `${stamp}-${safe === '' ? 'unknown' : safe}`
}

const COPY_NAME = /^\d{8}-\d{6}-[0-9A-Za-z.+-]{1,32}$/

/** Whether a name is one of the copies (only these are ever listed, kept or removed; anything else in the folder is the user's). */
export const isCopyName = (name: string): boolean => COPY_NAME.test(name) && !name.endsWith(PROFILE_COPY_PARTIAL)

/** Whether a name is the unfinished form of a copy. */
export const isPartialCopyName = (name: string): boolean => name.endsWith(PROFILE_COPY_PARTIAL) && COPY_NAME.test(name.slice(0, -PROFILE_COPY_PARTIAL.length))

/**
 * The copies to remove: every complete copy but the `keep` newest (the names sort by date); never anything that is not a copy. When every one of those
 * lacks files of the profile (`lacking`), the last place goes to the newest copy that has them all: a poor copy never evicts the last good one.
 */
export function copiesToPurge(names: readonly string[], keep: number = PROFILE_COPIES_KEPT, lacking: ReadonlySet<string> = new Set()): string[] {
  const copies = names.filter(isCopyName).sort().reverse()
  const kept = copies.slice(0, Math.max(1, keep))
  if (kept.length > 1 && kept.every((name) => lacking.has(name))) {
    const whole = copies.find((name) => !lacking.has(name))
    if (whole !== undefined) kept[kept.length - 1] = whole
  }
  return copies.filter((name) => !kept.includes(name))
}
