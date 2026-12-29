// The channel of the page « Synchronisation » as `registerIpc` registers it for a window (docs/synchronisation.md §13.1, AGENTS.md §6): who may ask, what is refused before
// anything is done, what each request does to the service, and what a failure tells. The parsing of a request is tested alone (shared/sync-ipc.test.ts) and the service too
// (sync/sync-service.test.ts); here it is the handler that is run.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import { setKeyPlatform, t } from '@shared/i18n'
import type { SyncReply, SyncStatus } from '@shared/sync-ipc'
import { MacSyncError } from '../mac-sync-file'
import { FolderCodeError, type MacFolderSync } from '../sync/mac-folder'
import { setSyncService } from '../sync/registry'
import { SyncServiceError, type SyncService } from '../sync/sync-service'
import type { ScopedIpc } from './ipc-scope'
import { handleSyncRequest, registerSyncIpc } from './sync-ipc'

type Handler = (event: { sender: object }, raw: unknown) => Promise<SyncReply>

const STATUS: SyncStatus = { firewall: 'none', available: true, enabled: false, categories: { structure: true, settings: false, archive: false, todayTabs: false }, listening: false, pairing: null, pairingFailure: null, confirm: null, devices: [], identityReplaced: false, justPaired: null, lastExchange: null, closedShown: null, problem: null }

/** A service that records what it is asked, and answers the state it was given. */
function fakeService(over: Partial<Record<keyof SyncService, unknown>> = {}) {
  const calls: Array<[string, ...unknown[]]> = []
  const record = (name: string) => (...args: unknown[]) => void calls.push([name, ...args])
  const service = {
    status: () => STATUS,
    setEnabled: async (on: boolean) => record('setEnabled')(on),
    setCategory: record('setCategory'),
    startPairing: async () => record('startPairing')(),
    closePairing: record('closePairing'),
    answer: record('answer'),
    forget: record('forget'),
    leave: async () => record('leave')(),
    ...over
  } as unknown as SyncService
  return { service, calls }
}

function windowSync(options: { trusted?: boolean; private?: boolean; board?: { writeText: (text: string) => Promise<void> } } = {}) {
  const handlers = new Map<string, Handler>()
  const ipc: ScopedIpc = { on: () => undefined, handle: (channel, listener) => void handlers.set(channel, listener as unknown as Handler) }
  const guard = vi.fn(() => options.trusted ?? true)
  registerSyncIpc(ipc, guard, { isPrivate: () => options.private === true } as never, {} as never, options.board)
  const sender = {}
  return { guard, sender, ask: (raw: unknown) => handlers.get(Channel.syncRequest)!({ sender }, raw) }
}

afterEach(() => {
  setSyncService(null)
  vi.restoreAllMocks()
})

describe('the channel of the synchronisation page: who may ask', () => {
  it('registers one channel, on the name the interface sends to', () => {
    const handlers: string[] = []
    registerSyncIpc({ on: () => undefined, handle: (channel) => void handlers.push(channel) }, () => true, { isPrivate: () => false } as never, {} as never)
    expect(handlers).toEqual(['lucium:sync'])
  })

  it('asks the guard of the window first, and does nothing for a sender it does not trust', async () => {
    const { service, calls } = fakeService()
    setSyncService(service)
    const w = windowSync({ trusted: false })
    expect(await w.ask({ kind: 'enable', on: true })).toEqual({ ok: false, message: t('feature.demande-refusee'), status: null })
    expect(w.guard).toHaveBeenCalledWith(w.sender, 'lucium:sync')
    expect(calls).toEqual([])
  })

  it('refuses it all in a private window: nothing of the synchronisation is for it', async () => {
    const { service, calls } = fakeService()
    setSyncService(service)
    const w = windowSync({ private: true })
    expect(await w.ask({ kind: 'status' })).toMatchObject({ ok: false, status: null })
    expect(calls).toEqual([])
  })

  it('says it is not available when no service was made, and does not throw', async () => {
    const w = windowSync()
    expect(await w.ask({ kind: 'status' })).toEqual({ ok: false, message: t('feature.demande-invalide'), status: null })
  })
})

describe('the channel of the synchronisation page: what is refused before anything happens', () => {
  it.each([
    ['nothing', undefined],
    ['a kind that does not exist', { kind: 'export-key' }],
    ['a field more', { kind: 'status', path: '/etc' }],
    ['enable with a text', { kind: 'enable', on: 'true' }],
    ['a category that does not exist', { kind: 'category', category: 'passwords', on: true }],
    ['the retired category openTabs (§27.11)', { kind: 'category', category: 'openTabs', on: true }],
    ['forget with a path', { kind: 'forget', id: '../x' }],
    ['a list', [{ kind: 'status' }]]
  ])('%s: refused with a sentence, the service is not touched', async (_name, raw) => {
    const { service, calls } = fakeService()
    setSyncService(service)
    const reply = await windowSync().ask(raw)
    expect(reply).toEqual({ ok: false, message: t('feature.demande-invalide'), status: STATUS })
    expect(calls).toEqual([])
  })
})

