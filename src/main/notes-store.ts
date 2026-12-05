// The file of the quick notes: `notes.json` in the data folder, next to state.json but never part of it (the reducer of the sidebar knows nothing of
// notes). It is read when a request needs it, never at startup and never while the function is off, and nothing of it stays in memory between two
// requests. Written like the other files of the application: owner-only, whole, on the disk, then renamed into place (persist.ts). A file that cannot
// be read is set aside (`.corrupt-<time>`, or `.future-<time>` for a newer version) and the notes start again from none; notes it held that this
// version does not accept are left out after a copy of the file (`.dropped-<time>`). Restaurer les données puts back the notes of an export after a
// copy of the file (`.avant-restauration-<time>`, `restore`). The notes belong to the person, not to a profile.
// The captures of the notes are PNG files of their own in `notes-captures/` beside it, named by the ids the notes hold, owner-only too. They are
// removed with their note. A restore gives the captures of its file ids of its own (a file chosen by hand names no file of this machine), then
// removes the images that neither the notes nor any copy kept beside them name any more.

import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { isNoteId, noteCaptureProblem, NOTE_CAPTURE_MAX_BYTES, NOTE_CAPTURES_PER_NOTE, NOTE_CAPTURES_TOTAL_MAX, NOTES_FILE_MAX_BYTES, NOTES_MAX, NewerNotesFileError, notesFileText, parseNotesFile, sameNoteLink, type Note, type NoteCaptureProblem, type NoteLink } from '@shared/notes'
import { copyBeforeRestore, isHeld, pruneSideFiles, readTextBounded, setAsideOrHold, sideFiles, writeFileAtomic } from './persist'
import { t } from '@shared/i18n'

export type NotesOutcome = { ok: true; notes: Note[]; id?: string } | { ok: false; message: string; notes: Note[] }

const MEGABYTE = 1024 * 1024

/** The sentence of a capture that is refused. */
export function captureProblemMessage(problem: NoteCaptureProblem): string {
  if (problem === 'too-many') return t('notes.capture-limite', { max: NOTE_CAPTURES_PER_NOTE })
  if (problem === 'too-big') return t('notes.capture-trop-lourde', { max: NOTE_CAPTURE_MAX_BYTES / MEGABYTE })
  if (problem === 'storage-full') return t('notes.capture-plus-de-place', { max: NOTE_CAPTURES_TOTAL_MAX / MEGABYTE })
  return t('notes.capture-impossible')
}

/** Whether two files hold the same bytes; false when either cannot be read. */
function sameContent(a: string, b: string): boolean {
  try {
    return readFileSync(a).equals(readFileSync(b))
  } catch {
    return false
  }
}

export class NotesFile {
  constructor(
    readonly path: string,
    private readonly now: () => number = Date.now,
    private readonly newId: () => string = randomUUID
  ) {}

  /** The notes on the disk now: none when there is no file, or when it could not be read (it is then set aside, never written over unread). */
  read(): Note[] {
    // A file that could not be read nor moved is left alone: it is tried again when a note is saved (persist.ts), not at every look.
    if (isHeld(this.path) || !existsSync(this.path)) return []
    try {
      const { notes, dropped } = parseNotesFile(readTextBounded(this.path, NOTES_FILE_MAX_BYTES))
      if (dropped > 0) this.keepDropped(dropped)
      return notes
    } catch (error) {
      setAsideOrHold(this.path, error, 'notes', error instanceof NewerNotesFileError ? 'future' : 'corrupt')
      return []
    }
  }

  /**
   * Notes the file held that this version does not accept would vanish with the next write: a copy of the file is kept first. The same file read again
   * (nothing was saved in between) is not copied again, and only the three most recent copies are kept.
   */
  private keepDropped(dropped: number): void {
    try {
      const newest = sideFiles(this.path, 'dropped')[0]
      if (newest !== undefined && sameContent(newest, this.path)) return
      const copy = `${this.path}.dropped-${this.now()}`
      copyFileSync(this.path, copy)
      pruneSideFiles(this.path, 'dropped')
      console.error(`[notes] ${dropped} note(s) of ${basename(this.path)} are not valid notes and were left out; the file as it was is kept in ${basename(copy)}`)
    } catch (error) {
      console.error(`[notes] ${dropped} note(s) of ${basename(this.path)} were left out and the file could not be copied first (${String(error)})`)
    }
  }

