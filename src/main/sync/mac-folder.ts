// The folder shared by the Macs of one person (docs/etude-synchro-mac.md §5 to §7, card 4): each Mac writes ONE sealed file of its own in the folder the person chose, and
// reads the files of the others at the moments of §5.3. Lucium opens no connection here: it writes and reads files in a folder; what copies that folder, if anything does,
// is not Lucium's business and is named nowhere (GOVERNANCE.md principle 5, decision of 15 December 2026).
//
// What holds, and the test that says so (mac-folder.test.ts):
// - OFF by default, and while it is off, or no folder is chosen, or no passphrase is given, nothing is read, written or even listed (the ports are not called).
// - Nothing is written outside the chosen folder, and in it only `lucium-sync-<id>.json` of this Mac (and its `.tmp` beside it while it is written).
// - Every file read is hostile input: opened without following a link, its size checked before it is read, a file the disk does not hold yet (`blocks` 0) is said « not
//   downloaded » and not read; then sealed content, bounds and form as mac-sync-file.ts checks them, and the same doors as a session (apply-snapshot.ts).
// - §7 abuse 3: a file whose sequence is below the last one taken from that Mac is « an old version » and nothing of it is taken; a file under this Mac's own name with a
//   sequence above the last one this Mac wrote is a clone (a copied profile that kept the identity): this Mac stops writing and says so. The identifier is sealed by the
//   keychain (secret-box.ts): a profile copied to another Mac does not bring it, and that Mac reads and writes nothing until the person asks for a new identity.
// - §5.6: the passphrase is in memory, forgotten at the lock and at the quit; never in a status, a log line or an error message. It reaches the disk only when the person turned
//   « keep the phrase » on (OFF by default, decision of 28 December 2026): then it is sealed by the keychain (secret-box.ts) in sync.json, only once it opened the group, read back
//   after a launch or an unlock, and dropped when the switch goes off, the person forgets the phrase or leaves the group. A Mac writes
//   only once its phrase has opened a file of the group (one of another Mac, or its own), or when the person creates the group in an empty folder: a typo does not make a
//   second group that hears nobody.
// - The pairing code (docs/synchronisation.md §33.5, folder-code.ts), drawn by Lucium, and the phrase the person typed with it seal the group together (`folderSecret`); both are
//   held like the passphrase: never in clear in sync.json, and never in a status, a view, a log line or an error message. After `MAX_INVALID_PROOFS` wrong codes the Mac refuses new tries for `REFUSAL_MS` (memory only: a restart resets it, and it slows
//   down the page, not a person who holds a copy of a file: that is the 128 bits' business).
// - The scrypt of a file (≈ 0.3 s, 128 MiB) is paid only when its bytes changed since the last reading, one file at a time.
// - Every change of the state goes through the patch of the synchronisation (`sync/apply`, the reducer), as for a session with the iPhone.

import { addToJournal, removeFromJournal, settleConflicts, type SettledConflict } from '@shared/sync-conflicts'
import type { FolderConflict, FolderFileReport, FolderFileState, FolderStatus, FolderView } from '@shared/sync-ipc'
import { removesOthers, withRestored } from '@shared/sync-restore'
import type { SyncSnapshot } from '@shared/sync-snapshot'
import { createHash, randomBytes } from 'node:crypto'
import { closeSync, constants, fstatSync, opendirSync, openSync, readSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { MAC_FILE_CATEGORIES } from '../mac-sync-exchange'
import { MacSyncError, checkMacSyncPassphrase, macSyncLimits, openMacSyncText, sealMacSyncFile, type MacSyncLimits, type MacSyncRead, type SealOptions } from '../mac-sync-file'
import { refuseLinkSync, replaceFileDurably } from '../durable-write'
import { applyRemoteSnapshot, type SessionHost } from './apply-snapshot'
import type { BaseStore } from './bases'
import { hashOfSnapshot } from './bases'
import { FOLDER_PHRASE_MAX, folderSecret, newFolderCode, readFolderCode } from './folder-code'
import { cleanSnapshot } from './inbound-filter'
import { MAX_INVALID_PROOFS, MIN_AUTO_INTERVAL_MS, REFUSAL_MS } from './limits'
import type { MarkBook } from './marks'
import type { MarkStore } from './mark-store'
import type { SecretBox } from './secret-box'
import { commonCategories } from './session'
import { buildPatch, patchIsEmpty } from './patch'
import { snapshotOf, trackedViewOf, withheldSpaces } from './state-view'
import type { SyncStore } from './sync-store'
import { MarkTracker, TRACK_DELAY_MS } from './sync-tracker'

/** The name of a Mac's file in the folder: its identifier only, never the name of the Mac or of the person (§5.2). */
export const FOLDER_FILE = /^lucium-sync-([A-Za-z0-9_-]{1,64})\.json$/
export const folderFileName = (id: string): string => `lucium-sync-${id}.json`
/** Decision Q3: four Macs at most in a folder, this one included. */
export const MAX_FOLDER_MACS = 4
/** The most entries of the folder looked at: a folder with more is not one Lucium reads. */
export const MAX_FOLDER_ENTRIES = 10_000
/** The most files opened only to say whose they are, when the folder is refused: each costs a key derivation. */
export const MAX_LISTED_FILES = 8
/** §5.3: a reading every minute, never more often than every 15 s; and 30 s after a change of this Mac. */
export const FOLDER_INTERVAL_MS = 60_000
export const LOCAL_CHANGE_DELAY_MS = 30_000
/** Failed readings in a row after which Lucium stops reading on its own: the person closes what holds the folder, then asks. */
export const MAX_FOLDER_FAILURES = 3
const ID_BYTES = 16
const DEVICE_ID = /^[A-Za-z0-9_-]{1,64}$/

/** Why a request about the code, or about a conflict that cannot be undone any more, is refused; the page says it in words (`sync.folder-code-error.<kind>`), none of which holds a code. */
export type FolderCodeProblem = 'invalid' | 'locked' | 'not-empty' | 'held' | 'no-group' | 'conflict-gone'
export class FolderCodeError extends Error {
  constructor(readonly kind: FolderCodeProblem) {
    super(kind)
    this.name = 'FolderCodeError'
  }
}

export type { FolderFileReport, FolderFileState, FolderStatus, FolderView }

const emptyStatus = (state: FolderStatus['state'], at: number | null): FolderStatus => ({ state, read: 0, unreadable: 0, notDownloaded: 0, oldVersions: 0, files: [], wrote: false, at })

/** What reading one file of the folder gave, before any key is derived. */
export type FolderRead = { ok: true; bytes: Buffer } | { ok: false; reason: 'gone' | 'not-a-file' | 'too-large' | 'not-downloaded' }

/** The disk, as the folder needs it. The tests pass the real one (`nodeFolderFs`) or a spy over it. */
export interface FolderFs {
  /** Whether the path is a folder now. */
  isFolder(path: string): boolean
  /** The names in the folder, `MAX_FOLDER_ENTRIES` at most; null when it holds more. */
  list(path: string): string[] | null
  read(path: string, maxBytes: number): FolderRead
  /** Written whole beside it, then moved in place (durable-write.ts): never through a link. */
  write(path: string, text: string): void
}

const isMissing = (error: unknown): boolean => ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException | null)?.code ?? '')

