// « Rétablir cette version » (docs/synchronisation.md §13.4): the snapshot of this device with the version that lost put back. Pure: the caller works out the patch
// between the two snapshots and applies it like the one of a merge, so that it leaves with the next synchronisation as an ordinary change.

import type { SettledChange } from './sync-conflicts'
import { cloneJson, type SyncSnapshot } from './sync-snapshot'

/** The kind of thing a field points at: a version that names a space or a folder that is gone since cannot be put back. */
const TARGET: Readonly<Record<string, string>> = { spaceId: 'space', parentId: 'folder', folderId: 'folder' }

/**
 * What a removal would take with it: a space takes its folders and its tabs. « Le supprimer partout » is one click on a line of a list, so it is not offered for them: the
 * sidebar deletes them, with its own question.
 */
export const removesOthers = (change: SettledChange): boolean => change.type === 'delete' && (change.kind === 'space' || change.kind === 'folder')

/** The snapshot after `change`, or null when it cannot be made any more (the thing, or what it points at, is gone). The snapshot given is not changed. */
export function withRestored(snapshot: SyncSnapshot, change: SettledChange): SyncSnapshot | null {
  if (change.type === 'order') {
    const now = snapshot.order[change.list]
    if (now === undefined) return null
    const present = new Set(now)
    const named = change.ids.filter((id) => present.has(id))
    const known = new Set(named)
    // What came into the list since goes after what the old order names, as the merge does.
    return { ...snapshot, order: { ...snapshot.order, [change.list]: [...named, ...now.filter((id) => !known.has(id))] } }
  }
  const byId = snapshot.entities[change.kind]
  const entity = byId !== undefined && Object.hasOwn(byId, change.id) ? byId[change.id] : undefined
  if (byId === undefined || entity === undefined || removesOthers(change)) return null
  const rest = { ...byId }
  if (change.type === 'delete') delete rest[change.id]
  else {
    const fields = { ...entity.fields }
    if (change.type === 'unset') delete fields[change.field]
    else {
      const target = Object.hasOwn(TARGET, change.field) ? TARGET[change.field] : undefined
      if (target !== undefined && typeof change.value === 'string' && !Object.hasOwn(snapshot.entities[target] ?? {}, change.value)) return null
      fields[change.field] = cloneJson(change.value)
    }
    rest[change.id] = { ...entity, fields }
  }
  return { ...snapshot, entities: { ...snapshot.entities, [change.kind]: rest } }
}
