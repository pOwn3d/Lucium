// Guard (docs/synchronisation.md §10.6): no cookie, no session, no password and no credential in an address can enter the synchronisation, on the way out or on the way in.
import { describe, expect, it } from 'vitest'
import type { SyncCategory } from '@shared/sync-ipc'
import { MarkBook } from './marks'
import { classesOf, isKind, NEVER_KINDS, SYNC_KINDS } from './field-classes'
import { cleanSnapshot, filterEntity } from './inbound-filter'
import { NOW, stateOf } from './session-rig.test-support'
import { snapshotOf, trackedViewOf } from './state-view'

const ALL = new Set<SyncCategory>(['structure', 'settings', 'archive', 'todayTabs'])
const TRAPS = { cookie: 'SID=1', cookies: 'SID=1', session: 'abc', password: 'hunter2', vaultKey: 'k', lockHash: 'h', authToken: 't' }
const LEAK = /user:pass|secret-value|SESSIONVALUE|hunter2/

function sentSnapshot() {
  const state = stateOf({
    spaces: [{ id: 's1', ...TRAPS } as never],
    folders: [{ id: 'f1', spaceId: 's1', ...TRAPS } as never],
    tabs: [
      { id: 't1', spaceId: 's1', url: 'https://user:pass@a.example/?token=secret-value', anchorUrl: 'https://b.example/?a=1&access_token=secret-value', ...TRAPS } as never,
      { id: 'today', spaceId: 's1', pinned: false, createdAt: 0, url: 'https://c.example/?session=SESSIONVALUE', ...TRAPS } as never
    ],
    favorites: [{ id: 'fav', url: 'https://user:pass@d.example/?password=hunter2', ...TRAPS } as never]
  })
  state.archive = [{ id: 'a1', spaceId: 's1', url: 'https://e.example/#access_token=secret-value', anchorUrl: 'https://user:pass@e.example/', title: 'x', archivedAt: NOW, source: 'auto' } as never]
  const admitted = new Set(['today'])
  const marks = new MarkBook('mac')
  marks.update(trackedViewOf(state, admitted), NOW)
  return snapshotOf(state, marks, { categories: ALL, withheld: new Set(), base: null, admittedToday: admitted })
}

describe('what leaves', () => {
  const snapshot = sentSnapshot()

  it('sends no field outside the closed lists of its kind, whatever the state holds', () => {
    let count = 0
    for (const [kind, byId] of Object.entries(snapshot.entities)) {
      if (kind === 'setting') continue
      expect(isKind(kind), kind).toBe(true)
      const classes = classesOf(kind as never)
      for (const [id, entity] of Object.entries(byId)) {
        count++
        for (const name of Object.keys(entity.fields)) expect([...classes.synced, ...classes.seed].includes(name), `${kind}/${id}.${name}`).toBe(true)
      }
    }
    expect(count).toBeGreaterThanOrEqual(6)
  })

  it('sends no kind of cookie, session, password, vault or lock', () => {
    for (const kind of Object.keys(snapshot.entities)) expect(NEVER_KINDS.includes(kind), kind).toBe(false)
    for (const kind of SYNC_KINDS) expect(NEVER_KINDS.includes(kind), kind).toBe(false)
  })

  it('sends no credential and no token in any address, nor anywhere in the snapshot', () => {
    expect(JSON.stringify(snapshot)).not.toMatch(LEAK)
    expect(snapshot.entities['tab']?.['t1']?.fields).toMatchObject({ anchorUrl: 'https://b.example/?a=1' })
    expect(snapshot.entities['tab']?.['t1']?.fields['url']).toBe('https://a.example/')
  })
})

describe('what comes in', () => {
  it('refuses an address with credentials, for every kind that carries one', () => {
    for (const [kind, field, extra] of [['tab', 'anchorUrl', { pinned: true }], ['tab', 'url', { pinned: true }], ['favorite', 'url', {}], ['archived', 'url', {}], ['archived', 'anchorUrl', {}]] as const)
      expect(filterEntity({ kind, id: 'x', fields: { ...extra, [field]: 'https://user:pass@h.example/' } }), `${kind}.${field}`).toEqual({ accepted: false, reason: 'invalid-url' })
  })

  it('takes the token parameters off an address that comes in and keeps the rest', () => {
    const result = filterEntity({ kind: 'favorite', id: 'x', fields: { url: 'https://h.example/p?a=1&token=SESSIONVALUE#code=1', title: 't' } })
    expect(result).toEqual({ accepted: true, fields: { url: 'https://h.example/p?a=1', title: 't' } })
  })

  it('does the same for the Today tabs of a received snapshot', () => {
    const entity = (url: string) => ({ fields: { url, title: 't', activeAt: 0 }, stamps: {} })
    const remote = { entities: { todayTab: { ok: entity('https://h.example/?sid=SESSIONVALUE&a=1'), bad: entity('https://user:pass@h.example/') } }, tombstones: {}, order: {}, orderStamps: {} }
    const cleaned = cleanSnapshot(remote as never, NOW)
    expect(JSON.stringify(cleaned.snapshot)).not.toMatch(LEAK)
    expect(cleaned.snapshot.entities['todayTab']?.['ok']?.fields['url']).toBe('https://h.example/?a=1')
    expect(cleaned.refused.find((one) => one.id === 'bad')?.reason).toBe('invalid-url')
  })

  it('refuses a received kind of cookie, session or password', () => {
    for (const kind of ['cookie', 'session', 'password']) expect(filterEntity({ kind, id: 'x', fields: { value: 'v' } })).toEqual({ accepted: false, reason: 'never-synced' })
  })
})