export const nodeFolderFs: FolderFs = {
  isFolder(path) {
    try {
      return statSync(path).isDirectory()
    } catch (error) {
      if (isMissing(error)) return false
      throw error
    }
  },
  list(path) {
    const dir = opendirSync(path)
    try {
      const names: string[] = []
      for (let entry = dir.readSync(); entry !== null; entry = dir.readSync()) {
        if (names.length >= MAX_FOLDER_ENTRIES) return null
        names.push(entry.name)
      }
      return names
    } finally {
      dir.closeSync()
    }
  },
  read(path, maxBytes) {
    let fd: number
    try {
      // Windows has no O_NOFOLLOW: the look for a link refuses it there.
      refuseLinkSync(path)
      // No link followed; a pipe put under the name does not hold the process (O_NONBLOCK), and is refused below as not a file.
      fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code
      if (code === 'ENOENT') return { ok: false, reason: 'gone' }
      if (code === 'ELOOP' || code === 'EMLINK') return { ok: false, reason: 'not-a-file' }
      throw error
    }
    try {
      const info = fstatSync(fd)
      if (!info.isFile()) return { ok: false, reason: 'not-a-file' }
      if (info.size > maxBytes) return { ok: false, reason: 'too-large' }
      // A file that has a size and no block on the disk is one whose content is elsewhere (fetched on demand): reading it would wait for it. To be tried on a real Mac (card 7).
      // Windows reports no block for a small file kept inside the record of its folder entry (NTFS), so no file there is taken for a placeholder.
      if (process.platform !== 'win32' && info.size > 0 && info.blocks === 0) return { ok: false, reason: 'not-downloaded' }
      // Read to the end into a buffer of the size the look gave (and one byte more), never of the bound: a file that grew since the look is refused too, and what a hostile
      // file costs is what it weighs.
      const buffer = Buffer.alloc(info.size + 1)
      let length = 0
      for (;;) {
        const got = readSync(fd, buffer, length, buffer.length - length, null)
        if (got === 0) break
        length += got
        if (length > info.size) return { ok: false, reason: 'too-large' }
      }
      return { ok: true, bytes: buffer.subarray(0, length) }
    } finally {
      closeSync(fd)
    }
  },
  write(path, text) {
    replaceFileDurably(path, text)
  }
}

/** A timer the tests run by hand. */
export interface FolderTimers {
  set(run: () => void, ms: number): unknown
  clear(handle: unknown): void
}

const realTimers: FolderTimers = {
  set: (run, ms) => {
    const handle = setTimeout(run, ms)
    handle.unref?.()
    return handle
  },
  clear: (handle) => clearTimeout(handle as NodeJS.Timeout)
}

export interface MacFolderPorts {
  store: Pick<SyncStore, 'macFolder' | 'setMacFolderEnabled' | 'setMacFolderKeepPhrase' | 'setMacFolderSecret' | 'setMacFolderPath' | 'setMacFolderIdentity' | 'recordMacFolderWritten' | 'recordMacFolderSeen'>
  /** Seals the identifier of this Mac for the folder, and the phrase when the person asks to keep it (safeStorage on the Mac). */
  box: SecretBox
  /** The state of the normal windows; `apply` writes the patch of the synchronisation. */
  host: SessionHost
  /** Calls the listener when the state changed; answers how to stop. */
  subscribe: (listener: () => void) => () => void
  /** The book of marks of the folder (`mac-folder-marks.json`): its own, not the one of the iPhone. */
  marks: MarkStore
  bases: BaseStore
  /** The state of this run is not one to exchange (state-guard.ts): nothing is read or written, and no mark follows it. */
  stateHeld?: boolean
  deviceName: () => string
  now: () => number
  fs?: FolderFs
  timers?: FolderTimers
  /** The period of the reading; never under `MIN_AUTO_INTERVAL_MS`. */
  intervalMs?: number
  newId?: () => string
  /** The tests pass a cheap key derivation and smaller bounds. */
  seal?: SealOptions
  limits?: Partial<MacSyncLimits>
}

/** What is sealed to keep the group's secret: the code and its phrase, or the phrase of a group that has no code. */
type HeldSecret = { code: string; phrase: string | null } | { code: null; passphrase: string }

/** The secret a sealed text holds. Throws on anything else: what the keychain gives back is read like any other input. */
function readHeldSecret(text: string): { passphrase: string; code: string | null; phrase: string | null } {
  const held = JSON.parse(text) as Record<string, unknown>
  const { code, phrase, passphrase } = held
  if (typeof code === 'string' && readFolderCode(code) === code && (phrase === null || typeof phrase === 'string')) {
    return { passphrase: folderSecret(code, phrase === null ? null : checkMacSyncPassphrase(phrase)), code, phrase }
  }
  if (code === null && typeof passphrase === 'string') return { passphrase: checkMacSyncPassphrase(passphrase), code: null, phrase: null }
  throw new Error('the sealed secret is not one')
}

const sha = (bytes: Buffer | string): string => createHash('sha256').update(bytes).digest('hex')