  /** Writes the notes in place of the file, through a temporary file. Answers the sentence of the failure, or null. */
  private save(notes: readonly Note[]): string | null {
    try {
      writeFileAtomic(this.path, notesFileText(notes))
      return null
    } catch (error) {
      console.error(`[notes] cannot write ${this.path}:`, error)
      return t('notes.enregistrement-impossible', { detail: (error as Error).message ?? String(error) })
    }
  }

  private uniqueId(notes: readonly Note[]): string {
    const taken = new Set(notes.map((note) => note.id))
    let id = this.newId()
    while (taken.has(id)) id = this.newId()
    return id
  }

  /** A new note, first of the file. `text` is already clean (shared/notes.ts) and `link` already checked by the caller. */
  create(text: string, link: NoteLink | null): NotesOutcome {
    const notes = this.read()
    if (notes.length >= NOTES_MAX) return { ok: false, message: t('notes.trop-de-notes', { max: NOTES_MAX }), notes }
    const at = this.now()
    const note: Note = { id: this.uniqueId(notes), text, createdAt: at, updatedAt: at, ...(link ? { link } : {}) }
    const next = [note, ...notes]
    const failure = this.save(next)
    return failure === null ? { ok: true, notes: next, id: note.id } : { ok: false, message: failure, notes }
  }

  /** Changes the text or the link of a note. Nothing is written when nothing changes. */
  update(id: string, text: string, link: NoteLink | null): NotesOutcome {
    const notes = this.read()
    const before = notes.find((note) => note.id === id)
    if (!before) return { ok: false, message: t('notes.cette-note-n-existe-plus'), notes }
    if (before.text === text && sameNoteLink(before.link, link)) return { ok: true, notes }
    const { link: _old, ...rest } = before
    const changed: Note = { ...rest, text, updatedAt: Math.max(before.createdAt, this.now()), ...(link ? { link } : {}) }
    const next = notes.map((note) => (note.id === id ? changed : note))
    const failure = this.save(next)
    return failure === null ? { ok: true, notes: next } : { ok: false, message: failure, notes }
  }

  /**
   * Puts the notes of an export in place of the file (Restaurer les données, export-file.ts `finishRestore`). The file as it was is copied first beside it
   * (`notes.json.avant-restauration-<time>`, like state.json): when the copy cannot be made, nothing is written, since the notes about to be replaced would
   * exist nowhere else. `notes` are already clean (`exportedNotes`). Answers the sentence of the failure, or null.
   */
  restore(notes: readonly Note[], captures: ReadonlyMap<string, Uint8Array> = new Map()): string | null {
    try {
      if (existsSync(this.path)) copyBeforeRestore(this.path, new Date(this.now()))
    } catch (error) {
      console.error(`[notes] no copy of ${basename(this.path)} before the restore; nothing written:`, error)
      return t('notes.copie-avant-restauration-impossible', { detail: (error as Error).message ?? String(error) })
    }
    // The images first: notes that name captures are never written before them.
    const restored = this.rehomeCaptures(notes.slice(0, NOTES_MAX), captures)
    try {
      for (const [id, png] of restored.images) this.writeCapture(id, png)
    } catch (error) {
      console.error('[notes] cannot write the captures of the restore; notes left as they were:', error)
      this.sweepCaptures()
      return t('notes.capture-non-enregistree', { detail: (error as Error).message ?? String(error) })
    }
    const failure = this.save(restored.notes)
    this.sweepCaptures()
    return failure
  }

  remove(id: string): NotesOutcome {
    const notes = this.read()
    if (!notes.some((note) => note.id === id)) return { ok: false, message: t('notes.cette-note-n-existe-plus'), notes }
    const next = notes.filter((note) => note.id !== id)
    const failure = this.save(next)
    if (failure !== null) return { ok: false, message: failure, notes }
    this.dropCaptures(notes.find((note) => note.id === id)?.captures ?? [], next)
    return { ok: true, notes: next }
  }

