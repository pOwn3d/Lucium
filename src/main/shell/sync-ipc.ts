// IPC of the page « Synchronisation » of the Settings (docs/synchronisation.md §13.1): one channel, one request at a time. Registered for each window with the
// window's own scoped IPC and guard (see registerIpc). Every request is read by `parseSyncRequest` (src/shared/sync-ipc.ts) before anything is done: a request that
// is not exactly one of the kinds, or has a field more, is refused with a sentence and nothing happens. The page names no path, no port, no address and no key; it
// holds none. Refused as a whole in a private window (nothing of the synchronisation is for it) and, by the guard, while the application is locked.

import { BrowserWindow, clipboard, dialog, type WebContents } from 'electron'
import { Channel } from '@shared/ipc'
import { parseSyncRequest, type FolderConflict, type SyncProblem, type SyncReply, type SyncRequest } from '@shared/sync-ipc'
import { t, type MessageKey } from '@shared/i18n'
import { MAC_SYNC_PASSPHRASE_MIN, MacSyncError } from '../mac-sync-file'
import { FolderCodeError, type FolderCodeProblem, type MacFolderSync } from '../sync/mac-folder'
import { getMacFolderSync, getSyncService } from '../sync/registry'
import { SyncServiceError, type SyncService } from '../sync/sync-service'
import type { TextClipboard } from './clipboard-ipc'
import type { ScopedIpc } from './ipc-scope'
import type { Browser } from './browser'

/** The sentence of each problem, a key of the catalogues (`sync.error.<problem>`). */
const PROBLEM_TEXT: Record<SyncProblem, MessageKey> = {
  unavailable: 'sync.error.unavailable',
  port: 'sync.error.port',
  identity: 'sync.error.identity',
  'identity-unopenable': 'sync.error.identity-unopenable',
  locked: 'sync.error.locked',
  network: 'sync.error.network',
  internal: 'sync.error.internal'
}

/** The sentence of each refusal about the code. None holds a code. */
const CODE_PROBLEM_TEXT: Record<FolderCodeProblem, MessageKey> = {
  invalid: 'sync.folder-code-error.invalid',
  locked: 'sync.folder-code-error.locked',
  'not-empty': 'sync.folder-code-error.not-empty',
  held: 'sync.folder-code-error.held',
  'no-group': 'sync.folder-code-error.no-group',
  'conflict-gone': 'sync.folder-conflict-gone'
}

/** The folder of the Macs, with the way to ask the person for it: the dialog of the system, null when they cancel. */
export interface FolderDeps {
  sync: MacFolderSync
  choose: () => Promise<string | null>
}

type FolderRequest = Extract<SyncRequest, { kind: `folder-${string}` }>

const isFolderRequest = (request: SyncRequest): request is FolderRequest => request.kind.startsWith('folder-')

/** Answers the code for the three requests that give it; the reply carries it to the page that asked, and nothing else does. */
async function handleFolderRequest({ sync, choose }: FolderDeps, request: FolderRequest): Promise<string | undefined> {
  switch (request.kind) {
    case 'folder-enable':
      sync.setEnabled(request.on)
      break
    case 'folder-choose':
      await sync.chooseFolder(choose)
      break
    case 'folder-passphrase':
      // Starts the reading; the page asks where it stands every second.
      sync.setPassphrase(request.passphrase, { create: request.confirmation !== null })
      break
    case 'folder-keep-phrase':
      sync.setKeepPhrase(request.on)
      break
    case 'folder-forget':
      sync.forgetSecret()
      await sync.readNow()
      break
    case 'folder-new-identity':
      sync.newIdentity()
      await sync.readNow()
      break
    case 'folder-read':
      await sync.retry()
      break
    case 'folder-code-new':
      return sync.startGroup(request.passphrase)
    case 'folder-code-show':
      return sync.shownCode()
    case 'folder-code-rotate':
      return sync.rotateCode()
    case 'folder-code-join':
      await sync.joinWithCode(request.code, request.passphrase)
      break
    // Answered with their lines, by `folderConflicts`.
    case 'folder-conflicts':
    case 'folder-conflict-restore':
      break
  }
  return undefined
}