/** A code or a kind only: the message of a failure of the disk holds the path, whose folder names say which service copies it. */
const failureCode = (error: unknown): string => (error instanceof MacSyncError ? error.kind : ((error as NodeJS.ErrnoException | null)?.code ?? (error as Error | null)?.name ?? typeof error))

/** Why opening a file failed, as the state of the file. The error's message is never kept: it may name a path, and a state is what the page shows. */
const stateOfError = (error: unknown): FolderFileState => {
  if (!(error instanceof MacSyncError)) return 'unreadable'
  if (error.newer) return 'newer'
  return error.kind === 'wrong-passphrase' ? 'wrong-passphrase' : 'unreadable'
}

export class MacFolderSync {
  private readonly fs: FolderFs
  private readonly timers: FolderTimers
  private passphrase: string | null = null
  /** The pairing code Lucium drew (docs/synchronisation.md §33.5), when the group is sealed with one; the phrase the person chose with it, or null for a group of the code alone. */
  private code: string | null = null
  private phrase: string | null = null
  /** Codes of the right form that opened nothing, since the last one that did; and until when new tries are refused. In memory only. */
  private wrongCodes = 0
  private codeLockedUntil = 0
  /** The person said a new group starts in this folder (the phrase was asked twice by the page). */
  private creating = false
  /** The phrase opened a file of the group at a reading. */
  private proven = false
  /** Moves with the folder, the phrase and the identity: a reading begun before takes, proves and writes nothing after. */
  private generation = 0
  /** What each file of another Mac gave, by the hash of its bytes: an unchanged file is not opened again (no scrypt, no loop on a wrong phrase). */
  private readonly known = new Map<string, { hash: string; report: FolderFileReport }>()
  /** The hash of the bytes of the file this Mac wrote last, and of what it held: nothing is written again while neither changed. */
  private ownBytesHash: string | null = null
  private ownContentHash: string | null = null
  private book: MarkBook | null = null
  private tracker: (MarkTracker & { book: MarkBook }) | null = null
  private unsubscribe: (() => void) | null = null
  private interval: unknown = null
  private soon: unknown = null
  private started = false
  private running: Promise<FolderStatus> | null = null
  /** The identifier that cannot be opened was said in the log (once, not at every reading). */
  private unreadableSaid = false
  /** The secret the keychain holds sealed, as it was before sealing: an unchanged one is not sealed again at every reading. */
  private sealedText: string | null = null
  /** A sealed secret that cannot be opened was said in the log (once, not at every reading). */
  private secretSaid = false
  private again = false
  /** Readings that failed in a row (card 2019); a reading that goes through, another folder or phrase, or the switch starts again from zero. */
  private failures = 0
  private last: FolderStatus = emptyStatus('off', null)
  /**
   * The changes that crossed and were settled, with the value set aside (« Comparer », « Rétablir »). In memory only: they hold titles and addresses, and nothing more is
   * written on this Mac for them.
   */
  private journal: SettledConflict[] = []
  /** The name each other Mac gives itself, by the line of the journal it is in. */
  private readonly conflictFrom = new Map<string, string>()
  /** Per Mac, how many entities of the file it last wrote are dated too far ahead of this clock to be taken. Kept as long as the file is. */
  private readonly ahead = new Map<string, number>()
  /** The files opened only to be named (`describe`), by the hash of their bytes. */
  private readonly listed = new Map<string, { hash: string; report: FolderFileReport }>()

  constructor(private readonly ports: MacFolderPorts) {
    this.fs = ports.fs ?? nodeFolderFs
    this.timers = ports.timers ?? realTimers
  }

  status(): FolderStatus {
    return { ...this.last, files: this.last.files.map((file) => ({ ...file })) }
  }

  hasPassphrase(): boolean {
    return this.passphrase !== null
  }

  /** Whether the switch is on; the keychain is not asked. */
  isOn(): boolean {
    return this.ports.store.macFolder().enabled
  }

  /** What the page of the settings draws. */
  view(): FolderView {
    const config = this.ports.store.macFolder()
    // While the switch is off the keychain is not asked for anything.
    const identity = config.enabled && config.sealedId !== null ? this.identityOf() : null
    const settled = this.conflicts()
    return {
      enabled: config.enabled,
      path: config.path,
      hasPassphrase: this.hasPassphrase(),
      hasCode: this.code !== null && this.passphrase !== null,
      keepPhrase: config.keepPhrase,
      phraseKept: config.sealedSecret !== null,
      codeLockedMs: this.ports.now() < this.codeLockedUntil ? this.codeLockedUntil - this.ports.now() : null,
      ownFile: identity?.kind === 'ok' ? folderFileName(identity.id) : null,
      status: this.status(),
      lastConflicts: settled.length === 0 ? null : { count: settled.length, at: Math.max(...settled.map((one) => one.settledAt)) }
    }
  }

  /** The snapshot of this Mac as it is now, without the locked spaces, or null when this Mac has no identity to mark a change with. */
  private snapshotNow(): { snapshot: SyncSnapshot; withheld: ReadonlySet<string> } | null {
    const me = this.identity()
    if (me === null) return null
    const state = this.ports.host.state()
    const book = this.bookOf(me)
    book.update(trackedViewOf(state), this.ports.now())
    const withheld = new Set(withheldSpaces(state, (spaceId) => this.ports.host.isSpaceLocked(spaceId)))
    return { snapshot: snapshotOf(state, book, { categories: new Set(MAC_FILE_CATEGORIES), withheld, base: null }), withheld }
  }

  /** What can still be compared: a thing that is gone since, or in a space locked since, is not told. */
  conflicts(): FolderConflict[] {
    if (this.journal.length === 0 || !this.ports.store.macFolder().enabled || this.ports.host.isAppLocked()) return []
    const now = this.snapshotNow()
    if (now === null) return []
    return this.journal
      .filter((one) => (one.kind === 'order' ? now.snapshot.order[one.entityId] : now.snapshot.entities[one.kind]?.[one.entityId]) !== undefined)
      .map((one) => ({ ...one, from: this.conflictFrom.get(one.id) ?? '', restore: one.restore !== null && removesOthers(one.restore) ? null : one.restore }))
  }