  // ---- the captures ----

  /** The file of a capture. The id is checked here too: nothing else may name a path. */
  private capturePath(captureId: string): string {
    if (!isNoteId(captureId)) throw new Error('not a capture id')
    return join(dirname(this.path), 'notes-captures', `${captureId}.png`)
  }

  private captureSize(captureId: string): number {
    try {
      return statSync(this.capturePath(captureId)).size
    } catch {
      return 0
    }
  }

  /** The image of a capture, or null when it is not there (or is not one any more). */
  readCapture(captureId: string): Buffer | null {
    try {
      if (this.captureSize(captureId) > NOTE_CAPTURE_MAX_BYTES) return null
      return readFileSync(this.capturePath(captureId))
    } catch (error) {
      console.error(`[notes] cannot read a capture:`, error instanceof Error ? error.message : error)
      return null
    }
  }

  private writeCapture(captureId: string, png: Uint8Array): void {
    const path = this.capturePath(captureId)
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    const tmp = `${path}.tmp`
    try {
      writeFileSync(tmp, png, { mode: 0o600, flush: true })
      renameSync(tmp, path)
    } catch (error) {
      rmSync(tmp, { force: true })
      throw error
    }
  }

  /** Removes the files of captures no note holds any more. A file that cannot be removed is said, and stays. */
  private dropCaptures(captureIds: readonly string[], kept: readonly Note[]): void {
    const held = new Set(kept.flatMap((note) => note.captures ?? []))
    for (const id of captureIds) {
      if (held.has(id)) continue
      try {
        rmSync(this.capturePath(id), { force: true })
      } catch (error) {
        console.error('[notes] cannot remove a capture:', error instanceof Error ? error.message : error)
      }
    }
  }

  /** Adds a capture to a note, within the bounds of shared/notes.ts: the image first, then the note that names it. */
  addCapture(noteId: string, png: Uint8Array, spaceId: string | null = null): NotesOutcome {
    const notes = this.read()
    const before = notes.find((note) => note.id === noteId)
    if (!before) return { ok: false, message: t('notes.cette-note-n-existe-plus'), notes }
    const total = notes.flatMap((note) => note.captures ?? []).reduce((sum, id) => sum + this.captureSize(id), 0)
    const problem = noteCaptureProblem(png, before.captures?.length ?? 0, total)
    if (problem !== null) return { ok: false, message: captureProblemMessage(problem), notes }
    const id = this.freeCaptureId(new Set(notes.flatMap((note) => note.captures ?? [])))
    try {
      this.writeCapture(id, png)
    } catch (error) {
      console.error('[notes] cannot write a capture:', error)
      return { ok: false, message: t('notes.capture-non-enregistree', { detail: (error as Error).message ?? String(error) }), notes }
    }
    const spaces = spaceId === null ? {} : { captureSpaces: { ...before.captureSpaces, [id]: spaceId } }
    const changed: Note = { ...before, ...spaces, captures: [...(before.captures ?? []), id], updatedAt: Math.max(before.createdAt, this.now()) }
    const next = notes.map((note) => (note.id === noteId ? changed : note))
    const failure = this.save(next)
    if (failure === null) return { ok: true, notes: next, id: noteId }
    this.dropCaptures([id], notes)
    return { ok: false, message: failure, notes }
  }

  removeCapture(noteId: string, captureId: string): NotesOutcome {
    const notes = this.read()
    const before = notes.find((note) => note.id === noteId)
    if (!before?.captures?.includes(captureId)) return { ok: false, message: t('notes.cette-note-n-existe-plus'), notes }
    const { captures, captureSpaces, ...rest } = before
    const left = captures!.filter((id) => id !== captureId)
    const spaces = Object.entries(captureSpaces ?? {}).filter(([id]) => id !== captureId)
    const changed: Note = { ...rest, updatedAt: Math.max(before.createdAt, this.now()), ...(left.length > 0 ? { captures: left } : {}), ...(spaces.length > 0 ? { captureSpaces: Object.fromEntries(spaces) } : {}) }
    const next = notes.map((note) => (note.id === noteId ? changed : note))
    const failure = this.save(next)
    if (failure !== null) return { ok: false, message: failure, notes }
    this.dropCaptures([captureId], next)
    return { ok: true, notes: next }
  }

