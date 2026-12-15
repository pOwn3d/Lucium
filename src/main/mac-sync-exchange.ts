// "Exporter pour un autre Mac…" and "Fusionner depuis un fichier…" without the windows: the rules of the two gestures (docs/synchronisation.md, « Entre deux Mac, par un
// fichier »). The file itself is mac-sync-file.ts, the merge is the core of a session (sync/apply-snapshot.ts), the dialogs are shell/mac-sync-menu.ts. No Electron here,
// so that every rule is tested against real files and a real cipher.
//
// By hand only: nothing here watches a folder, reads on a timer or opens a connection. A merge reaches the state through the patch of the synchronisation (`sync/apply`,
// the same door as a session with the iPhone) and never through `state/restore`, which replaces the whole state: a merge only adds what the other Mac has and takes what
// it changed or deleted since the last file of it that this Mac merged; what only this Mac has stays (the three-way merge, shared/sync-merge.ts).
//
// What the Mac keeps for it, apart from state.json (`mac-sync.json`, `mac-sync-marks.json`, `sync-base-<id>.json`): its own identifier, the sequence of the last file it
// wrote, and the sequence of the last file it merged from each other Mac. Its marks are its own book, not the one of the iPhone's session, which may be switched off.

import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import type { SidebarState } from '@shared/model'
import { restoreRefusal } from '@shared/lock'
import { SYNC_CATEGORIES, type SyncCategory } from '@shared/sync-ipc'
import { mergeSnapshots, type SyncConflict } from '@shared/sync-merge'
import type { SyncSnapshot } from '@shared/sync-snapshot'
import { replaceFileDurably } from './durable-write'
import { MacSyncError, readMacSyncFile, writeMacSyncFile, checkMacSyncPassphrase, type MacSyncErrorKind, type MacSyncLimits, type SealOptions } from './mac-sync-file'
import { readTextBounded, setAsideOrHold, SMALL_FILE_MAX_BYTES } from './persist'
import { applyRemoteSnapshot, type SessionHost } from './sync/apply-snapshot'
import type { BaseStore } from './sync/bases'
import { cleanSnapshot } from './sync/inbound-filter'
import type { MarkStore } from './sync/mark-store'
import { commonCategories } from './sync/session'
import { snapshotOf, trackedViewOf, withheldSpaces } from './sync/state-view'

/**
 * What a file between two Mac carries: the spaces, folders, tabs and favorites. The archive and the Today tabs hang on a space and travel with it only when the person ticks
 * them for the iPhone; the settings are the person's to share, not a file's to carry. A file with more categories than this is read for these only.
 */
export const MAC_FILE_CATEGORIES: readonly SyncCategory[] = SYNC_CATEGORIES.filter((category) => category === 'structure')

/** How many wrong passphrases are tried before a file is given up on (each one costs a key derivation). */
export const MAC_PASSPHRASE_TRIES = 5
/** The most other Macs whose last sequence is remembered. */
const MAX_SEEN = 64
const DEVICE_ID = /^[A-Za-z0-9_-]{1,64}$/
const LEDGER_VERSION = 1

interface LedgerFile {
  version: number
  id: string
  /** The sequence of the last file this Mac wrote. */
  sequence: number
  /** The sequence of the last file merged from each other Mac. */
  seen: Record<string, number>
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The identity of this Mac for files, and the sequences it has written and seen. Holds no secret: an identifier made at random, and numbers. */
export class MacSyncLedger {
  private data: LedgerFile | null = null

  constructor(
    private readonly path: string,
    private readonly newId: () => string = () => randomBytes(16).toString('base64url')
  ) {}

  private load(): LedgerFile {
    if (this.data !== null) return this.data
    if (existsSync(this.path)) {
      try {
        const raw: unknown = JSON.parse(readTextBounded(this.path, SMALL_FILE_MAX_BYTES))
        if (!isRecord(raw) || raw['version'] !== LEDGER_VERSION || typeof raw['id'] !== 'string' || !DEVICE_ID.test(raw['id']) || !Number.isSafeInteger(raw['sequence']) || (raw['sequence'] as number) < 0 || !isRecord(raw['seen'])) {
          throw new Error('not the ledger of this version')
        }
        const seen: Record<string, number> = {}
        for (const [mac, sequence] of Object.entries(raw['seen'])) if (DEVICE_ID.test(mac) && Number.isSafeInteger(sequence) && (sequence as number) >= 0) seen[mac] = sequence as number
        this.data = { version: LEDGER_VERSION, id: raw['id'], sequence: raw['sequence'] as number, seen }
        return this.data
      } catch (error) {
        // Moved aside and told: the Mac then has a new identifier, and files it merged before are merged again (a merge of a file already merged changes nothing).
        setAsideOrHold(this.path, error, 'mac-sync')
      }
    }
    this.data = { version: LEDGER_VERSION, id: this.newId(), sequence: 0, seen: {} }
    return this.data
  }

