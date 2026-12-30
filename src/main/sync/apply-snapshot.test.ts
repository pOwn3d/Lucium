// The core of a session without its channel (apply-snapshot.ts): the merge vectors shared with LuciumKit (ios/Contracts/sync-merge-vectors.json) are played through it, and
// each way it refuses is shown to write nothing (or, for the base, to say it).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { SidebarState } from '@shared/model'
import type { SyncPatch } from '@shared/sidebar-sync'
import { sameJson } from '@shared/sync-canonical'
import { SYNC_CATEGORIES, type SyncCategory } from '@shared/sync-ipc'
import { mergeSnapshots, type SyncConflict } from '@shared/sync-merge'
import { parseSnapshot, type SyncSnapshot } from '@shared/sync-snapshot'
import { tempDir } from '../temp-dir'
import { applyRemoteSnapshot, REMOVALS_WORTH_A_COPY, type ApplyDeps, type RemoteSnapshot } from './apply-snapshot'
import { BaseStore, hashOfSnapshot } from './bases'
import { MarkBook } from './marks'
import { NOW, stateOf } from './session-rig.test-support'
import { baseOf } from './state-view'

interface MergeCase {
  name: string
  base: SyncSnapshot | null
  local: SyncSnapshot
  remote: SyncSnapshot
  withheld: string[]
  expect: { entities: SyncSnapshot['entities']; tombstones: SyncSnapshot['tombstones']; conflicts: SyncConflict[] }
}

const vectors = JSON.parse(readFileSync(join(__dirname, '../../../ios/Contracts/sync-merge-vectors.json'), 'utf8')) as { cases: MergeCase[] }

/** The other device of the vectors: its marks end in `-phone`. */
const PEER = 'phone'
const ALL: ReadonlySet<SyncCategory> = new Set(SYNC_CATEGORIES)

const read = (snapshot: SyncSnapshot): SyncSnapshot => {
  const parsed = parseSnapshot(snapshot)
  if ('problem' in parsed) throw new Error(parsed.problem)
  return parsed.snapshot
}

/** A device whose state does not move: what is applied is recorded, not reduced, so that any vector can be played on it. */
function device(): { deps: ApplyDeps; patches: SyncPatch[]; saves: () => number; lock: () => void; bases: BaseStore; marks: MarkBook } {
  const state: SidebarState = stateOf({})
  const patches: SyncPatch[] = []
  let saves = 0
  let locked = false
  const bases = new BaseStore(tempDir('lucium-apply-snapshot-'))
  const marks = new MarkBook('mac')
  const deps: ApplyDeps = {
    host: { state: () => state, apply: (patch) => void patches.push(patch), isSpaceLocked: () => false, isAppLocked: () => locked },
    marks,
    saveMarks: () => void saves++,
    bases,
    now: () => NOW
  }
  return { deps, patches, saves: () => saves, lock: () => void (locked = true), bases, marks }
}

/** The first vector: the other device renamed a space, nothing else differs. */
const renamed = vectors.cases.find((c) => c.name === 'one side changes a field: it is taken') as MergeCase

const inputOf = (c: MergeCase, over: Partial<RemoteSnapshot> = {}): RemoteSnapshot => ({
  peerId: PEER,
  base: c.base === null ? null : read(c.base),
  local: read(c.local),
  withheld: c.withheld,
  remote: c.remote,
  remoteWithheld: new Set(),
  common: ALL,
  confirm: async (digest) => digest,
  ...over
})

describe('applyRemoteSnapshot: the merge vectors played through the core', () => {
  it('merges the frozen snapshot with what is left of the remote one, and reaches the result of the vector when the checks leave it whole', async () => {
    expect(vectors.cases.length).toBeGreaterThanOrEqual(30)
    let whole = 0
    for (const c of vectors.cases) {
      const d = device()
      const input = inputOf(c)
      const calls: Array<{ args: Parameters<typeof mergeSnapshots>; result: ReturnType<typeof mergeSnapshots> }> = []
      const merge: typeof mergeSnapshots = (...args) => {
        const result = mergeSnapshots(...args)
        calls.push({ args, result })
        return result
      }
      const confirmed: string[] = []
      const save = vi.spyOn(d.bases, 'save')
      const confirm = async (digest: string): Promise<string> => {
        confirmed.push(digest)
        return digest
      }
      const result = await applyRemoteSnapshot({ ...input, confirm }, { ...d.deps, merge })
      expect(result.ok, c.name).toBe(true)
      expect(calls, c.name).toHaveLength(1)
      const [{ args, result: merged }] = calls as [(typeof calls)[number]]
      // The base and the frozen snapshot go to the merge as they are; the spaces set aside are the vector's.
      expect(args[0], c.name).toBe(input.base)
      expect(args[1], c.name).toBe(input.local)
      expect(args[3], c.name).toEqual(c.withheld)
      // The digest handed over is the one of the merged snapshot, and the base kept is the one it makes.
      expect(confirmed, c.name).toEqual([hashOfSnapshot(merged.snapshot)])
      expect(save, c.name).toHaveBeenCalledWith(PEER, baseOf(merged.snapshot), NOW)
      if (!result.ok) continue
      expect(result.digest, c.name).toBe(confirmed[0])
      expect(result.conflicts, c.name).toEqual(merged.conflicts)
      if (!sameJson(args[2], read(c.remote))) continue
      whole++
      expect(merged.snapshot.entities, c.name).toEqual(c.expect.entities)
      expect(merged.snapshot.tombstones, c.name).toEqual(c.expect.tombstones)
      expect(result.conflicts, c.name).toEqual(c.expect.conflicts)
    }
    // Vectors the checks change say nothing of the merge: enough of them must cross untouched for this test to hold it.
    expect(whole).toBeGreaterThanOrEqual(5)
  })

  it('writes the patch, the marks and the base of a change of the other device', async () => {
    const d = device()
    const result = await applyRemoteSnapshot(inputOf(renamed), d.deps)
    expect(result).toMatchObject({ ok: true, applied: true, conflicts: renamed.expect.conflicts, refused: 0, todayTabsReceived: 0 })
    expect(d.patches).toHaveLength(1)
    expect(d.patches[0]?.upserts).toEqual([expect.objectContaining({ kind: 'space', id: 's1', create: false, fields: { name: 'Boulot' } })])
    expect(d.saves()).toBe(1)
    expect(d.bases.get(PEER, NOW)).not.toBeNull()
  })
})