  private freeCaptureId(taken: ReadonlySet<string>): string {
    let id = this.newId()
    while (taken.has(id) || existsSync(this.capturePath(id))) id = this.newId()
    return id
  }

  /** The notes of a restore with ids of this machine for their captures, and the images under those ids. */
  private rehomeCaptures(notes: readonly Note[], captures: ReadonlyMap<string, Uint8Array>): { notes: Note[]; images: Map<string, Uint8Array> } {
    const ids = new Map<string, string>()
    const images = new Map<string, Uint8Array>()
    const idOf = (old: string): string => {
      let id = ids.get(old)
      if (id === undefined) {
        id = this.freeCaptureId(new Set(ids.values()))
        ids.set(old, id)
        const png = captures.get(old)
        if (png) images.set(id, png)
      }
      return id
    }
    const renamed = notes.map((note) => {
      if (!note.captures) return note
      const { captureSpaces, ...rest } = note
      const spaces = Object.entries(captureSpaces ?? {}).map(([old, space]) => [idOf(old), space])
      return { ...rest, captures: note.captures.map(idOf), ...(spaces.length > 0 ? { captureSpaces: Object.fromEntries(spaces) as Record<string, string> } : {}) }
    })
    return { notes: renamed, images }
  }

  /**
   * Removes the images that neither notes.json nor any file kept beside it (copies before a restore, files set aside) names. When one of them
   * cannot be read, nothing is removed.
   */
  private sweepCaptures(): void {
    const folder = join(dirname(this.path), 'notes-captures')
    if (!existsSync(folder)) return
    try {
      const own = basename(this.path)
      const texts = readdirSync(dirname(this.path))
        .filter((name) => name === own || name.startsWith(`${own}.`))
        .map((name) => readFileSync(join(dirname(this.path), name), 'utf8'))
      for (const name of readdirSync(folder)) {
        const id = name.replace(/\.png(\.tmp)?$/, '')
        if (id !== name && !texts.some((text) => text.includes(`"${id}"`))) rmSync(join(folder, name), { force: true })
      }
    } catch (error) {
      console.error('[notes] cannot remove the captures no note names:', error instanceof Error ? error.message : error)
    }
  }

  /** The images of these notes, as base64 under their id, for the export. A missing one is left out and said: the restore counts it. */
  capturesOf(notes: readonly Note[]): Record<string, string> {
    const images: Record<string, string> = {}
    for (const id of notes.flatMap((note) => note.captures ?? [])) {
      const png = this.readCapture(id)
      if (png) images[id] = png.toString('base64')
    }
    return images
  }

  /** How many captures of the notes on this machine, or of these, have no image. */
  missingCaptures(notes: readonly Note[] = this.read()): number {
    return notes.flatMap((note) => note.captures ?? []).filter((id) => this.captureSize(id) === 0).length
  }
}

let configuredPath: string | null = null
let current: NotesFile | null = null

/** Where the file is. Only a path is kept: nothing is read, and no object is made, until a note is asked for. */
export function configureNotes(path: string): void {
  configuredPath = path
  current = null
}

/** The notes file of the running application (made when first asked for), or null before `configureNotes`. */
export function notesFile(): NotesFile | null {
  if (current) return current
  if (configuredPath === null) return null
  current = new NotesFile(configuredPath)
  return current
}

/** The notes "Exporter les données" adds to its file while the function is on (null otherwise, or before the file is configured: the export is then as it was). */
export function notesForExport(enabled: boolean): Note[] | null {
  if (!enabled) return null
  return notesFile()?.read() ?? null
}

/** The images the export adds under `noteCaptures` for these notes. */
export function capturesForExport(notes: readonly Note[] | null): Record<string, string> {
  return notes ? (notesFile()?.capturesOf(notes) ?? {}) : {}
}