  private save(): void {
    replaceFileDurably(this.path, `${JSON.stringify(this.load())}\n`)
  }

  get id(): string {
    return this.load().id
  }

  /** The sequence the next file of this Mac carries. */
  nextSequence(): number {
    return this.load().sequence + 1
  }

  lastSeen(macId: string): number | null {
    return this.load().seen[macId] ?? null
  }

  recordWritten(sequence: number): void {
    const data = this.load()
    data.sequence = Math.max(data.sequence, sequence)
    this.save()
  }

  recordSeen(macId: string, sequence: number): void {
    const data = this.load()
    data.seen[macId] = Math.max(data.seen[macId] ?? 0, sequence)
    // Bounded: the Macs seen longest ago are forgotten first (an object keeps its keys in the order they were first added).
    for (const old of Object.keys(data.seen).slice(0, Math.max(0, Object.keys(data.seen).length - MAX_SEEN))) delete data.seen[old]
    this.save()
  }
}

/** What both gestures need of this Mac. */
export interface MacSyncPorts {
  /** The state of every normal window; `apply` writes the patch of a synchronisation (never a restore). */
  host: SessionHost
  ledger: MacSyncLedger
  marks: MarkStore
  bases: BaseStore
  /** The name this Mac gives itself in the file (what the other Mac shows). */
  deviceName: () => string
  now: () => number
  /** The locked spaces now (lock.ts). */
  lockedSpaces: () => readonly string[]
  /** The copy of state.json made before a merge (persist.ts `backUpBeforeRestore`): null when made, or the reason it could not be. */
  backUpState: () => string | null
  /** The tests pass a cheap key derivation and smaller bounds. */
  seal?: SealOptions
  limits?: Partial<MacSyncLimits>
}

/**
 * Why nothing was written or merged. `refused` carries the sentence of the lock (`detail`); `backup-failed` the reason the copy of the state could not be made; `unreadable` the
 * reason the system gave for the file; `incomplete` says the state was merged but the base, the marks or the sequence of the file could not be written.
 */
export type MacSyncRefusal = MacSyncErrorKind | 'app-locked' | 'own-file' | 'no-common-category' | 'too-many-tries' | 'unreadable' | 'refused' | 'backup-failed' | 'incomplete'

export type ExportOutcome =
  | { ok: true; spaces: number; tabs: number; sequence: number }
  | { ok: false; kind: MacSyncRefusal; detail?: string }

const countOf = (snapshot: SyncSnapshot, kind: string): number => Object.keys(snapshot.entities[kind] ?? {}).length

/**
 * Writes the file for another Mac at `path` (the one the person chose), sealed with `passphrase`. The spaces a lock holds shut are left out and named as set aside, so that
 * the other Mac does not take their absence for a deletion. Throws what `writeMacSyncFile` and the disk throw for the write itself; a refusal is returned.
 */
export async function writeForAnotherMac(ports: MacSyncPorts, path: string, passphrase: string): Promise<ExportOutcome> {
  try {
    checkMacSyncPassphrase(passphrase)
  } catch (error) {
    if (error instanceof MacSyncError) return { ok: false, kind: error.kind }
    throw error
  }
  if (ports.host.isAppLocked()) return { ok: false, kind: 'app-locked' }
  const now = ports.now()
  const state: SidebarState = ports.host.state()
  const marks = ports.marks.load(ports.ledger.id)
  // The book is brought up to the state: what changed since it last looked takes a mark of now, so that the other Mac can tell which side changed a field last.
  marks.update(trackedViewOf(state), now)
  ports.marks.save(marks)
  const withheld = withheldSpaces(state, (spaceId) => ports.host.isSpaceLocked(spaceId))
  const frozen = cleanSnapshot(snapshotOf(state, marks, { categories: new Set(MAC_FILE_CATEGORIES), withheld: new Set(withheld), base: null }), now, null)
  if (frozen.refused.length > 0) console.warn(`[mac-sync] ${frozen.refused.length} entities were left out of the file (${[...new Set(frozen.refused.map((one) => one.reason))].join(', ')})`)
  const sequence = ports.ledger.nextSequence()
  await writeMacSyncFile(
    path,
    { mac: { id: ports.ledger.id, name: ports.deviceName() }, sequence, writtenAt: now, categories: [...MAC_FILE_CATEGORIES], withheld, snapshot: frozen.snapshot },
    passphrase,
    { ...ports.seal, ...(ports.limits !== undefined ? { limits: ports.limits } : {}) }
  )
  // Written first, noted after: a file that was not written must not use up its number.
  ports.ledger.recordWritten(sequence)
  return { ok: true, spaces: countOf(frozen.snapshot, 'space'), tabs: countOf(frozen.snapshot, 'tab'), sequence }
}

/** What the person is shown before anything is changed. */
export interface MergeSummary {
  /** The name the other Mac gave itself. */
  macName: string
  writtenAt: number
  /** What the file holds. */
  spaces: number
  tabs: number
  /** What both Macs changed: the most recent change is kept. */
  conflicts: number
  /** What this Mac has and the merge takes away, because the other Mac deleted it since the last file merged from it (0 for a first file). */
  removed: number
}

export interface MergeHooks {
  /** The passphrase of the file, or null when the person gives up. `wrongBefore`: the last one was not the right one; `triesLeft` is how many remain. */
  askPassphrase: (wrongBefore: boolean, triesLeft: number) => Promise<string | null>
  /** Shows the summary and asks. Nothing has been changed when it is asked. */
  confirm: (summary: MergeSummary) => Promise<boolean>
}

export type MergeOutcome =
  | { ok: true; macName: string; applied: boolean; conflicts: number; spaces: number; tabs: number }
  | { ok: false; kind: MacSyncRefusal | 'cancelled'; detail?: string }

const removedBy = (local: SyncSnapshot, merged: SyncSnapshot): number => {
  let removed = 0
  for (const [kind, byId] of Object.entries(local.entities)) for (const id of Object.keys(byId)) if (merged.entities[kind]?.[id] === undefined) removed++
  return removed
}

type MacSyncRead = Awaited<ReturnType<typeof readMacSyncFile>>
type OpenStep = { ok: true; read: MacSyncRead; phrase: string } | { ok: false; outcome: MergeOutcome }

/** A file that could not be read, as an outcome: its own reason when it is one of the file (`MacSyncError`), the system's otherwise (no such file, no right to read). */
function unreadable(error: unknown, context: string): { ok: false; outcome: MergeOutcome } {
  if (error instanceof MacSyncError) return { ok: false, outcome: { ok: false, kind: error.kind } }
  // The reason holds the path, never the passphrase.
  console.error(`[mac-sync] ${context}:`, error)
  return { ok: false, outcome: { ok: false, kind: 'unreadable', detail: String((error as Error).message ?? error) } }
}

/** Asks for the passphrase until the file opens: a wrong one is asked again (`MAC_PASSPHRASE_TRIES` in all), a file that is not right is refused at the first try. */
async function openWithTries(path: string, hooks: MergeHooks, options: Parameters<typeof readMacSyncFile>[2]): Promise<OpenStep> {
  for (let tries = 0; tries < MAC_PASSPHRASE_TRIES; tries++) {
    const asked = await hooks.askPassphrase(tries > 0, MAC_PASSPHRASE_TRIES - tries)
    if (asked === null) return { ok: false, outcome: { ok: false, kind: 'cancelled' } }
    try {
      return { ok: true, read: await readMacSyncFile(path, asked, options), phrase: asked }
    } catch (error) {
      if (!(error instanceof MacSyncError && error.kind === 'wrong-passphrase')) return unreadable(error, 'the file could not be read')
    }
  }
  return { ok: false, outcome: { ok: false, kind: 'too-many-tries' } }
}

/** The same file read again with the phrase that opened it (the base is known once the first reading said which Mac wrote it). */
async function readAgain(path: string, phrase: string, options: Parameters<typeof readMacSyncFile>[2]): Promise<OpenStep> {
  try {
    return { ok: true, read: await readMacSyncFile(path, phrase, options), phrase }
  } catch (error) {
    return unreadable(error, 'the file could not be read a second time')
  }
}

/**
 * Merges the file at `path` into this Mac. In this order: the refusals (the application or a space is locked), the passphrase (`MAC_PASSPHRASE_TRIES` tries), the summary and the
 * question, then, only once the person said yes, the lock again (it may have come meanwhile), the copy of the state, and the patch. A cancelled question, a lock or a copy that
 * fails leave everything as it was. The sequence of the file is noted once it is merged, so that an older file of that Mac is not taken for a newer one.
 */
export async function mergeFromMacFile(ports: MacSyncPorts, path: string, hooks: MergeHooks): Promise<MergeOutcome> {
  if (ports.host.isAppLocked()) return { ok: false, kind: 'app-locked' }
  const locked = restoreRefusal(ports.lockedSpaces())
  if (locked !== null) return { ok: false, kind: 'refused', detail: locked }
  const now = ports.now()
  const open = { now, lastSeen: (macId: string) => ports.ledger.lastSeen(macId), ...(ports.limits !== undefined ? { limits: ports.limits } : {}) }

  // The passphrase: a wrong one is asked again, a file that is not right is refused at the first try.
  const opened = await openWithTries(path, hooks, open)
  if (!opened.ok) return opened.outcome
  let file = opened.read
  if (file.mac.id === ports.ledger.id) return { ok: false, kind: 'own-file' }
  const peerId = file.mac.id

  // The base of the two Macs is known once the file says who wrote it: an entity refused for its marks stands as the base holds it, so it is read again with it.
  const base = ports.bases.get(peerId, now)?.snapshot ?? null
  if (base !== null && file.refused.length > 0) {
    const again = await readAgain(path, opened.phrase, { ...open, base })
    if (!again.ok) return again.outcome
    file = again.read
  }
  const common = commonCategories(new Set(MAC_FILE_CATEGORIES), file.categories)
  if (common.size === 0) return { ok: false, kind: 'no-common-category' }

  // What this Mac holds now, frozen as a session freezes it.
  const state = ports.host.state()
  const marks = ports.marks.load(ports.ledger.id)
  marks.update(trackedViewOf(state), now)
  const withheld = withheldSpaces(state, (spaceId) => ports.host.isSpaceLocked(spaceId))
  const frozen = cleanSnapshot(snapshotOf(state, marks, { categories: common, withheld: new Set(withheld), base }), now, base)
  if (frozen.refused.length > 0) console.warn(`[mac-sync] ${frozen.refused.length} entities of this Mac were not offered to the merge (${[...new Set(frozen.refused.map((one) => one.reason))].join(', ')})`)
  const local = frozen.snapshot

  // The merge runs once, inside the core, and what it finds is what the person is shown: `confirm` is the one place where the question is asked, after the merge and before
  // anything is written (the core writes nothing until it answers).
  let conflicts: SyncConflict[] = []
  let removed = 0
  // What stopped the merge from inside `confirm` (a closure: a plain variable would be narrowed to null below).
  const held: { stopped: MergeOutcome | null } = { stopped: null }
  const merge: typeof mergeSnapshots = (...args) => {
    const merged = mergeSnapshots(...args)
    conflicts = merged.conflicts
    removed = removedBy(local, merged.snapshot)
    return merged
  }
  const confirm = async (digest: string): Promise<string> => {
    const summary: MergeSummary = { macName: file.mac.name, writtenAt: file.writtenAt, spaces: countOf(file.snapshot, 'space'), tabs: countOf(file.snapshot, 'tab'), conflicts: conflicts.length, removed }
    if (!(await hooks.confirm(summary))) {
      held.stopped = { ok: false, kind: 'cancelled' }
      return ''
    }
    // Asked again now that the person said yes: a lock may have come while the question was open.
    const again = restoreRefusal(ports.lockedSpaces())
    if (again !== null) {
      held.stopped = { ok: false, kind: 'refused', detail: again }
      return ''
    }
    const failure = ports.backUpState()
    if (failure !== null) {
      console.error(`[mac-sync] no copy of the current state (${failure}); nothing merged`)
      held.stopped = { ok: false, kind: 'backup-failed', detail: failure }
      return ''
    }
    return digest
  }
  const applied = await applyRemoteSnapshot(
    // The other Mac does not take this merge: the base is what it sent, so that what only this Mac has is never taken for a deletion at its next file.
    { peerId, base, local, withheld, remote: file.snapshot, remoteWithheld: new Set(file.withheld), common, confirm, baseAfter: 'remote' },
    {
      host: ports.host,
      marks,
      saveMarks: () => ports.marks.save(marks),
      bases: ports.bases,
      now: ports.now,
      merge,
      onRefused: (id, refused) => console.warn(`[mac-sync] ${refused.length} entities of ${id} were not taken (${[...new Set(refused.map((one) => one.reason))].join(', ')})`)
    }
  )
  if (held.stopped !== null) return held.stopped
  if (!applied.ok) {
    console.warn(`[mac-sync] the merge ended: ${applied.code}: ${applied.detail}`)
    if (applied.code === 'locked') return { ok: false, kind: 'app-locked' }
    // `internal`: the state was written and the base or the marks were not; the next file of that Mac starts from an older base, which is only less exact.
    if (applied.code === 'internal') return { ok: false, kind: 'incomplete' }
    return { ok: false, kind: 'invalid-content' }
  }
  try {
    ports.ledger.recordSeen(peerId, file.sequence)
  } catch (error) {
    console.error('[mac-sync] the sequence of the file could not be noted:', error)
    return { ok: false, kind: 'incomplete' }
  }
  return { ok: true, macName: file.mac.name, applied: applied.applied, conflicts: applied.conflicts.length, spaces: countOf(file.snapshot, 'space'), tabs: countOf(file.snapshot, 'tab') }
}
