// The marks of the synchronisation (docs/synchronisation.md §9.2, §11.5): one mark per field, made by a hybrid logical clock the moment the device sees the field change.
// A mark is `<ms on 13 digits>-<counter on 4 lower-case hexadecimal digits>-<device id>`, compared as text. The clock never goes back and never falls behind a mark it
// has seen: `observe` is told every mark that comes in, so that what the person does next is later than what the other device did before.
//
// The book keeps, for each field of each entity, the hash of the value it last saw and the mark it gave. `update` compares the state as it is with the book: a field whose
// hash changed gets a new mark, a field that went gets one too (a removed field has a mark), an entity that went leaves a tombstone, a list whose order changed gets
// a new mark. What the book holds is only hashes and marks: no address, no title, nothing the person wrote.
//
// What the book follows is the synchronised class and the unknown fields of an entity: never the seeds (the page a pinned tab is on changes with each navigation and is
// noise) and never the local fields. It follows every category, ticked or not: an entity must not look deleted because its category was unticked for a while.

import { createHash } from 'node:crypto'
import { canonicalJson, compareUtf16 } from '@shared/sync-canonical'
import { TODAY_TAB_KIND } from '@shared/sync-today'
import { ZERO_STAMP, compareStamps, type SyncSnapshot } from '@shared/sync-snapshot'
import { STAMP_FUTURE_REFUSE_MS, TOMBSTONE_DAYS } from './limits'

const DAY_MS = 86_400_000

interface Clock {
  ms: number
  counter: number
}

/** The largest time thirteen digits hold: a mark is `<ms on 13 digits>-…`, and one with more digits is not a mark (§9.2). */
const MAX_MS = 9_999_999_999_999

/** The list keys are made of the kind they order (`spaces`, `folders:<space>:<parent>`, `tabs:<space>:<folder>`, `today:<space>`, `favorites:<profile>`): the kind, or null for a key of no kind this version knows. */
export function listKindOf(key: string): 'space' | 'folder' | 'tab' | 'todayTab' | 'favorite' | null {
  const head = key.split(':')[0]
  return head === 'spaces' ? 'space' : head === 'folders' ? 'folder' : head === 'tabs' ? 'tab' : head === 'today' ? 'todayTab' : head === 'favorites' ? 'favorite' : null
}

const pad = (ms: number, counter: number, device: string): string => `${String(ms).padStart(13, '0')}-${counter.toString(16).padStart(4, '0')}-${device}`

function parse(stamp: string): Clock | null {
  const match = /^([0-9]{13})-([0-9a-f]{4})-/.exec(stamp)
  return match === null ? null : { ms: Number(match[1]), counter: Number.parseInt(match[2] as string, 16) }
}

/** The device identifier of a mark (what follows `<ms>-<counter>-`), or null for a text that is not a mark. */
const deviceOf = (stamp: string): string | null => (/^[0-9]{13}-[0-9a-f]{4}-/.test(stamp) ? stamp.slice(19) : null)

/** The hybrid logical clock of one device. */
export class Hlc {
  /**
   * `peer`: the latest time (ms) of a mark that came in from another device, kept with the clock (review n° 35). The time of day alone cannot tell a clock that WAS wrong and
   * was put right (the marks of this device are ahead of it, and every other device refuses them: review n° 18) from a clock that IS wrong and went back (the marks are right,
   * the time of day is behind). The other device can: its marks are made at its own time. A mark that came in is never more than a week ahead of what this device's clock said
   * when it came (§9.3), so what is kept here is a bound the other device set, not one it can push.
   */
  constructor(
    private readonly device: string,
    private last: Clock = { ms: 0, counter: 0 },
    private peer = 0
  ) {}

  /** The time the marks are measured against: the time of day, or the latest mark seen from another device when the time of day is behind it. */
  reference(now: number): number {
    return Math.max(now, this.peer)
  }

  /** The latest time of a mark that came in from another device, or 0. */
  peerSeen(): number {
    return this.peer
  }

  /**
   * The next mark: the time of day, or one tick after the last mark made or seen when the time of day is not ahead of it. A clock more than a week ahead of the time of
   * day, or at the end of what thirteen digits hold, was wrong (the time of day was put right since, or the file was spoilt): every other device refuses marks that far ahead
   * (§9.3), so staying on them would shut this device out of the synchronisation for ever. It starts over from the time of day.
   */
  next(now: number): string {
    // Measured against the time of day, or against the other device when it is ahead of it: a clock put back by more than a week no longer takes the marks back with it
    // (review n° 35), while marks that are ahead of both are still the ones of a clock that was wrong (review n° 18).
    const reference = this.reference(now)
    if (this.last.ms > reference + STAMP_FUTURE_REFUSE_MS || this.last.ms >= MAX_MS) this.last = { ms: 0, counter: 0 }
    if (reference > this.last.ms) this.last = { ms: reference, counter: 0 }
    else if (this.last.counter >= 0xffff) this.last = { ms: this.last.ms + 1, counter: 0 }
    else this.last = { ms: this.last.ms, counter: this.last.counter + 1 }
    return pad(this.last.ms, this.last.counter, this.device)
  }

