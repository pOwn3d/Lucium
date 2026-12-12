// The requests of the list « Lire plus tard » about the offline copies (shared/offline-copy-ipc.ts), judged here: nothing from a private
// window, only entries of the list, never a copy of a space the lock keeps.

import { guardedSpaceIds, isCopyId, offlineCopyDocument } from '@shared/offline-copy'
import type { OfflineCopyReply } from '@shared/offline-copy-ipc'
import type { SidebarState } from '@shared/model'
import { t } from '@shared/i18n'
import type { OfflineCopies } from '../offline-copies'

export interface OfflineCopyDeps {
  state(): Pick<SidebarState, 'readLater' | 'settings'>
  isPrivate(): boolean
  copies(): OfflineCopies | null
}

export function handleOfflineCopyRequest(raw: unknown, deps: OfflineCopyDeps): OfflineCopyReply {
  const request = (typeof raw === 'object' && raw !== null ? raw : {}) as { kind?: unknown; id?: unknown }
  const refused: OfflineCopyReply = { ok: false, message: t('read-later.cette-copie-ne-peut-pas-etre-lue') }
  const copies = deps.copies()
  const state = deps.state()
  if (deps.isPrivate() || !copies || !state.settings.readLaterOfflineCopy) return request.kind === 'list' ? { ok: true, ids: [] } : refused
  const listed = new Set(state.readLater.map((item) => item.id))
  if (request.kind === 'list') return { ok: true, ids: copies.ids().filter((id) => listed.has(id)) }
  if (request.kind !== 'read' || !isCopyId(request.id) || !listed.has(request.id)) return refused
  const copy = copies.read(request.id)
  if (!copy || guardedSpaceIds(state.settings).includes(copy.spaceId)) return refused
  return { ok: true, document: offlineCopyDocument(copy) }
}