  /** « Rétablir cette version »: an ordinary change of this Mac, which the next file carries. False when it cannot be made any more; nothing is changed then. */
  restoreConflict(id: string): boolean {
    const change = this.conflicts().find((one) => one.id === id)?.restore
    const now = change ? this.snapshotNow() : null
    if (!change || now === null) return false
    const wanted = withRestored(now.snapshot, change)
    if (wanted === null) return false
    const patch = buildPatch(now.snapshot, wanted, now.withheld)
    if (!patchIsEmpty(patch)) this.ports.host.apply(patch)
    this.journal = removeFromJournal(this.journal, id)
    this.conflictFrom.delete(id)
    return true
  }

  private forgetConflicts(): void {
    this.journal = []
    this.conflictFrom.clear()
  }

  // ---------- what the person does (the page of card 5) ----------

  /** The switch. On, the marks follow the state and the folder is read at once and then every minute; off, every timer and listener stops and nothing is read or written. */
  setEnabled(enabled: boolean): void {
    this.ports.store.setMacFolderEnabled(enabled)
    if (!enabled) {
      this.halt()
      this.last = emptyStatus('off', this.ports.now())
      return
    }
    if (this.started) this.run()
  }

  /** The folder, as the dialog of the system gave it (`choose` answers null when the person cancelled). Nothing is read or written by choosing. */
  async chooseFolder(choose: () => Promise<string | null>): Promise<boolean> {
    const path = await choose()
    if (path === null) return false
    this.ports.store.setMacFolderPath(path)
    this.forgetFiles()
    this.forgetConflicts()
    this.proven = false
    if (this.started && this.ports.store.macFolder().enabled) this.trigger()
    return true
  }

  /**
   * The passphrase of the group, kept in memory only. `create`: the person starts a group in this folder (the page asked the phrase twice); a Mac that joins writes only once
   * its phrase opened a file of the group. Throws `MacSyncError('weak-passphrase')` for a short one (the message never holds it).
   */
  setPassphrase(passphrase: string, options: { create: boolean }): void {
    this.passphrase = checkMacSyncPassphrase(passphrase)
    this.code = null
    this.phrase = null
    this.creating = options.create
    this.proven = false
    this.forgetFiles()
    if (this.started && this.ports.store.macFolder().enabled) this.trigger()
  }

  /** The code as the sheet of the first Mac shows it, while this Mac holds it (it forgets it at the lock and at the quit, like a phrase). */
  shownCode(): string {
    if (this.passphrase === null || this.code === null) throw new FolderCodeError('no-group')
    return this.code
  }

  /**
   * The first Mac: a group starts in this folder with a code Lucium draws and the phrase the person typed once (a short or too long one is refused with nothing kept). Refused,
   * with nothing kept, when the folder already holds the files of a group. Answers the code.
   */
  async startGroup(phrase: string | null = null): Promise<string> {
    if (this.passphrase !== null) throw new FolderCodeError('held')
    const code = newFolderCode()
    this.takeCode(code, this.checkedPhrase(phrase), true)
    if ((await this.readNow()).state === 'not-joined') {
      this.forgetPassphrase()
      await this.readNow()
      throw new FolderCodeError('not-empty')
    }
    return code
  }

  /**
   * The second Mac: the code typed or pasted joins the group. Written only once it opened a file of the group (the rule of the phrase). A code of the right form that opens
   * nothing counts; at `MAX_INVALID_PROOFS` the Mac forgets it and refuses new tries for `REFUSAL_MS`.
   */
  async joinWithCode(input: string, phrase: string | null = null): Promise<void> {
    if (this.ports.now() < this.codeLockedUntil) throw new FolderCodeError('locked')
    const code = readFolderCode(input)
    if (code === null) throw new FolderCodeError('invalid')
    // A wrong code and a wrong phrase look the same from here (the seal opens nothing), and both count.
    this.takeCode(code, this.checkedPhrase(phrase), false)
    const status = await this.readNow()
    if (status.state === 'ok') {
      this.wrongCodes = 0
      return
    }
    if (status.state !== 'not-joined' || !status.files.some((file) => file.state === 'wrong-passphrase')) return
    if (++this.wrongCodes < MAX_INVALID_PROOFS) return
    this.wrongCodes = 0
    this.codeLockedUntil = this.ports.now() + REFUSAL_MS
    this.forgetPassphrase()
    await this.readNow()
  }

  /**
   * A new code for the group, from a Mac that is in it. This Mac seals with the new one from now on and writes at once; a Mac that still has the old one cannot open this
   * Mac's file until its person enters the new code, and this Mac cannot open theirs: nothing is lost on any of them, and the old code opens only files written before.
   */
  rotateCode(): string {
    if (this.passphrase === null || !this.proven) throw new FolderCodeError('no-group')
    const code = newFolderCode()
    this.passphrase = folderSecret(code, this.phrase)
    this.code = code
    this.creating = false
    // `proven` stays: this Mac is a member, and its new file is what the others will open with the new code.
    this.forgetFiles()
    // At once: a quit before the next reading must not bring the old code back.
    this.keep()
    if (this.started && this.ports.store.macFolder().enabled) this.trigger()
    return code
  }

  /** The phrase of a group, or null for the code alone. Throws `MacSyncError('weak-passphrase')` (the message never holds it) for one that is too short or too long. */
  private checkedPhrase(phrase: string | null): string | null {
    if (phrase === null) return null
    if (phrase.length > FOLDER_PHRASE_MAX) throw new MacSyncError('weak-passphrase', 'passphrase too long')
    return checkMacSyncPassphrase(phrase)
  }

  private takeCode(code: string, phrase: string | null, create: boolean): void {
    this.setPassphrase(folderSecret(code, phrase), { create })
    this.code = code
    this.phrase = phrase
  }

  /** The switch « keep the phrase »: on, the secret that opened the group is sealed now or at the reading that proves it; off, the sealed one is dropped. */
  setKeepPhrase(keep: boolean): void {
    this.ports.store.setMacFolderKeepPhrase(keep)
    this.sealedText = null
    if (keep) this.keep()
  }