  /** A mark that came in: the clock is never behind it. */
  observe(stamp: string): void {
    const seen = parse(stamp)
    if (seen !== null && deviceOf(stamp) !== this.device) this.peer = Math.max(this.peer, seen.ms)
    if (seen !== null && (seen.ms > this.last.ms || (seen.ms === this.last.ms && seen.counter > this.last.counter))) this.last = seen
  }

  state(): Clock {
    return { ...this.last }
  }
}

/** What the state holds, as the book reads it: every synchronised entity with its synchronised fields, and the order of every list. */
export interface TrackedView {
  entities: Record<string, Record<string, Record<string, unknown>>>
  order: Record<string, string[]>
}

interface FieldMark {
  /** The hash of the value, or null when the field is gone (its mark stays: a removal is a change). */
  hash: string | null
  stamp: string
}

/**
 * The format of the file. 2 (card 508): the book also holds the Today tabs that are admitted to the shared set (§27.3, kind `todayTab`): the shape is the one of 1, but a
 * version that reads a 2 and does not know the kind would drop those marks without a word and, when the file is read again by a newer one, read every admitted tab as new.
 * It does not know the format, so it sets the file aside and starts a book of its own (the case of a base that is lost, §11.8) instead.
 */
export const MARKS_VERSION = 2

export interface MarksFile {
  version: typeof MARKS_VERSION
  /** `peer`: the latest time of a mark seen from another device (review n° 35); absent in a file that has none. */
  clock: Clock & { peer?: number }
  entities: Record<string, Record<string, Record<string, FieldMark>>>
  tombstones: Record<string, Record<string, string>>
  orders: Record<string, { hash: string; stamp: string }>
  /**
   * Card 652: the Today tabs of `entities.todayTab` that this device received from the other one (adopted), as opposed to those it admitted itself (§27.4: the cap of 200
   * counts only the latter). Optional and still version 2: an older reader ignores the key and sees every tab of the shared set as admitted (what it always did), and a file
   * without the key is read as one where every tab was admitted here (nothing is lost, the cap is only stricter until those tabs close).
   */
  adopted?: string[]
}

const hashOf = (value: unknown): string => createHash('sha256').update(canonicalJson(value)).digest('hex').slice(0, 16)

export class MarkBook {
  readonly clock: Hlc
  private entities: MarksFile['entities']
  private tombstones: MarksFile['tombstones']
  private orders: MarksFile['orders']
  /** The ids of the Today tabs of the shared set that came from the other device; always a subset of `entities.todayTab`. */
  private adopted: Set<string>

  constructor(
    readonly device: string,
    file: MarksFile | null = null
  ) {
    const peer = file?.clock.peer
    this.clock = new Hlc(device, file?.clock, typeof peer === 'number' && Number.isFinite(peer) && peer >= 0 ? peer : 0)
    this.entities = file?.entities ?? {}
    this.tombstones = file?.tombstones ?? {}
    this.orders = file?.orders ?? {}
    this.adopted = new Set(file?.adopted ?? [])
    this.pruneAdopted()
  }

