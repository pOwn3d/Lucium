// Applying the snapshot of another device (docs/synchronisation.md §8, steps « check » to « apply »), without the channel: what came in is checked for its form, held to
// the categories both devices share, cleaned entity by entity, merged with the frozen snapshot of this device on the base, and, once the other side agrees on the digest of
// the merged snapshot, written as a patch; the marks and the base follow. The session (session.ts) hands it what it received and a `confirm` that exchanges the digests over
// the channel; the steps before (hello, freeze, parts) and after (`commit`, `bye`) stay there. Nothing is written before `confirm` answers with the same digest.

import { canonicalJson } from '@shared/sync-canonical'
import { mergeSnapshots, type SyncConflict } from '@shared/sync-merge'
import { parseSnapshot, type SyncSnapshot } from '@shared/sync-snapshot'
import type { SyncCategory } from '@shared/sync-ipc'
import type { SidebarState } from '@shared/model'
import type { SyncPatch } from '@shared/sidebar-sync'
import { TODAY_TAB_KIND } from '@shared/sync-today'
import type { ErrorCode } from './error-codes'
import type { BaseStore } from './bases'
import { hashOfSnapshot } from './bases'
import { cleanSnapshot, isKnownSearchTemplate } from './inbound-filter'
import { asideOf, type MarkBook } from './marks'
import { buildPatch, patchIsEmpty } from './patch'
import { baseOf, follows, kindIsExchanged, onlyExchanged, trackedViewOf } from './state-view'

/** What a session needs of the state of the device. */
export interface SessionHost {
  state(): SidebarState
  /** Writes the patch (the action `sync/apply`), synchronously. */
  apply(patch: SyncPatch): void
  isSpaceLocked(spaceId: string): boolean
  isAppLocked(): boolean
  /** Makes a copy of the session before many removals; false when it could not be written. */
  keepCopy?(): boolean
}

/** A Today tab that the other device closed while it was the one selected in its space here (§27.5, [Q11]): it is archived and the neighbour is shown. */
export interface ClosedShownTab {
  id: string
  spaceId: string
  /** The space was the one on screen: the person was looking at the tab. */
  onScreen: boolean
}

/** The tabs of `patch` that were selected in their space before it was applied and are gone after it: what the line « Fermé sur l'iPhone » is said about. */
export function shownTabsClosed(before: SidebarState, after: SidebarState, patch: SyncPatch): ClosedShownTab[] {
  const closing = new Set(patch.removals.filter((removal) => removal.kind === TODAY_TAB_KIND).map((removal) => removal.id))
  const present = new Set(after.tabs.map((tab) => tab.id))
  return Object.entries(before.activeTabBySpace)
    .filter(([, id]) => id !== null && closing.has(id) && !present.has(id))
    .map(([spaceId, id]) => ({ id: id as string, spaceId, onScreen: spaceId === before.activeSpaceId }))
}

/** What applying a remote snapshot needs of the device: a subset of what a session needs (`SessionDeps`), none of it about the channel. */
export interface ApplyDeps {
  host: SessionHost
  marks: MarkBook
  saveMarks: () => void
  bases: BaseStore
  now: () => number
  merge?: typeof mergeSnapshots
  /** What was refused of what came in, for the log. */
  onRefused?: (peerId: string, refused: Array<{ kind: string; id: string; reason: string }>) => void
  /** A Today tab the other device closed was the selected one of its space here (§27.5, [Q11]). */
  onShownTabsClosed?: (peerId: string, tabs: ClosedShownTab[]) => void
}

/** The two snapshots to merge and what goes with them. */
export interface RemoteSnapshot {
  /** The device the snapshot comes from: the base is saved under its id, and the callbacks name it. */
  peerId: string
  /** The base both devices hold, or null when they hold none in common. */
  base: SyncSnapshot | null
  /** The snapshot this device froze (and sent): the patch is what differs between it and the merged one. */
  local: SyncSnapshot
  /** The spaces this device set aside (locked) in its snapshot. */
  withheld: readonly string[]
  /** The snapshot of the other device as it came in: its form is checked here. */
  remote: unknown
  /** The spaces the other device set aside in its snapshot. */
  remoteWithheld: ReadonlySet<string>
  /** The categories both devices share: what is outside them is refused. */
  common: ReadonlySet<SyncCategory>
  /** Hands the digest of the merged snapshot to the other side and gives back the one it reached; another digest is a `divergence`, and nothing is written. */
  confirm: (digest: string) => Promise<string>
  /**
   * What is kept as the base of the two devices once the patch is written. `merged` (a session): both sides write the same merged snapshot, so it is what they hold in
   * common. `remote` (a file between two Macs): only this side merges, the other still holds what it sent; keeping the merged snapshot would make everything only this side
   * has look deleted by the other at its next file.
   */
  baseAfter?: 'merged' | 'remote'
}