  /** The person asked to forget (or leaves the group): from memory and from the disk, and the switch goes off, so nothing is kept again without being asked. */
  forgetSecret(): void {
    this.setKeepPhrase(false)
    this.forgetPassphrase()
    this.forgetConflicts()
  }

  /**
   * Forgets the passphrase from memory (the application locked, Lucium quits, or `forgetSecret`). Nothing is read or written until it is given again, or read back from the
   * keychain when the person asked Lucium to keep it.
   */
  forgetPassphrase(): void {
    this.sealedText = null
    this.passphrase = null
    this.code = null
    this.phrase = null
    this.creating = false
    this.proven = false
    this.forgetFiles()
  }

  /** A new identifier for this Mac (the way out of a clone): the old file is left as it is, the next one is written under the new name. */
  newIdentity(): void {
    this.makeIdentity()
    this.forgetFiles()
    if (this.tracker !== null) this.follow()
  }

  // ---------- when it reads (§5.3) ----------

  /** At the launch: does nothing while the switch is off. */
  start(): void {
    this.started = true
    if (this.ports.store.macFolder().enabled) this.run()
  }

  /** The lock of the application: locked, the phrase is forgotten; unlocked, the folder is read (and asks for the phrase again, unless the keychain holds it). */
  lockChanged(locked: boolean): void {
    if (locked) {
      this.forgetPassphrase()
      return
    }
    if (this.started && this.ports.store.macFolder().enabled) this.trigger()
  }

  /** At the quit. */
  dispose(): void {
    this.forgetPassphrase()
    this.halt()
    this.started = false
  }

  private run(): void {
    const timers = this.timers
    this.failures = 0
    this.follow()
    // 30 s after a change of this Mac (one reading for a burst of changes).
    this.unsubscribe ??= this.ports.subscribe(() => {
      if (this.soon !== null || this.failures >= MAX_FOLDER_FAILURES) return
      this.soon = timers.set(() => {
        this.soon = null
        this.trigger()
      }, LOCAL_CHANGE_DELAY_MS)
    })
    this.schedule()
    this.trigger()
  }

  /** The marks follow the state while the switch is on (sync-tracker.ts): a field gets the mark of the gesture, not of the reading that carries it away. */
  private follow(): void {
    if (this.ports.stateHeld === true) return
    const me = this.identity()
    if (me === null) return
    const book = this.bookOf(me)
    if (this.tracker !== null && this.tracker.book === book) return
    this.tracker?.halt()
    const tracker = new MarkTracker({
      state: () => this.ports.host.state(),
      subscribe: this.ports.subscribe,
      marks: book,
      save: () => this.saveMarks(),
      now: this.ports.now,
      setTimer: (run, ms) => this.timers.set(run, ms) as NodeJS.Timeout
    })
    this.tracker = Object.assign(tracker, { book })
    tracker.start()
  }

  private schedule(): void {
    if (this.interval !== null) this.timers.clear(this.interval)
    this.interval = this.timers.set(() => {
      this.interval = null
      this.trigger()
      this.schedule()
    }, Math.max(MIN_AUTO_INTERVAL_MS, this.ports.intervalMs ?? FOLDER_INTERVAL_MS))
  }

  private halt(): void {
    this.tracker?.halt()
    this.tracker = null
    this.unsubscribe?.()
    this.unsubscribe = null
    if (this.interval !== null) this.timers.clear(this.interval)
    if (this.soon !== null) this.timers.clear(this.soon)
    this.interval = null
    this.soon = null
  }

  /** One reading at a time (one scrypt at a time): a reading asked during another runs once after it. */
  private trigger(): void {
    if (this.failures < MAX_FOLDER_FAILURES) void this.retry()
  }

  /** A reading whose failure is only said (the log, and the state the page draws): the one asked by the person, stopped or not, and those Lucium starts. */
  async retry(): Promise<void> {
    await this.readNow().catch((error: unknown) => console.error('[mac-folder] the reading of the folder failed:', failureCode(error)))
  }

  /** After a reading: too many failures in a row stop the timers, a reading that goes through sets the minute going again. */
  private countReading(failed: boolean): void {
    this.failures = failed ? this.failures + 1 : 0
    if (this.failures >= MAX_FOLDER_FAILURES) {
      if (this.interval !== null) this.timers.clear(this.interval)
      if (this.soon !== null) this.timers.clear(this.soon)
      this.interval = null
      this.soon = null
    } else if (this.unsubscribe !== null && this.interval === null) this.schedule()
  }

  /** Reads the folder now (or after the reading under way) and answers where it stands. */
  async readNow(): Promise<FolderStatus> {
    if (this.running !== null) {
      this.again = true
      return this.running
    }
    this.running = (async () => {
      try {
        let status = await this.cycle()
        while (this.again) {
          this.again = false
          status = await this.cycle()
        }
        this.countReading(false)
        return status
      } catch (error) {
        this.countReading(true)
        // Said on the page too (and still thrown): the state of the reading before would pass for the state now.
        this.last = { ...emptyStatus('failed', this.ports.now()), code: failureCode(error), ...(this.failures >= MAX_FOLDER_FAILURES ? { stopped: true } : {}) }
        throw error
      } finally {
        this.running = null
      }
    })()
    return this.running
  }

  // ---------- the secret the keychain keeps ----------

  /** Seals the secret, only one that opened the group (a typo is never kept). A refusal of the keychain leaves nothing kept, which the page says. */
  private keep(): void {
    const config = this.ports.store.macFolder()
    if (!config.keepPhrase || !this.proven || this.passphrase === null) return
    const held: HeldSecret = this.code === null ? { code: null, passphrase: this.passphrase } : { code: this.code, phrase: this.phrase }
    const text = JSON.stringify(held)
    if (text === this.sealedText && config.sealedSecret !== null) return
    let sealed: string | null = null
    try {
      if (this.ports.box.available()) sealed = this.ports.box.seal(Buffer.from(text, 'utf8')).toString('base64')
    } catch (error) {
      console.warn('[mac-folder] the keychain did not seal the phrase; it is not kept:', failureCode(error))
    }
    this.ports.store.setMacFolderSecret(sealed)
    this.sealedText = sealed === null ? null : text
  }