  /**
   * A book that holds the state as it is and claims none of it: every field and list has the zero mark, so whatever another device says of the same thing wins, and
   * no tombstone says anything went. For a state that is not the person's (state-guard.ts): it must not count as their last gesture.
   */
  static unspoken(device: string, view: TrackedView): MarkBook {
    const entities: MarksFile['entities'] = {}
    for (const [kind, byId] of Object.entries(view.entities)) {
      entities[kind] = Object.fromEntries(Object.entries(byId).map(([id, fields]) => [id, Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, { hash: hashOf(value), stamp: ZERO_STAMP }]))]))
    }
    const orders = Object.fromEntries(Object.entries(view.order).map(([key, ids]) => [key, { hash: hashOf(ids), stamp: ZERO_STAMP }]))
    return new MarkBook(device, { version: MARKS_VERSION, clock: { ms: 0, counter: 0 }, entities, tombstones: {}, orders })
  }

  /** An adopted tab that left the shared set (closed, pinned, taken out) is no longer adopted: if it comes back, it is a new tab of this device. */
  private pruneAdopted(): void {
    const shared = this.entities[TODAY_TAB_KIND]
    for (const id of this.adopted) if (shared?.[id] === undefined) this.adopted.delete(id)
  }

  /** Brings the book up to the state: a mark for what changed since it last looked, a tombstone for what went. Cheap when nothing changed. */
  update(view: TrackedView, now: number): void {
    // A mark more than a week ahead of the time of day was made while the clock was wrong (review n° 18): no other device accepts it, so the thing it marks would never
    // leave this one. It is marked again, as a change of now.
    const limit = this.clock.reference(now) + STAMP_FUTURE_REFUSE_MS
    const tooFar = (stamp: string): boolean => (parse(stamp)?.ms ?? 0) > limit
    for (const [kind, byId] of Object.entries(view.entities)) {
      const known = (this.entities[kind] ??= {})
      for (const [id, fields] of Object.entries(byId)) {
        const record = (known[id] ??= {})
        if (this.tombstones[kind]?.[id] !== undefined) delete this.tombstones[kind][id]
        for (const [name, value] of Object.entries(fields)) {
          const hash = hashOf(value)
          const mark = record[name]
          if (mark?.hash !== hash || tooFar(mark.stamp)) record[name] = { hash, stamp: this.clock.next(now) }
        }
        for (const [name, mark] of Object.entries(record)) {
          if (mark.hash !== null && !Object.hasOwn(fields, name)) record[name] = { hash: null, stamp: this.clock.next(now) }
          else if (mark.hash === null && tooFar(mark.stamp)) record[name] = { hash: null, stamp: this.clock.next(now) }
        }
      }
      for (const id of Object.keys(known)) {
        if (Object.hasOwn(byId, id)) continue
        // The entity went: a tombstone, and nothing else of it is kept.
        if (Object.values(known[id] as Record<string, FieldMark>).some((mark) => mark.hash !== null)) (this.tombstones[kind] ??= {})[id] = this.clock.next(now)
        delete known[id]
      }
    }
    for (const kind of Object.keys(this.entities)) if (!Object.hasOwn(view.entities, kind)) delete this.entities[kind]
    this.pruneAdopted()
    for (const [key, ids] of Object.entries(view.order)) {
      const hash = hashOf(ids)
      const mark = this.orders[key]
      if (mark?.hash !== hash || tooFar(mark.stamp)) this.orders[key] = { hash, stamp: this.clock.next(now) }
    }
    for (const key of Object.keys(this.orders)) if (!Object.hasOwn(view.order, key)) delete this.orders[key]
    for (const byId of Object.values(this.tombstones)) for (const [id, stamp] of Object.entries(byId)) if (tooFar(stamp)) byId[id] = this.clock.next(now)
    this.purge(now)
  }

  /** The tombstones older than thirty days are forgotten (§11.5): a device away for longer than that may see what it deleted come back. */
  purge(now: number): void {
    const limit = now - TOMBSTONE_DAYS * DAY_MS
    for (const [kind, byId] of Object.entries(this.tombstones)) {
      for (const [id, stamp] of Object.entries(byId)) if ((parse(stamp)?.ms ?? 0) < limit) delete byId[id]
      if (Object.keys(byId).length === 0) delete this.tombstones[kind]
    }
  }

  /** Whether the book holds the entity: for a Today tab, whether it is admitted to the shared set (§27.3: the admission is kept here, by device). */
  knows(kind: string, id: string): boolean {
    return this.entities[kind]?.[id] !== undefined
  }

  /** Whether a Today tab of the shared set came from the other device: it stays shared, and takes no place of the cap of this one (§27.4). */
  isAdopted(id: string): boolean {
    return this.adopted.has(id)
  }

  /** The marks of an entity, one per field it has or has lost. */
  stampsOf(kind: string, id: string): Record<string, string> {
    return Object.fromEntries(Object.entries(this.entities[kind]?.[id] ?? {}).map(([name, mark]) => [name, mark.stamp]))
  }

  tombstonesOf(): Record<string, Record<string, string>> {
    return JSON.parse(JSON.stringify(this.tombstones)) as Record<string, Record<string, string>>
  }

  orderStampOf(key: string): string {
    return this.orders[key]?.stamp ?? ZERO_STAMP
  }

  /**
   * The state now holds what the merge decided: the book takes the marks of the merged snapshot, so that the next `update` sees nothing new in what came from the other
   * device (it would otherwise mark it as this device's change, and send it back). Fields the book does not follow (seeds, local) are left out.
   */
  adopt(merged: SyncSnapshot, follows: (kind: string, field: string) => boolean, exchanged: (kind: string) => boolean = () => true, aside: Aside = NOTHING_ASIDE): void {
    // What the session did not exchange (a category that was not ticked on both devices) is not in the merged snapshot, and is not forgotten with it: its marks and its
    // tombstones stay as they were, or its fields would take a mark of the moment at the next look and its deletions could come back (review n° 17).
    const sharedBefore = new Set(Object.keys(this.entities[TODAY_TAB_KIND] ?? {}))
    const entities: MarksFile['entities'] = {}
    for (const [kind, byKind] of Object.entries(this.entities)) if (!exchanged(kind)) entities[kind] = byKind
    // What the session set aside (the spaces that are locked: nothing of them was sent or taken) is not in the merged snapshot either: its marks stay too, or the changes the
    // other device made meanwhile would win over the ones made here once the space opens, or the reverse (second pass of the review).
    for (const [kind, byId] of Object.entries(this.entities)) {
      if (!exchanged(kind)) continue
      for (const [id, record] of Object.entries(byId)) if (aside.entity(kind, id) && merged.entities[kind]?.[id] === undefined) (entities[kind] ??= {})[id] = record
    }
    for (const [kind, byId] of Object.entries(merged.entities)) {
      for (const [id, entity] of Object.entries(byId)) {
        const record: Record<string, FieldMark> = {}
        for (const [name, stamp] of Object.entries(entity.stamps)) {
          if (!follows(kind, name)) continue
          this.clock.observe(stamp)
          record[name] = { hash: Object.hasOwn(entity.fields, name) ? hashOf(entity.fields[name]) : null, stamp }
        }
        for (const [name, value] of Object.entries(entity.fields)) if (follows(kind, name) && record[name] === undefined) record[name] = { hash: hashOf(value), stamp: ZERO_STAMP }
        ;(entities[kind] ??= {})[id] = record
      }
    }
    this.entities = entities
    // A Today tab that this device did not hold before the merge came from the other one: it is in the shared set from now on, but it is not one this device admitted (§27.4).
    if (exchanged(TODAY_TAB_KIND)) for (const id of Object.keys(merged.entities[TODAY_TAB_KIND] ?? {})) if (!sharedBefore.has(id)) this.adopted.add(id)
    this.pruneAdopted()
    const tombstones = JSON.parse(JSON.stringify(merged.tombstones)) as MarksFile['tombstones']
    for (const [kind, byId] of Object.entries(this.tombstones)) if (!exchanged(kind)) tombstones[kind] = byId
    this.tombstones = tombstones
    for (const byId of Object.values(merged.tombstones)) for (const stamp of Object.values(byId)) this.clock.observe(stamp)
    const orders: MarksFile['orders'] = {}
    for (const [key, order] of Object.entries(this.orders)) {
      const kind = listKindOf(key)
      if (kind !== null && !exchanged(kind)) orders[key] = order
      else if (aside.list(key) && merged.order[key] === undefined) orders[key] = order
    }
    for (const [key, ids] of Object.entries(merged.order)) orders[key] = { hash: hashOf(ids), stamp: merged.orderStamps[key] ?? ZERO_STAMP }
    this.orders = orders
    for (const stamp of Object.values(merged.orderStamps)) this.clock.observe(stamp)
  }

  toJSON(): MarksFile {
    return { version: MARKS_VERSION, clock: { ...this.clock.state(), ...(this.clock.peerSeen() > 0 ? { peer: this.clock.peerSeen() } : {}) }, entities: this.entities, tombstones: this.tombstones, orders: this.orders, ...(this.adopted.size > 0 ? { adopted: [...this.adopted].sort(compareUtf16) } : {}) }
  }
}

/** What a session set aside, as `adopt` is told: whether an entity, or a list, belongs to a space that was not exchanged. */
export interface Aside {
  entity: (kind: string, id: string) => boolean
  list: (key: string) => boolean
}

const NOTHING_ASIDE: Aside = { entity: () => false, list: () => false }

/** The marks that a session keeps for the spaces it set aside: an entity of such a space (or the space itself), and the lists that order what is in one. */
export function asideOf(view: TrackedView, spaces: ReadonlySet<string>): Aside {
  if (spaces.size === 0) return NOTHING_ASIDE
  return {
    entity: (kind, id) => {
      if (kind === 'space') return spaces.has(id)
      const spaceId = view.entities[kind]?.[id]?.['spaceId']
      return typeof spaceId === 'string' && spaces.has(spaceId)
    },
    // `folders:<space>:<parent>`, `tabs:<space>:<folder>` and `today:<space>`: the space is the second part of the key.
    list: (key) => {
      const [head, space] = key.split(':')
      return (head === 'folders' || head === 'tabs' || head === 'today') && space !== undefined && spaces.has(space)
    }
  }
}

/** The smaller of two marks. */
export const earlier = (a: string, b: string): string => (compareStamps(a, b) <= 0 ? a : b)
