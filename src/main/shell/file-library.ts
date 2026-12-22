// The main side of the file library (shared/file-library.ts). It keeps two short lists in memory (the exports written since the launch, and the
// files that come from a private window or tab), reads the captures folder, and opens or shows a file only when its id is in the list it has just
// built: a path never comes from the interface.

import { lstatSync } from 'node:fs'
import { lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { addBounded } from '@shared/bounded'
import { LIBRARY_MAX, libraryEntries, type CaptureFile, type ExportRecord, type LibraryEntry, type LibraryReply, type LibraryRequest, type LibraryView } from '@shared/file-library'
import { missingFileNotice } from '@shared/downloads-view'
import { t } from '@shared/i18n'
import type { DownloadInfo } from '@shared/model'
import { mayOpenWithApplication } from '@shared/open-with'
import type { PlatformId } from '@shared/platform'
import { rememberCapture } from './recent-files'

const EXPORTS_MAX = 200
const PRIVATE_PATHS_MAX = 2000
/** The names `saveCapture` gives, and those « Enregistrer… » proposes from the title of a capture (capture.ts): anything else in the folder is not one. */
const CAPTURE_NAME = /^(?:capture[- ]|captura ).+\.png$/i

let exportRecords: ExportRecord[] = []
/** The captures saved under a place or a name the person chose, since the launch: the folder alone would not show them. */
let chosenCaptures: string[] = []
const privatePaths = new Set<string>()

function noteOrigin(path: string, isPrivate: boolean): void {
  // A private file that takes the name of an ordinary one hides it, and the other way round: what is on the disk is the last thing written.
  if (isPrivate) addBounded(privatePaths, path, PRIVATE_PATHS_MAX)
  else privatePaths.delete(path)
}

/** A file written where the user chose. One made from a private window or tab is only remembered as something not to list. */
export function noteExport(path: string, { private: isPrivate = false, now = Date.now() }: { private?: boolean | undefined; now?: number } = {}): void {
  noteOrigin(path, isPrivate)
  exportRecords = exportRecords.filter((record) => record.path !== path)
  if (!isPrivate) exportRecords = [{ path, at: now }, ...exportRecords].slice(0, EXPORTS_MAX)
}

/** A capture just saved. The ones of the folder are read from it; one the person placed elsewhere or renamed (`chosen`) is remembered until Lucium quits. */
export function noteCapture(path: string, { private: isPrivate, chosen = false }: { private: boolean; chosen?: boolean }): void {
  noteOrigin(path, isPrivate)
  // Offered later to a page that asks for a file (file-offer.ts), never from a private window or tab.
  if (!isPrivate) rememberCapture(path)
  if (!chosen) return
  chosenCaptures = chosenCaptures.filter((one) => one !== path)
  if (!isPrivate) chosenCaptures = [path, ...chosenCaptures].slice(0, EXPORTS_MAX)
}

/** For the tests: the lists of a new launch. */
export function forgetFileLibrary(): void {
  exportRecords = []
  chosenCaptures = []
  privatePaths.clear()
}

/** The captures of the folder, newest first. No folder is no capture; a folder that cannot be read is said. A link is never followed. */
export async function readCaptures(folder: string): Promise<{ files: CaptureFile[]; unreadable: boolean }> {
  let names: string[]
  try {
    names = (await readdir(folder, { withFileTypes: true })).filter((e) => e.isFile() && CAPTURE_NAME.test(e.name)).map((e) => e.name)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { files: [], unreadable: false }
    console.error(`[library] cannot read the captures folder ${folder}:`, error)
    return { files: [], unreadable: true }
  }
  const files = await Promise.all(
    names.map(async (name): Promise<CaptureFile | null> => {
      const path = join(folder, name)
      try {
        const info = await lstat(path)
        return { path, at: Math.round(info.mtimeMs), bytes: info.size }
      } catch (error) {
        // Removed between the listing and the look: it is no longer a capture to show.
        console.warn(`[library] cannot look at ${path}:`, error)
        return null
      }
    })
  )
  return { files: files.filter((file) => file !== null).sort((a, b) => b.at - a.at), unreadable: false }
}

/**
 * What is at the place of a row now. Only a regular file is listed, opened or shown, and a link is not followed (as for a drag, drag-out.ts): put
 * at the place of the file, it would hand the system whatever it points to.
 */
function atPath(path: string): 'file' | 'other' | 'missing' {
  try {
    const found = lstatSync(path, { throwIfNoEntry: false })
    if (!found) return 'missing'
    return found.isFile() ? 'file' : 'other'
  } catch (error) {
    // No longer readable: there is nothing to hand over, and the log says why.
    console.warn(`[library] cannot look at ${path}:`, error)
    return 'missing'
  }
}

/** What the library needs from the window that asks and from the system. */
export interface FileLibraryEnv {
  isPrivate: boolean
  platform: PlatformId
  downloads: readonly DownloadInfo[]
  capturesFolder: string
  /** The system's way of opening a file: the failure in words, or ''. */
  openPath(path: string): Promise<string>
  reveal(path: string): void
  /** A download is opened as its panel opens it (the application remembered for its type). */
  openDownload(id: string): Promise<void>
  /** Shows the captures folder, made if it is not there yet. */
  openCapturesFolder(): Promise<string>
}

/** The row of a capture kept elsewhere; none once its file is gone. */
function chosenCapture(path: string): CaptureFile[] {
  if (atPath(path) !== 'file') return []
  const info = lstatSync(path, { throwIfNoEntry: false })
  return info ? [{ path, at: Math.round(info.mtimeMs), bytes: info.size }] : []
}

async function build(env: FileLibraryEnv): Promise<{ all: LibraryEntry[]; view: LibraryView }> {
  const captures = await readCaptures(env.capturesFolder)
  const inFolder = new Set(captures.files.map((file) => file.path))
  const elsewhere = chosenCaptures.filter((path) => !inFolder.has(path)).flatMap((path) => chosenCapture(path))
  const all = libraryEntries({ downloads: env.downloads, captures: [...captures.files, ...elsewhere].sort((a, b) => b.at - a.at), exports: exportRecords, privatePaths })
  // A file removed, moved or replaced since it was written is not shown: the list says what can be opened.
  const present = all.filter((entry) => atPath(entry.id.slice(entry.kind.length + 1)) === 'file')
  return { all, view: { entries: present.slice(0, LIBRARY_MAX), total: present.length, capturesUnreadable: captures.unreadable } }
}

export async function handleFileLibrary(request: LibraryRequest, env: FileLibraryEnv): Promise<LibraryReply> {
  // The panel is refused in a private window (shared/private-window.ts); the channel says no on its own too.
  if (env.isPrivate) return { ok: false, message: t('file-library.pas-en-fenetre-privee'), view: { entries: [], total: 0, capturesUnreadable: false } }
  const { all, view } = await build(env)
  const refuse = (message: string): LibraryReply => ({ ok: false, message, view })
  if (request.action === 'list') return { ok: true, view }
  if (request.action === 'captures-folder') {
    const failure = await env.openCapturesFolder()
    if (!failure) return { ok: true, view }
    console.error(`[library] cannot open the captures folder: ${failure}`)
    return refuse(t('file-library.dossier-impossible-a-ouvrir'))
  }
  const entry = all.find((item) => item.id === request.id)
  if (!entry) return refuse(t('file-library.fichier-plus-dans-la-liste'))
  const path = entry.id.slice(entry.kind.length + 1)
  // Looked at again, right before it is handed over (nothing is awaited in between): the rows on screen may be older than the disk.
  const there = atPath(path)
  if (there === 'missing') return refuse(missingFileNotice(entry.name))
  if (there === 'other') return refuse(t('file-library.n-est-plus-un-fichier', { filename: entry.name }))
  if (request.action === 'reveal') {
    env.reveal(path)
    return { ok: true, view }
  }
  const download = entry.kind === 'download' ? env.downloads.find((d) => d.state === 'completed' && d.path === path) : undefined
  if (download) {
    await env.openDownload(download.id)
    return { ok: true, view }
  }
  // Never a file that runs: an export takes the name the user typed in the save box.
  if (!mayOpenWithApplication(entry.name, undefined, env.platform)) return refuse(t('file-library.ne-s-ouvre-pas-d-ici'))
  const failure = await env.openPath(path)
  if (!failure) return { ok: true, view }
  console.error(`[library] cannot open ${path}: ${failure}`)
  return refuse(t('browser.impossible-d-ouvrir-filename', { filename: entry.name }))
}
