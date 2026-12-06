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
  'blob_storage',
  'Crashpad',
  'SingletonLock',
  'SingletonSocket',
  'SingletonCookie'
])

export const isLeftOut = (name: string): boolean => LEFT_OUT.has(name)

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

/** The copies to remove: every complete copy but the `keep` newest (the names sort by date); never anything that is not a copy. */
export function copiesToPurge(names: readonly string[], keep: number = PROFILE_COPIES_KEPT): string[] {
  const copies = names.filter(isCopyName).sort().reverse()
  return copies.slice(Math.max(1, keep))
}
