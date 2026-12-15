// The channel of the chrome.* calls (SHIM_CALL_CHANNEL), as the real engine registers it at its two entries: the pages of an extension
// (ipcMain) and its service workers. Who is refused, and that what is sent is read again before the shell gets it.

import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', async () => (await import('./engine-constructed.test-support')).engineElectron())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined, handleCRXProtocol: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { constructEngine, world } = await import('./engine-constructed.test-support')
const { SHIM_CALL_CHANNEL } = await import('./electron-engine-base')

const EXT = 'a'.repeat(32)
const OTHER = 'b'.repeat(32)
const PAGE = `chrome-extension://${EXT}/popup.html`

type Handler = (event: unknown, ...sent: unknown[]) => unknown

async function rig() {
  const engine = (await constructEngine()) as any
  const shimHandler = vi.fn(async () => 'answered')
  engine.shimHandler = shimHandler
  const session = {}
  engine.profiles.set('default', { session })
  for (const id of [EXT, OTHER]) engine.manifests.set(`default:${id}`, { manifest_version: 3, permissions: ['history'] })

  const frame = world.ipcHandle.get(SHIM_CALL_CHANNEL) as Handler
  // As Electron does: what the handler throws is what the caller's promise is rejected with.
  const fromPage = async (sent: unknown[], over: { url?: string; session?: object } = {}): Promise<unknown> =>
    frame({ senderFrame: { url: over.url ?? PAGE }, sender: { id: 5, session: over.session ?? session, once: () => undefined, on: () => undefined } }, ...sent)

  const workers = new EventEmitter()
  let inWorker: Handler | undefined
  const worker = { scope: `chrome-extension://${EXT}/`, isDestroyed: () => false, ipc: { handle: (channel: string, handler: Handler) => void (channel === SHIM_CALL_CHANNEL && (inWorker = handler)), on: () => undefined } }
  engine.userScripts = { sync: () => undefined, service: { workerGone: () => undefined } }
  engine.installShims({ registerPreloadScript: () => undefined, serviceWorkers: Object.assign(workers, { getWorkerFromVersionID: () => worker }) }, 'default')
  workers.emit('running-status-changed', { runningStatus: 'starting', versionId: 1 })
  const fromWorker = async (sent: unknown[]): Promise<unknown> => inWorker!({}, ...sent)

  return { engine, shimHandler, fromPage, fromWorker }
}

const search = (claimed: string = EXT): unknown[] => [claimed, 'history', 'search', [{ text: '' }]]

afterEach(() => void vi.restoreAllMocks())

describe('who may call the chrome.* channel', () => {
  it('answers a page and a worker of an extension of a profile', async () => {
    const { shimHandler, fromPage, fromWorker } = await rig()
    await expect(fromPage(search())).resolves.toBe('answered')
    await expect(fromWorker(search())).resolves.toBe('answered')
    expect(shimHandler).toHaveBeenCalledTimes(2)
  })

  it('refuses a page that is not one of an extension', async () => {
    const { shimHandler, fromPage } = await rig()
    // The host is the extension's id, so only the scheme stands between this page and the API.
    await expect(fromPage(search(), { url: `https://${EXT}/popup.html` })).rejects.toThrow('chrome.* shims are only available to extensions')
    expect(shimHandler).not.toHaveBeenCalled()
  })

  it('refuses a page of an extension outside the profiles', async () => {
    const { shimHandler, fromPage } = await rig()
    await expect(fromPage(search(), { session: {} })).rejects.toThrow('chrome.* shims are only available in a profile')
    expect(shimHandler).not.toHaveBeenCalled()
  })

  it('refuses an extension that claims the id of another, from a page and from a worker', async () => {
    const { shimHandler, fromPage, fromWorker } = await rig()
    await expect(fromPage(search(OTHER))).rejects.toThrow('Extension id mismatch')
    await expect(fromWorker(search(OTHER))).rejects.toThrow('Extension id mismatch')
    expect(shimHandler).not.toHaveBeenCalled()
  })
})

describe('what is sent on the chrome.* channel', () => {
  it('is refused and logged, at both entries, when a part is not of the expected kind or size', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { shimHandler, fromPage, fromWorker } = await rig()
    const malformed: unknown[][] = [
      [EXT, 'history', 'x'.repeat(65), []],
      [EXT, 'history', { toString: () => 'search' }, []],
      [EXT, 'history', 'search', 'not a list'],
      [EXT, 'history', 'search', new Array(33).fill(0)],
      [EXT, 'history', 'search', ['x'.repeat(4 * 1024 * 1024 + 1)]]
    ]
    for (const entry of [fromPage, fromWorker]) for (const sent of malformed) await expect(entry(sent)).rejects.toThrow('Malformed chrome.* call: ')
    expect(shimHandler).not.toHaveBeenCalled()
    expect(warn.mock.calls.filter(([line]) => String(line).startsWith('[ext-shim]'))).toHaveLength(malformed.length * 2)
    expect(warn).toHaveBeenCalledWith(`[ext-shim] refused a call of ${EXT} (frame:5): the method name is not a short string`)
    expect(warn).toHaveBeenCalledWith(`[ext-shim] refused a call of ${EXT} (worker:1): there are too many arguments`)
    expect(warn).toHaveBeenCalledWith(`[ext-shim] refused a call of ${EXT} (frame:5): the arguments are too large`)
  })

  it('lets the answer of a worker to a lent page through up to LENT_PAYLOAD_MAX, where another API is held to 4 Mi (LUC-529 F3)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { shimHandler, engine, fromWorker } = await rig()
    engine.manifests.set(`default:${EXT}`, { manifest_version: 3, permissions: ['history', 'scripting', 'activeTab'] })
    const answer = vi.spyOn(engine.lentAsks, 'answer').mockImplementation(() => undefined)
    // 6 Mi characters: legitimate for the handler of `lentTab` (it takes 16 Mi), and over what the door gives any other API.
    const value = { ok: true, value: 'x'.repeat(6 * 1024 * 1024) }
    await expect(fromWorker([EXT, 'lentTab', 'answer', [7, value]])).resolves.toBeUndefined()
    expect(answer).toHaveBeenCalledWith('default', EXT, 7, value, expect.any(Number))
    await expect(fromWorker([EXT, 'history', 'search', [value]])).rejects.toThrow('Malformed chrome.* call: the arguments are too large')
    expect(shimHandler).not.toHaveBeenCalled()
    // Over LENT_PAYLOAD_MAX the door still refuses, and the script that waits is told at once.
    answer.mockClear()
    await expect(fromWorker([EXT, 'lentTab', 'answer', [8, 'x'.repeat(16 * 1024 * 1024 + 1)]])).rejects.toThrow('the arguments are too large')
    expect(answer).toHaveBeenCalledWith('default', EXT, 8, { ok: false, error: expect.any(String) }, -1)
  })
})