  /** Reads the kept secret back into memory. One that does not open stays on disk (a keychain may refuse once) and the page asks for the phrase. */
  private recall(): void {
    const sealed = this.ports.store.macFolder().sealedSecret
    if (sealed === null || !this.ports.box.available()) return
    try {
      const text = this.ports.box.open(Buffer.from(sealed, 'base64')).toString('utf8')
      const held = readHeldSecret(text)
      this.passphrase = held.passphrase
      this.code = held.code
      this.phrase = held.phrase
      this.creating = false
      this.sealedText = text
      this.secretSaid = false
    } catch (error) {
      // The message of a parse would quote the secret: the kind of the error only.
      if (!this.secretSaid) console.warn('[mac-folder] the phrase kept in the keychain cannot be read back:', failureCode(error))
      this.secretSaid = true
    }
  }

  // ---------- the identity ----------

  private forgetFiles(): void {
    this.generation++
    this.failures = 0
    this.known.clear()
    this.ahead.clear()
    this.listed.clear()
    this.ownBytesHash = null
    this.ownContentHash = null
  }

  private makeIdentity(): string {
    const id = this.ports.newId?.() ?? randomBytes(ID_BYTES).toString('base64url')
    if (!DEVICE_ID.test(id)) throw new Error('an identifier is not a file name')
    this.ports.store.setMacFolderIdentity(this.ports.box.seal(Buffer.from(id, 'utf8')).toString('base64'))
    this.book = null
    return id
  }

  /**
   * The identifier of this Mac for the folder, opened from its sealed form; a first one when there is none. A sealed identifier this Mac cannot open is NOT replaced: it
   * may be a profile copied from another Mac (that Mac keeps its file) or a keychain made again (the file under the old identifier is this Mac's own), and a new
   * identifier made on the spot leaves a file in the folder that counts as one of the four and that nobody knows to remove. The person asks for it (`newIdentity`).
   */
  private identityOf(): { kind: 'ok'; id: string } | { kind: 'no-keychain' } | { kind: 'unreadable' } {
    if (!this.ports.box.available()) return { kind: 'no-keychain' }
    const sealed = this.ports.store.macFolder().sealedId
    if (sealed === null) return { kind: 'ok', id: this.makeIdentity() }
    try {
      const id = this.ports.box.open(Buffer.from(sealed, 'base64')).toString('utf8')
      if (!DEVICE_ID.test(id)) throw new Error('the identifier opened is not one')
      this.unreadableSaid = false
      return { kind: 'ok', id }
    } catch (error) {
      if (!this.unreadableSaid) console.warn('[mac-folder] the identifier of the folder cannot be opened on this Mac; nothing is read or written until a new one is asked for:', (error as Error).message)
      this.unreadableSaid = true
      return { kind: 'unreadable' }
    }
  }

  private identity(): string | null {
    const one = this.identityOf()
    return one.kind === 'ok' ? one.id : null
  }

  private bookOf(id: string): MarkBook {
    if (this.book === null || this.book.device !== id) this.book = this.ports.marks.load(id)
    return this.book
  }

  private saveMarks(): void {
    if (this.book !== null) this.ports.marks.save(this.book)
  }

  // ---------- one reading ----------

  private limits(): MacSyncLimits {
    return macSyncLimits(this.ports.limits)
  }

  private async open(bytes: Buffer, passphrase: string, base: MacSyncRead['snapshot'] | null): Promise<MacSyncRead> {
    return openMacSyncText(bytes.toString('utf8'), passphrase, { now: this.ports.now(), base, limits: this.limits() })
  }

  private async cycle(): Promise<FolderStatus> {
    const now = this.ports.now()
    const config = this.ports.store.macFolder()
    const stop = (state: FolderStatus['state']): FolderStatus => (this.last = emptyStatus(state, now))
    // The switch, the folder, the phrase: nothing at all is touched on the disk before all three are there.
    if (!config.enabled) return stop('off')
    if (this.ports.stateHeld === true) return (this.last = { ...emptyStatus('failed', now), code: 'state-held' })
    if (config.path === null) return stop('no-folder')
    if (this.passphrase === null && config.keepPhrase && !this.ports.host.isAppLocked()) this.recall()
    const passphrase = this.passphrase
    if (passphrase === null) return stop('no-passphrase')
    if (this.ports.host.isAppLocked()) return stop('app-locked')
    const folder = config.path
    const generation = this.generation
    if (!this.fs.isFolder(folder)) return stop('folder-missing')
    const identity = this.identityOf()
    if (identity.kind === 'no-keychain') return stop('no-keychain')
    if (identity.kind === 'unreadable') return this.refuse('identity-unreadable', folder, this.idsOf(this.fs.list(folder) ?? []), passphrase, now)
    const me = identity.id
    // An identity made again (a copied profile): the marks follow the book of the new one.
    if (this.tracker !== null) this.follow()

    const names = this.fs.list(folder)
    if (names === null) return stop('too-many-files')
    const ids = this.idsOf(names)
    const others = ids.filter((id) => id !== me).sort()
    if (others.length > MAX_FOLDER_MACS - 1) return this.refuse('too-many-files', folder, ids.filter((id) => id !== me).sort(), passphrase, now)
    const limits = this.limits()

    // This Mac's own file: its bytes are what this Mac wrote last, or they are opened to see whether another Mac writes under the same identity.
    const ownPath = this.pathIn(folder, me)
    const own = ids.includes(me) ? this.fs.read(ownPath, limits.fileBytes) : null
    if (own?.ok === true && sha(own.bytes) !== this.ownBytesHash) {
      try {
        const mine = await this.open(own.bytes, passphrase, null)
        if (mine.mac.id !== me) throw new MacSyncError('invalid-content', 'written under another name')
        // §7 abuse 3: newer than the last file this Mac wrote, so another Mac writes under this identity.
        if (mine.sequence > this.ports.store.macFolder().sequence) {
          console.warn('[mac-folder] a file under the identifier of this Mac is newer than the last one it wrote: another Mac uses this identity; nothing is written')
          return stop('clone')
        }
        if (generation === this.generation) this.proven = true
      } catch (error) {
        // Another phrase, or not a file of ours: it proves nothing, and it is written over once the phrase is proven by another file.
        console.warn('[mac-folder] the file of this Mac in the folder does not open:', error instanceof MacSyncError ? error.kind : (error as Error).message)
      }
    }

    const files: FolderFileReport[] = []
    for (const id of others) if (this.stillAllowed(passphrase, generation)) files.push(await this.readOne(folder, me, id, passphrase, limits.fileBytes, generation))
    const count = (state: FolderFileState): number => files.filter((file) => file.state === state).length

    // Written only by a Mac whose phrase opened a file of the group, or that the person made the first of a group in a folder where there is none.
    const groupEmpty = others.length === 0 && own === null
    const wrote = this.stillAllowed(passphrase, generation) && (this.proven || (this.creating && groupEmpty)) ? await this.writeOwn(folder, me, passphrase, own, generation) : false
    if (this.stillAllowed(passphrase, generation)) this.keep()
    const clockAhead = others.reduce((sum, id) => sum + (this.ahead.get(id) ?? 0), 0)
    this.last = {
      ...(clockAhead > 0 ? { clockAhead } : {}),
      state: this.proven || (this.creating && groupEmpty) ? 'ok' : 'not-joined',
      read: count('read'),
      unreadable: count('unreadable') + count('wrong-passphrase'),
      notDownloaded: count('not-downloaded'),
      oldVersions: count('old-version'),
      files,
      wrote,
      at: now
    }
    return this.status()
  }