/** The lines of « Comparer », for the two requests that show them. */
async function folderConflicts(sync: MacFolderSync, request: FolderRequest): Promise<FolderConflict[] | undefined> {
  if (request.kind === 'folder-conflict-restore') {
    if (!sync.restoreConflict(request.id)) throw new FolderCodeError('conflict-gone')
    // Sent at once, so that the other Mac does not wait for the next minute. A failure is the state of the page's own line.
    await sync.readNow()
  } else if (request.kind !== 'folder-conflicts') return undefined
  return sync.conflicts()
}

/** What one request does to the service, and the state to draw afterwards. A failure the service names is told in the person's words; any other is logged and told as `internal`. */
export async function handleSyncRequest(service: SyncService, request: SyncRequest, folder?: FolderDeps, board?: Pick<TextClipboard, 'writeText'>): Promise<SyncReply> {
  const state = () => ({ status: service.status(), ...(folder ? { folder: folder.sync.view() } : {}) })
  try {
    let code: string | undefined
    let conflicts: FolderConflict[] | undefined
    switch (request.kind) {
      case 'status':
        break
      case 'enable':
        await service.setEnabled(request.on)
        break
      case 'category':
        service.setCategory(request.category, request.on)
        break
      case 'pair-start':
        await service.startPairing()
        break
      case 'pair-close':
        service.closePairing()
        break
      case 'copy-address':
      case 'copy-code': {
        // Nothing to copy once the sheet is gone or has expired: the state that goes back says which.
        const shown = service.status().pairing
        const text = (request.kind === 'copy-address' ? shown?.address : shown?.code) ?? ''
        if (text !== '') await (board ?? clipboard).writeText(text)
        break
      }
      case 'answer':
        service.answer(request.allow, request.shareToday === true)
        break
      case 'forget':
        service.forget(request.id)
        break
      case 'leave':
        await service.leave()
        break
      default:
        if (isFolderRequest(request)) {
          if (!folder) return { ok: false, message: t(PROBLEM_TEXT.unavailable), ...state() }
          code = await handleFolderRequest(folder, request)
          conflicts = await folderConflicts(folder.sync, request)
        }
    }
    return { ok: true, ...state(), ...(code !== undefined ? { code } : {}), ...(conflicts !== undefined ? { conflicts } : {}) }
  } catch (error) {
    if (error instanceof FolderCodeError) return { ok: false, message: t(CODE_PROBLEM_TEXT[error.kind]), ...state() }
    if (error instanceof SyncServiceError) return { ok: false, message: t(PROBLEM_TEXT[error.problem]), ...state() }
    if (error instanceof MacSyncError && error.kind === 'weak-passphrase') return { ok: false, message: t('mac-sync.la-phrase-doit-faire-au-moins-min-caracteres', { min: MAC_SYNC_PASSPHRASE_MIN }), ...state() }
    // For the folder, the name or the code of the error only: the request may hold the passphrase, and a message of the disk holds a path.
    console.error('[sync] a request of the page failed:', isFolderRequest(request) ? ((error as NodeJS.ErrnoException | null)?.code ?? (error as Error | null)?.name ?? typeof error) : error)
    return { ok: false, message: t(PROBLEM_TEXT.internal), ...state() }
  }
}

export function registerSyncIpc(ipcMain: ScopedIpc, guard: (sender: WebContents, channel: string) => boolean, browser: Browser, win: BrowserWindow, board?: Pick<TextClipboard, 'writeText'>): void {
  ipcMain.handle(Channel.syncRequest, async (e, raw: unknown): Promise<SyncReply> => {
    const service = getSyncService()
    if (!guard(e.sender, Channel.syncRequest) || browser.isPrivate()) return { ok: false, message: t('feature.demande-refusee'), status: null }
    const request = parseSyncRequest(raw)
    if (!service || !request) return { ok: false, message: t('feature.demande-invalide'), status: service?.status() ?? null }
    const sync = getMacFolderSync()
    const choose = async (): Promise<string | null> => {
      const picked = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender) ?? win, { title: t('sync.folder-choose-title'), properties: ['openDirectory', 'createDirectory'] })
      return picked.canceled ? null : (picked.filePaths[0] ?? null)
    }
    return handleSyncRequest(service, request, sync ? { sync, choose } : undefined, board)
  })
}
