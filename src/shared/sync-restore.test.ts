// The version that lost put back into the snapshot of this device (sync-restore.ts): what is changed, and what is refused.
import { describe, expect, it } from 'vitest'
import { removesOthers, withRestored } from './sync-restore'
import { emptySnapshot, type SyncSnapshot } from './sync-snapshot'

const snapshot = (): SyncSnapshot => ({
  ...emptySnapshot(),
  entities: {
    space: { s: { fields: { name: 'S' }, stamps: {} } },
    folder: { f: { fields: { name: 'F', spaceId: 's' }, stamps: {} } },
    tab: { a: { fields: { spaceId: 's', customTitle: 'A' }, stamps: {} }, b: { fields: { spaceId: 's' }, stamps: {} } }
  },
  order: { 'tabs:s:-': ['a', 'b', 'new'] }
})

describe('the version that lost, put back', () => {
  it('sets, takes away, deletes and reorders, and leaves the snapshot it was given as it is', () => {
    const given = snapshot()
    expect(withRestored(given, { type: 'set', kind: 'tab', id: 'a', field: 'customTitle', value: 'B' })?.entities['tab']?.['a']?.fields).toEqual({ spaceId: 's', customTitle: 'B' })
    expect(withRestored(given, { type: 'unset', kind: 'tab', id: 'a', field: 'customTitle' })?.entities['tab']?.['a']?.fields).toEqual({ spaceId: 's' })
    expect(Object.keys(withRestored(given, { type: 'delete', kind: 'tab', id: 'a' })?.entities['tab'] ?? {})).toEqual(['b'])
    expect(withRestored(given, { type: 'order', list: 'tabs:s:-', ids: ['b', 'gone', 'a'] })?.order['tabs:s:-']).toEqual(['b', 'a', 'new'])
    expect(given).toEqual(snapshot())
  })

  it('refuses what is gone since: the thing, the list, or the space or folder the value names', () => {
    expect(withRestored(snapshot(), { type: 'set', kind: 'tab', id: 'gone', field: 'customTitle', value: 'B' })).toBeNull()
    expect(withRestored(snapshot(), { type: 'set', kind: 'tab', id: 'constructor', field: 'customTitle', value: 'B' })).toBeNull()
    expect(withRestored(snapshot(), { type: 'order', list: 'tabs:gone:-', ids: ['a'] })).toBeNull()
    expect(withRestored(snapshot(), { type: 'set', kind: 'tab', id: 'a', field: 'spaceId', value: 'gone' })).toBeNull()
    expect(withRestored(snapshot(), { type: 'set', kind: 'tab', id: 'a', field: 'folderId', value: 'gone' })).toBeNull()
    expect(withRestored(snapshot(), { type: 'set', kind: 'tab', id: 'a', field: 'folderId', value: 'f' })).not.toBeNull()
  })

  it('never deletes a space or a folder, which would take their tabs with them', () => {
    for (const [kind, id] of [['space', 's'], ['folder', 'f']] as const) {
      expect(removesOthers({ type: 'delete', kind, id })).toBe(true)
      expect(withRestored(snapshot(), { type: 'delete', kind, id })).toBeNull()
    }
    expect(removesOthers({ type: 'delete', kind: 'tab', id: 'a' })).toBe(false)
  })
})