describe('applyRemoteSnapshot: what it refuses', () => {
  it('writes nothing when the other side reaches another digest', async () => {
    const d = device()
    const marksBefore = JSON.stringify(d.marks.toJSON())
    const result = await applyRemoteSnapshot(inputOf(renamed, { confirm: async () => 'another digest' }), d.deps)
    expect(result).toMatchObject({ ok: false, code: 'divergence' })
    expect(d.patches).toEqual([])
    expect(d.saves()).toBe(0)
    expect(d.bases.get(PEER, NOW)).toBeNull()
    expect(JSON.stringify(d.marks.toJSON())).toBe(marksBefore)
  })

  it('writes nothing when the application locked while the digests were exchanged', async () => {
    const d = device()
    const confirm = async (digest: string): Promise<string> => {
      d.lock()
      return digest
    }
    const result = await applyRemoteSnapshot(inputOf(renamed, { confirm }), d.deps)
    expect(result).toMatchObject({ ok: false, code: 'locked' })
    expect(d.patches).toEqual([])
    expect(d.saves()).toBe(0)
    expect(d.bases.get(PEER, NOW)).toBeNull()
  })

  it('refuses a snapshot that is not well formed before merging or confirming anything', async () => {
    const d = device()
    const merge = vi.fn(mergeSnapshots)
    const confirm = vi.fn(async (digest: string) => digest)
    const result = await applyRemoteSnapshot(inputOf(renamed, { remote: { entities: 3 }, confirm }), { ...d.deps, merge })
    expect(result).toMatchObject({ ok: false, code: 'bad-message' })
    expect(merge).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
    expect(d.patches).toEqual([])
  })

  it('leaves out what is outside the common categories, and says it', async () => {
    const d = device()
    const refused: Array<Array<{ kind: string; id: string; reason: string }>> = []
    const merge = vi.fn(mergeSnapshots)
    const remote = read(renamed.remote)
    const withSetting: SyncSnapshot = { ...remote, entities: { ...remote.entities, setting: { httpsUpgrade: { fields: { value: false }, stamps: { value: '1790000000005-0000-phone' } } } } }
    const result = await applyRemoteSnapshot(inputOf(renamed, { remote: withSetting, common: new Set<SyncCategory>(['structure']) }), { ...d.deps, merge, onRefused: (_peer, list) => void refused.push(list) })
    expect(result).toMatchObject({ ok: true })
    expect(refused).toEqual([[{ kind: 'setting', id: 'httpsUpgrade', reason: 'not-synced' }]])
    expect(merge.mock.calls[0]?.[2].entities['setting']).toBeUndefined()
    expect(d.patches[0]?.settings).toEqual({})
  })

  it('says `internal` and logs it when the base cannot be written after the state was', async () => {
    const d = device()
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(d.bases, 'save').mockImplementation(() => {
      throw new Error('the disk is full')
    })
    const result = await applyRemoteSnapshot(inputOf(renamed), d.deps)
    expect(result).toMatchObject({ ok: false, code: 'internal' })
    expect(d.patches).toHaveLength(1)
    expect(d.saves()).toBe(0)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('could not be written'), expect.anything())
    log.mockRestore()
  })
})

describe('many removals at once', () => {
  const spaces = Object.fromEntries(Array.from({ length: REMOVALS_WORTH_A_COPY }, (_, i) => [`s${i}`, { fields: { name: `S${i}` }, stamps: {} }]))
  const local = { ...read(renamed.local), entities: { space: spaces } } as unknown as SyncSnapshot
  const emptied: typeof mergeSnapshots = () => ({ snapshot: { ...local, entities: {} }, conflicts: [] })

  it.each([[true, 1], [false, 0]])('are applied only once the session is copied (copy written: %s)', async (written, applied) => {
    const d = device()
    const keepCopy = vi.fn(() => written)
    const result = await applyRemoteSnapshot(inputOf(renamed, { local }), { ...d.deps, host: { ...d.deps.host, keepCopy }, merge: emptied })
    expect(keepCopy).toHaveBeenCalledTimes(1)
    expect(result.ok).toBe(written)
    expect(d.patches).toHaveLength(applied)
  })

  it('are copied from the first one when it is a space, whose pinned tabs go with it, and not for one other removal', async () => {
    for (const [kind, copies] of [['space', 1], ['favorite', 0]] as const) {
      const d = device()
      const keepCopy = vi.fn(() => true)
      const one = { ...read(renamed.local), entities: { [kind]: { only: { fields: { name: 'Only' }, stamps: {} } } } } as unknown as SyncSnapshot
      const gone: typeof mergeSnapshots = () => ({ snapshot: { ...one, entities: {} }, conflicts: [] })
      await applyRemoteSnapshot(inputOf(renamed, { local: one }), { ...d.deps, host: { ...d.deps.host, keepCopy }, merge: gone })
      expect(d.patches, kind).toHaveLength(1)
      expect(keepCopy, kind).toHaveBeenCalledTimes(copies)
    }
  })
})