  /**
   * The switch is still on, the phrase was not forgotten (a lock, the quit, another phrase), the folder is the same and the application is not locked since the reading
   * began: a scrypt in flight does not carry it past them.
   */
  private stillAllowed(passphrase: string, generation: number): boolean {
    return generation === this.generation && this.ports.store.macFolder().enabled && this.passphrase === passphrase && !this.ports.host.isAppLocked()
  }

  private idsOf(names: readonly string[]): string[] {
    return names.map((name) => FOLDER_FILE.exec(name)?.[1]).filter((id): id is string => id !== undefined)
  }

  /** A folder refused as it is still says whose its files are, so that the person knows which one to take off (Lucium removes none). */
  private async refuse(state: FolderStatus['state'], folder: string, ids: readonly string[], passphrase: string, now: number): Promise<FolderStatus> {
    const files: FolderFileReport[] = []
    const generation = this.generation
    for (const id of [...ids].sort().slice(0, MAX_LISTED_FILES)) if (this.stillAllowed(passphrase, generation)) files.push(await this.describe(folder, id, passphrase))
    this.last = { ...emptyStatus(state, now), files }
    return this.status()
  }

  private async describe(folder: string, id: string, passphrase: string): Promise<FolderFileReport> {
    const read = this.readOther(folder, id, this.limits().fileBytes)
    if (!read.ok) return { id, state: read.reason === 'not-downloaded' ? 'not-downloaded' : 'unreadable' }
    const hash = sha(read.bytes)
    const known = this.listed.get(id)
    if (known !== undefined && known.hash === hash) return { ...known.report }
    let report: FolderFileReport
    try {
      const file = await this.open(read.bytes, passphrase, null)
      report = { id, state: 'listed', name: file.mac.name, sequence: file.sequence, writtenAt: file.writtenAt }
    } catch (error) {
      console.warn(`[mac-folder] the file of ${id} is not opened:`, error instanceof MacSyncError ? error.kind : (error as Error).name)
      report = { id, state: stateOfError(error) }
    }
    this.listed.set(id, { hash, report })
    return { ...report }
  }

  /** `<folder>/lucium-sync-<id>.json`, and nowhere else: every id here passed `FOLDER_FILE` (a name read) or `DEVICE_ID` (this Mac's, `makeIdentity` and `identity`). */
  private pathIn(folder: string, id: string): string {
    return join(folder, folderFileName(id))
  }

  /**
   * The file of another device. A refusal of the disk (Windows: held open by another process, the other computer on a share) is that file's alone: the others are read and
   * this Mac's is written. Not for this Mac's own file: written over unread, a clone would not be seen.
   */
  private readOther(folder: string, id: string, maxBytes: number): FolderRead | { ok: false; reason: 'refused' } {
    try {
      return this.fs.read(this.pathIn(folder, id), maxBytes)
    } catch (error) {
      console.warn(`[mac-folder] the disk refuses the file of ${id}:`, failureCode(error))
      return { ok: false, reason: 'refused' }
    }
  }

  private async readOne(folder: string, me: string, id: string, passphrase: string, maxBytes: number, generation: number): Promise<FolderFileReport> {
    const read = this.readOther(folder, id, maxBytes)
    if (!read.ok) {
      this.known.delete(id)
      this.ahead.delete(id)
      return { id, state: read.reason === 'not-downloaded' ? 'not-downloaded' : 'unreadable' }
    }
    const hash = sha(read.bytes)
    const known = this.known.get(id)
    if (known !== undefined && known.hash === hash) return { ...known.report }
    this.ahead.delete(id)
    const { report, final } = await this.takeOne(me, id, read.bytes, passphrase, generation)
    // What is kept is the answer about these bytes. A file that was not taken for a reason of this Mac (the phrase forgotten meanwhile, the state or the base that could not
    // be written) is tried again at the next reading, without the file having to change.
    if (final) this.known.set(id, { hash, report })
    return { ...report }
  }