describe('the channel of the synchronisation page: what each request does', () => {
  it.each([
    [{ kind: 'status' }, []],
    [{ kind: 'enable', on: true }, [['setEnabled', true]]],
    [{ kind: 'enable', on: false }, [['setEnabled', false]]],
    [{ kind: 'category', category: 'archive', on: true }, [['setCategory', 'archive', true]]],
    [{ kind: 'pair-start' }, [['startPairing']]],
    [{ kind: 'pair-close' }, [['closePairing']]],
    [{ kind: 'answer', allow: true }, [['answer', true, false]]],
    [{ kind: 'answer', allow: true, shareToday: true }, [['answer', true, true]]],
    [{ kind: 'answer', allow: false }, [['answer', false, false]]],
    [{ kind: 'forget', id: 'iphone-1' }, [['forget', 'iphone-1']]],
    [{ kind: 'leave' }, [['leave']]]
  ])('%j reaches the service as %j and answers the state', async (request, expected) => {
    const { service, calls } = fakeService()
    setSyncService(service)
    expect(await windowSync().ask(request)).toEqual({ ok: true, status: STATUS })
    expect(calls).toEqual(expected)
  })
})

describe('handleSyncRequest: what a failure says', () => {
  it.each(['unavailable', 'port', 'identity', 'locked', 'network', 'internal'] as const)('tells a failure named `%s` in the words of the catalogue, with the state', async (problem) => {
    const { service } = fakeService({
      startPairing: async () => {
        throw new SyncServiceError(problem, 'x')
      }
    })
    const reply = await handleSyncRequest(service, { kind: 'pair-start' })
    expect(reply).toEqual({ ok: false, message: t(`sync.error.${problem}`), status: STATUS })
    expect(t(`sync.error.${problem}`)).not.toBe(`sync.error.${problem}`)
  })

  it('tells any other failure as `internal`, and logs it with its cause: nothing is swallowed', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { service } = fakeService({
      startPairing: async () => {
        throw new Error('the disk is gone')
      }
    })
    const reply = await handleSyncRequest(service, { kind: 'pair-start' })
    expect(reply).toEqual({ ok: false, message: t('sync.error.internal'), status: STATUS })
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[sync]'), expect.objectContaining({ message: 'the disk is gone' }))
  })

  it('never puts the text of an error in the sentence the page shows', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { service } = fakeService({
      setEnabled: async () => {
        throw new Error('/Users/someone/secret-path')
      }
    })
    const reply = await handleSyncRequest(service, { kind: 'enable', on: true })
    expect(JSON.stringify(reply)).not.toContain('secret-path')
  })
})

// A system without a keyring (Linux) or that refuses to open the key (Windows): the page says why, in words that hold there.
describe.each(['win32', 'linux'] as const)('a key the system of %s cannot protect', (platform) => {
  afterEach(() => setKeyPlatform(undefined))

  it.each(['unavailable', 'identity-unopenable'] as const)('is told as `%s`, with a sentence that names nothing of macOS', async (problem) => {
    setKeyPlatform(platform)
    const { service } = fakeService({
      setEnabled: async () => {
        throw new SyncServiceError(problem, 'x')
      }
    })
    const reply = await handleSyncRequest(service, { kind: 'enable', on: true })
    expect(reply).toEqual({ ok: false, message: t(`sync.error.${problem}`), status: STATUS })
    expect(reply.ok === false && reply.message).toMatch(/stockage sécurisé du système/)
    expect(reply.ok === false && reply.message).not.toMatch(/\bMac\b|macOS/)
  })
})