export type AppliedSnapshot =
  | { ok: true; digest: string; applied: boolean; conflicts: SyncConflict[]; refused: number; todayTabsReceived: number; /** What the other device gave once cleaned, and what the merge made of both: the lines of the conflicts are written from them. */ remote: SyncSnapshot; merged: SyncSnapshot }
  | { ok: false; code: ErrorCode; detail: string }

/**
 * Checks, merges and writes the snapshot of another device. A failure is returned with its code before anything is written, except `internal`, which says the state was
 * written and the base or the marks could not be. An error thrown by `confirm` (the channel closed, the other device ended the session) is passed on as it is.
 */
/** From this many removals in one session, the session is copied before they are applied; so it is for the removal of one space, whose pinned tabs go with it. */
export const REMOVALS_WORTH_A_COPY = 5

export async function applyRemoteSnapshot(input: RemoteSnapshot, deps: ApplyDeps): Promise<AppliedSnapshot> {
  const { peerId, base, local, withheld, common } = input
  const merge = deps.merge ?? mergeSnapshots

  // check
  const form = parseSnapshot(JSON.parse(canonicalJson(input.remote)))
  if ('problem' in form) return { ok: false, code: 'bad-message', detail: `the snapshot is not well formed: ${form.problem}` }
  const exchanged = onlyExchanged(form.snapshot, common)
  if (exchanged.refused.length > 0) deps.onRefused?.(peerId, exchanged.refused)
  const cleaned = cleanSnapshot(exchanged.snapshot, deps.now(), base)
  if (cleaned.refused.length > 0) deps.onRefused?.(peerId, cleaned.refused)

  // merge, compare
  const aside = new Set([...withheld, ...input.remoteWithheld])
  const merged = merge(base, local, cleaned.snapshot, [...aside])
  const digest = hashOfSnapshot(merged.snapshot)
  if ((await input.confirm(digest)) !== digest) return { ok: false, code: 'divergence', detail: 'the two devices do not reach the same merged snapshot: nothing is written' }

  // apply
  if (deps.host.isAppLocked()) return { ok: false, code: 'locked', detail: 'the application locked before anything was written' }
  const patch = buildPatch(local, merged.snapshot, aside)
  // An engine of search of one's own stays on this device (§10.3): it is not sent, and the engine the other device has does not replace it. The engine is whatever the
  // state holds now, not what it held at the freeze: the person may have typed one meanwhile.
  if (Object.hasOwn(patch.settings, 'searchUrlTemplate') && !isKnownSearchTemplate((deps.host.state().settings as unknown as Record<string, unknown>)['searchUrlTemplate'])) delete patch.settings['searchUrlTemplate']
  // Many entities about to go at once: a copy of the session is made first, and nothing is applied when it cannot be.
  if ((patch.removals.length >= REMOVALS_WORTH_A_COPY || patch.removals.some((one) => one.kind === 'space')) && deps.host.keepCopy?.() === false) return { ok: false, code: 'internal', detail: 'the copy of the session could not be made before the removals: nothing is written' }
  if (!patchIsEmpty(patch)) {
    const before = deps.host.state()
    deps.host.apply(patch)
    const closed = shownTabsClosed(before, deps.host.state(), patch)
    if (closed.length > 0) deps.onShownTabsClosed?.(peerId, closed)
  }
  deps.marks.adopt(merged.snapshot, follows, (kind) => kindIsExchanged(kind, common), asideOf(trackedViewOf(deps.host.state()), aside))
  try {
    deps.bases.save(peerId, baseOf(input.baseAfter === 'remote' ? cleaned.snapshot : merged.snapshot), deps.now())
    deps.saveMarks()
  } catch (error) {
    console.error('[sync] the base or the marks could not be written after the state was:', error)
    return { ok: false, code: 'internal', detail: 'the base could not be written' }
  }
  return { ok: true, digest, applied: !patchIsEmpty(patch), conflicts: merged.conflicts, refused: cleaned.refused.length, todayTabsReceived: patch.upserts.filter((one) => one.kind === TODAY_TAB_KIND && one.create).length, remote: cleaned.snapshot, merged: merged.snapshot }
}