  /**
   * Opens the file of another Mac and, when it is newer than the last one taken from it, merges it into this Mac (apply-snapshot.ts). `final`: the state is the answer for
   * these bytes, whoever reads them again; false when the file was not taken because of this Mac (see `readOne`).
   */
  private async takeOne(me: string, id: string, bytes: Buffer, passphrase: string, generation: number): Promise<{ report: FolderFileReport; final: boolean }> {
    const now = this.ports.now()
    const base = this.ports.bases.get(id, now)?.snapshot ?? null
    let file: MacSyncRead
    try {
      file = await this.open(bytes, passphrase, base)
    } catch (error) {
      console.warn(`[mac-folder] the file of ${id} is not read:`, error instanceof MacSyncError ? error.kind : (error as Error).message)
      return { report: { id, state: stateOfError(error) }, final: true }
    }
    // The key derivation took a moment: the phrase forgotten meanwhile (by hand), or a lock, stops it before anything of the file is taken.
    if (!this.stillAllowed(passphrase, generation)) return { report: { id, state: 'unreadable' }, final: false }
    // A file under one Mac's name and written by another is not taken: the sequence of one would stand for the other.
    if (file.mac.id !== id) {
      console.warn(`[mac-folder] the file of ${id} was written by another Mac`)
      return { report: { id, state: 'unreadable' }, final: true }
    }
    this.proven = true
    // Already left out when the file was opened (inbound-filter): said all the same, or a change made on the other Mac just never shows.
    this.ahead.set(id, file.refused.filter((one) => one.reason === 'future-mark').length)
    const said = { id, name: file.mac.name, sequence: file.sequence, writtenAt: file.writtenAt }
    const seen = this.ports.store.macFolder().seen[id]
    // §7 abuse 3: an older file put back (a copy of the folder, a version kept by a tool) would undo what the newer one said.
    if (seen !== undefined && file.sequence < seen) return { report: { ...said, state: 'old-version' }, final: true }
    // Already taken (the same file, read again after a launch): nothing to do.
    if (seen !== undefined && file.sequence === seen) return { report: { ...said, state: 'read' }, final: true }
    const common = commonCategories(new Set(MAC_FILE_CATEGORIES), file.categories)
    if (common.size === 0) return { report: { ...said, state: 'unreadable' }, final: true }

    // `me`, the identifier this reading began with: another one asked for during the key derivation is not the one the marks of this reading belong to.
    const book = this.bookOf(me)
    const state = this.ports.host.state()
    book.update(trackedViewOf(state), now)
    const withheld = withheldSpaces(state, (spaceId) => this.ports.host.isSpaceLocked(spaceId))
    const local = cleanSnapshot(snapshotOf(state, book, { categories: common, withheld: new Set(withheld), base }), now, base).snapshot
    const applied = await applyRemoteSnapshot(
      // Nobody answers on the other side: the digest is this Mac's own. The base kept is what the other Mac wrote: it does not take this merge.
      { peerId: id, base, local, withheld, remote: file.snapshot, remoteWithheld: new Set(file.withheld), common, confirm: async (digest) => digest, baseAfter: 'remote' },
      {
        host: this.ports.host,
        marks: book,
        saveMarks: () => this.saveMarks(),
        bases: this.ports.bases,
        now: this.ports.now,
        onRefused: (peer, refused) => {
          this.ahead.set(peer, (this.ahead.get(peer) ?? 0) + refused.filter((one) => one.reason === 'future-mark').length)
          console.warn(`[mac-folder] ${refused.length} entities of ${peer} were not taken (${[...new Set(refused.map((one) => one.reason))].join(', ')})`)
        }
      }
    )
    if (!applied.ok) {
      console.warn(`[mac-folder] the file of ${id} was not taken: ${applied.code}`)
      // `bad-message` is the file's own fault and stays so; the others (`locked`, `internal`: the base or the marks could not be written) are this Mac's, and may pass.
      return { report: { ...said, state: 'unreadable' }, final: applied.code === 'bad-message' }
    }
    if (applied.conflicts.length > 0) {
      const settled = settleConflicts({ conflicts: applied.conflicts, local, remote: applied.remote, merged: applied.merged, now, peer: 'mac' })
      this.journal = addToJournal(this.journal, settled, now)
      for (const one of settled) this.conflictFrom.set(one.id, file.mac.name)
    }
    this.ports.store.recordMacFolderSeen(id, file.sequence)
    return { report: { ...said, state: 'read' }, final: true }
  }

  /** Writes this Mac's file when what it holds changed, or when the file in the folder is not the one this Mac wrote last. */
  private async writeOwn(folder: string, me: string, passphrase: string, own: ReturnType<FolderFs['read']> | null, generation: number): Promise<boolean> {
    const now = this.ports.now()
    const state = this.ports.host.state()
    const book = this.bookOf(me)
    book.update(trackedViewOf(state), now)
    this.saveMarks()
    const withheld = withheldSpaces(state, (spaceId) => this.ports.host.isSpaceLocked(spaceId))
    const frozen = cleanSnapshot(snapshotOf(state, book, { categories: new Set(MAC_FILE_CATEGORIES), withheld: new Set(withheld), base: null }), now, null)
    if (frozen.refused.length > 0) console.warn(`[mac-folder] ${frozen.refused.length} entities were left out of the file (${[...new Set(frozen.refused.map((one) => one.reason))].join(', ')})`)
    const contentHash = sha(`${hashOfSnapshot(frozen.snapshot)}\n${withheld.join('\n')}`)
    const unchangedOnDisk = own?.ok === true && sha(own.bytes) === this.ownBytesHash
    if (contentHash === this.ownContentHash && unchangedOnDisk) return false
    // The number is taken before the file is written: a write that fails leaves a gap, never a file whose number this Mac does not know (it would take it for a clone).
    const sequence = this.ports.store.macFolder().sequence + 1
    this.ports.store.recordMacFolderWritten(sequence)
    const text = await sealMacSyncFile(
      { mac: { id: me, name: this.ports.deviceName() }, sequence, writtenAt: now, categories: [...MAC_FILE_CATEGORIES], withheld, snapshot: frozen.snapshot },
      passphrase,
      { ...this.ports.seal, limits: this.limits() }
    )
    // The key derivation took a moment: a lock that came meanwhile stops the write, and so does a space that was locked meanwhile (its content is in the file just sealed:
    // the file is not written, and the next reading makes another).
    if (!this.stillAllowed(passphrase, generation)) return false
    const withheldNow = withheldSpaces(this.ports.host.state(), (spaceId) => this.ports.host.isSpaceLocked(spaceId))
    if (withheldNow.join('\n') !== withheld.join('\n')) return false
    this.fs.write(this.pathIn(folder, me), text)
    this.ownBytesHash = sha(text)
    this.ownContentHash = contentHash
    // Its own file, sealed with this phrase, is now a file of the group.
    this.proven = true
    return true
  }
}

/** The delay of the marks, for a test that runs the timers by hand. */
export const MARKS_DELAY_MS = TRACK_DELAY_MS