describe('the folder of the Macs, on the same channel', () => {
  const VIEW = { enabled: false }
  function fakeFolder(over: Record<string, unknown> = {}) {
    const calls: Array<[string, ...unknown[]]> = []
    const record = (name: string) => (...args: unknown[]) => void calls.push([name, ...args])
    const sync = {
      view: () => VIEW,
      setEnabled: record('setEnabled'),
      chooseFolder: async (choose: () => Promise<string | null>) => record('chooseFolder')(await choose()),
      setPassphrase: record('setPassphrase'),
      forgetSecret: record('forgetSecret'),
      setKeepPhrase: record('setKeepPhrase'),
      newIdentity: record('newIdentity'),
      readNow: async () => record('readNow')(),
      retry: async () => record('retry')(),
      ...over
    } as unknown as MacFolderSync
    return { folder: { sync, choose: async () => '/a/folder' }, calls }
  }

  it('does what each request asks, and answers where the folder stands', async () => {
    const { service, calls: asked } = fakeService()
    const { folder, calls } = fakeFolder()
    for (const request of [
      { kind: 'folder-enable', on: true },
      { kind: 'folder-choose' },
      { kind: 'folder-passphrase', passphrase: 'a phrase long enough', confirmation: null },
      { kind: 'folder-passphrase', passphrase: 'a phrase long enough', confirmation: 'a phrase long enough' },
      { kind: 'folder-forget' },
      { kind: 'folder-keep-phrase', on: true },
      { kind: 'folder-new-identity' },
      { kind: 'folder-read' }
    ] as const) expect(await handleSyncRequest(service, request, folder)).toEqual({ ok: true, status: STATUS, folder: VIEW })
    expect(calls).toEqual([
      ['setEnabled', true],
      ['chooseFolder', '/a/folder'],
      ['setPassphrase', 'a phrase long enough', { create: false }],
      ['setPassphrase', 'a phrase long enough', { create: true }],
      ['forgetSecret'],
      ['readNow'],
      ['setKeepPhrase', true],
      ['newIdentity'],
      ['readNow'],
      ['retry']
    ])
    // Nothing of the folder reaches the service of the iPhone.
    expect(asked).toEqual([])
  })

  it('answers the settled conflicts to the two requests that show them, and says it when one cannot be undone any more', async () => {
    const { service } = fakeService()
    const LINES = [{ id: 'left' }]
    const order: string[] = []
    const { folder } = fakeFolder({ conflicts: () => LINES, restoreConflict: (id: string) => (order.push(id), id === 'known'), readNow: async () => void order.push('readNow') })
    expect(await handleSyncRequest(service, { kind: 'folder-conflicts' }, folder)).toEqual({ ok: true, status: STATUS, folder: VIEW, conflicts: LINES })
    expect(await handleSyncRequest(service, { kind: 'folder-conflict-restore', id: 'known' }, folder)).toEqual({ ok: true, status: STATUS, folder: VIEW, conflicts: LINES })
    expect(order).toEqual(['known', 'readNow'])
    expect(await handleSyncRequest(service, { kind: 'folder-conflict-restore', id: 'gone' }, folder)).toEqual({ ok: false, message: t('sync.folder-conflict-gone'), status: STATUS, folder: VIEW })
  })

  it('says a short phrase in the person’s words, and never writes the phrase in a log', async () => {
    const logged: string[] = []
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')))
    const { service } = fakeService()
    const short = fakeFolder({ setPassphrase: () => { throw new MacSyncError('weak-passphrase', 'passphrase too short') } })
    expect(await handleSyncRequest(service, { kind: 'folder-passphrase', passphrase: 'court', confirmation: null }, short.folder)).toMatchObject({ ok: false, message: t('mac-sync.la-phrase-doit-faire-au-moins-min-caracteres', { min: 12 }) })
    const broken = fakeFolder({ setPassphrase: () => { throw new Error('a secret phrase of mine in /Users/me/SomeService') } })
    expect(await handleSyncRequest(service, { kind: 'folder-passphrase', passphrase: 'a secret phrase of mine', confirmation: null }, broken.folder)).toMatchObject({ ok: false, message: t('sync.error.internal') })
    expect(logged.join('\n')).toContain('Error')
    expect(logged.join('\n')).not.toContain('secret phrase')
    expect(logged.join('\n')).not.toContain('SomeService')
  })

  it('gives the code in the reply of the three requests that make or show it, and in no other', async () => {
    const { service } = fakeService()
    const { folder, calls } = fakeFolder({ shownCode: () => 'CODE-SHOWN', rotateCode: () => 'CODE-ROTATED', startGroup: async (phrase?: string | null) => (calls.push(['startGroup', phrase ?? null]), 'CODE-NEW'), joinWithCode: async (code: string, phrase?: string | null) => void calls.push(['joinWithCode', code, phrase ?? null]) })
    expect(await handleSyncRequest(service, { kind: 'folder-code-new', passphrase: 'quatre mots que je retiendrai' }, folder)).toEqual({ ok: true, status: STATUS, folder: VIEW, code: 'CODE-NEW' })
    expect(await handleSyncRequest(service, { kind: 'folder-code-show' }, folder)).toMatchObject({ ok: true, code: 'CODE-SHOWN' })
    expect(await handleSyncRequest(service, { kind: 'folder-code-rotate' }, folder)).toMatchObject({ ok: true, code: 'CODE-ROTATED' })
    const joined = await handleSyncRequest(service, { kind: 'folder-code-join', code: 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z', passphrase: 'quatre mots que je retiendrai' }, folder)
    expect(joined).toEqual({ ok: true, status: STATUS, folder: VIEW })
    // The phrase goes to the engine with the request, and is in no reply.
    expect(calls).toEqual([['startGroup', 'quatre mots que je retiendrai'], ['joinWithCode', 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z', 'quatre mots que je retiendrai']])
    expect(JSON.stringify(joined)).not.toContain('quatre mots')
    expect(await handleSyncRequest(service, { kind: 'folder-forget' }, folder)).not.toHaveProperty('code')
  })

  it('says each refusal about the code in the person’s words, none of which holds a code, and logs no code when a request fails', async () => {
    const logged: string[] = []
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')))
    const { service } = fakeService()
    for (const kind of ['invalid', 'locked', 'not-empty', 'held', 'no-group'] as const) {
      const { folder } = fakeFolder({ joinWithCode: async () => { throw new FolderCodeError(kind) } })
      const reply = await handleSyncRequest(service, { kind: 'folder-code-join', code: 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z', passphrase: null }, folder)
      expect(reply).toMatchObject({ ok: false, message: t(`sync.folder-code-error.${kind}`) })
      expect(reply).not.toHaveProperty('code')
    }
    const broken = fakeFolder({ joinWithCode: async () => { throw new Error('ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z in /Users/me/Service') } })
    expect(await handleSyncRequest(service, { kind: 'folder-code-join', code: 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-Z', passphrase: 'quatre mots que je retiendrai' }, broken.folder)).toMatchObject({ ok: false, message: t('sync.error.internal') })
    expect(logged.join('\n')).toContain('Error')
    expect(logged.join('\n')).not.toContain('ABCDE')
    expect(logged.join('\n')).not.toContain('quatre mots')
    expect(logged.join('\n')).not.toContain('Service')
  })

  it('says a phrase too short for a new group or a join in the person’s words, without the phrase', async () => {
    const { service } = fakeService()
    const weak = fakeFolder({ startGroup: async () => { throw new MacSyncError('weak-passphrase', 'passphrase too short') } })
    expect(await handleSyncRequest(service, { kind: 'folder-code-new', passphrase: 'courte' }, weak.folder)).toMatchObject({ ok: false, message: t('mac-sync.la-phrase-doit-faire-au-moins-min-caracteres', { min: 12 }) })
  })

  it('says it is not available when no folder was made', async () => {
    const { service } = fakeService()
    expect(await handleSyncRequest(service, { kind: 'folder-enable', on: true })).toEqual({ ok: false, message: t('sync.error.unavailable'), status: STATUS })
  })
})

describe('the channel of the synchronisation page: the copies of the sheet (card 2039)', () => {
  const pairing = { qr: 'lucium-sync:1/x', code: 'ABCDE-FGHIJ', address: 'mac.local:49213', remainingMs: 1000, expired: false }
  const sheet = () => fakeService({ status: () => ({ ...STATUS, pairing }) }).service

  it('writes exactly the value the sheet shows', async () => {
    const writeText = vi.fn(async (_text: string) => undefined)
    setSyncService(sheet())
    const w = windowSync({ board: { writeText } })
    expect(await w.ask({ kind: 'copy-address' })).toMatchObject({ ok: true })
    expect(await w.ask({ kind: 'copy-code' })).toMatchObject({ ok: true })
    expect(writeText.mock.calls).toEqual([['mac.local:49213'], ['ABCDE-FGHIJ']])
  })

  it.each([
    ['there is no sheet', null],
    ['the code expired', { qr: '', code: '', address: '', remainingMs: 0, expired: true }]
  ])('leaves the clipboard alone when %s', async (_name, shown) => {
    const writeText = vi.fn(async (_text: string) => undefined)
    setSyncService(fakeService({ status: () => ({ ...STATUS, pairing: shown }) }).service)
    await windowSync({ board: { writeText } }).ask({ kind: 'copy-code' })
    expect(writeText).not.toHaveBeenCalled()
  })

  it.each([
    ['a private window', { private: true }],
    ['a sender the guard refuses (a locked application)', { trusted: false }]
  ])('copies nothing for %s', async (_name, options) => {
    const writeText = vi.fn(async (_text: string) => undefined)
    setSyncService(sheet())
    const reply = await windowSync({ ...options, board: { writeText } }).ask({ kind: 'copy-code' })
    expect(reply).toEqual({ ok: false, message: t('feature.demande-refusee'), status: null })
    expect(writeText).not.toHaveBeenCalled()
  })

  it('tells a clipboard that refuses, and logs it', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    setSyncService(sheet())
    const reply = await windowSync({ board: { writeText: async () => Promise.reject(new Error('busy')) } }).ask({ kind: 'copy-code' })
    expect(reply).toMatchObject({ ok: false, message: t('sync.error.internal') })
    expect(log).toHaveBeenCalled()
  })
})
