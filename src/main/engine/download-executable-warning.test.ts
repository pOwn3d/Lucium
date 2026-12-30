// The warning before a file that can run is saved, in the real `will-download` listener of the engine (stand-ins of the session, the download and the
// temporary folder): the file waits in the temporary folder, goes to its place when the user says yes, and is cancelled when they say no; an ordinary
// file, a resumption and a policy without the warning are not stopped.

import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

type DownloadListener = (event: { preventDefault(): void }, item: unknown, source: unknown) => void

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ app: { getPath: (name: string) => `/tmp/lucium-test-${name}` }, session: { defaultSession: {} } }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))
const system = vi.hoisted(() => ({ id: undefined as 'win32' | undefined }))
vi.mock('../platform', async (original) => {
  const real = await original<typeof import('../platform')>()
  return { ...real, currentPlatform: () => (system.id ? { ...real.currentPlatform(), id: system.id } : real.currentPlatform()) }
})
const quarantine = vi.hoisted(() => vi.fn(async (_path: string, _ports?: unknown): Promise<{ ok: true } | { ok: false; reason: string }> => ({ ok: true })))
vi.mock('./download-quarantine', () => ({ earlyQuarantine: () => () => undefined, quarantineDownload: quarantine }))

const { ElectronEngine } = await import('./electron-engine')
const { existsSync, mkdtempSync, readdirSync, writeFileSync } = await import('node:fs')
const { UnsavedRequests } = await import('./download-staging')
const { ReservedPaths } = await import('./download-paths')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

/** The question is asked in a later turn of the loop: a test that says it is not asked looks after that turn. */
const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5))

const folder = join('/tmp', 'lucium-test-downloads')
const waiting = join('/tmp', 'lucium-test-staging', 'dl-1', 'setup.pkg')

afterEach(() => vi.restoreAllMocks())

interface Options {
  filename?: string
  mime?: string
  confirm?: ((request: { filename: string; host: string }) => Promise<boolean>) | null | undefined
  resumed?: boolean
  resumedPath?: string
  /** The name an extension asked for. */
  extensionName?: string
  /** The real list of what the person asked for. */
  requests?: InstanceType<typeof UnsavedRequests>
  /** A download of a private window or of a container. */
  inScope?: boolean
  /** The folder downloads go to, when the test needs a real one. */
  folder?: string
  multiple?: () => Promise<boolean>
  gesture?: boolean
  unsaved?: boolean
  /** The answer of the « save as » box: the question of the place is asked when it is given. */
  ask?: (request: unknown) => Promise<unknown>
}

let sessionOfTheLast: object = {}

function download(options: Options = {}) {
  let listener: DownloadListener | undefined
  const ses = { on: (name: string, given: DownloadListener) => void (name === 'will-download' && (listener = given)), serviceWorkers: { getAllRunning: () => ({}) } }
  sessionOfTheLast = ses
  const staging = { allocate: vi.fn(() => waiting), moveOut: vi.fn(), release: vi.fn(), contains: () => true }
  const filename = options.filename ?? 'setup.pkg'
  const policy = { ask: options.ask ?? null, openUnsaved: options.unsaved === true, ...(options.multiple ? { confirmMultiple: options.multiple } : {}), ...(options.confirm === undefined ? {} : { confirmExecutable: options.confirm }) }
  const engine = Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    pages: new Map(),
    popups: { ownerKeyOf: () => undefined },
    pendingDownloads: { take: () => (options.extensionName ? { filename: options.extensionName } : undefined) },
    unsaved: options.requests ?? { take: () => options.unsaved === true, takeFromMenu: () => false },
    ...(options.folder ? { downloadFolder: () => options.folder } : {}),
    reservedPaths: new ReservedPaths(),
    downloads: new Map(),
    downloadListeners: [],
    downloadNamer: null,
    downloadPolicy: policy,
    downloadCounter: 0,
    staging,
    resume: options.resumed
      ? { takeExpected: () => ({ id: 'dl-old', path: options.resumedPath ?? join(folder, filename), startTime: 1 }), track: () => null }
      : null
  })
  const scope = options.inScope ? { prefix: 'ephemeral:1:', namer: null, downloadListeners: [], downloadPolicy: policy, dirResolver: undefined } : undefined
  methods['installDownloads']!.call(engine, ses, 'profile-1', scope)
  const handlers: Record<string, (...args: unknown[]) => void> = {}
  const item = {
    hasUserGesture: () => options.gesture !== false,
    getURL: () => 'https://files.example/get?token=secret',
    getURLChain: () => ['https://files.example/get?token=secret'],
    getMimeType: () => options.mime ?? 'application/octet-stream',
    getFilename: () => filename,
    setSavePath: vi.fn(),
    cancel: vi.fn(),
    resume: vi.fn(),
    getState: () => 'progressing',
    getReceivedBytes: () => 0,
    getTotalBytes: () => 10,
    isPaused: () => false,
    canResume: () => false,
    on: (name: string, handler: (...args: unknown[]) => void) => void (handlers[name] = handler),
    once: (name: string, handler: (...args: unknown[]) => void) => void (handlers[name] = handler)
  }
  listener!({ preventDefault: () => undefined }, item, null)
  const finish = async () => {
    handlers['done']!({}, 'completed')
    // The end of the download is handled after the answer; the stand-in of the temporary folder is told last (`release`).
    await vi.waitFor(() => expect(staging.release).toHaveBeenCalled())
  }
  return { item, staging, finish, done: (state = 'completed') => handlers['done']!({}, state), again: () => listener!({ preventDefault: () => undefined }, item, null) }
}

describe('a file that can run, with the warning on', () => {
  it('waits in the temporary folder, tells the user its name and host (never its address), and goes to the downloads folder on a yes', async () => {
    const confirm = vi.fn(async () => true)
    const { item, staging, finish } = download({ confirm })
    expect(item.setSavePath).toHaveBeenCalledWith(waiting)
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledWith({ filename: 'setup.pkg', host: 'files.example' }))
    await finish()
    expect(item.cancel).not.toHaveBeenCalled()
    expect(staging.moveOut).toHaveBeenCalledWith(waiting, join(folder, 'setup.pkg'))
  })

  it('is cancelled on a no, and nothing is moved to the downloads folder', async () => {
    const { item, staging, finish } = download({ confirm: async () => false })
    await vi.waitFor(() => expect(item.cancel).toHaveBeenCalledTimes(1))
    await finish()
    expect(staging.moveOut).not.toHaveBeenCalled()
  })

  it('is cancelled, with a line in the log, when the question itself fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { item, staging, finish } = download({ confirm: async () => Promise.reject(new Error('no window')) })
    await vi.waitFor(() => expect(item.cancel).toHaveBeenCalledTimes(1))
    await finish()
    expect(staging.moveOut).not.toHaveBeenCalled()
    expect(error.mock.calls.some((call) => String(call[0]).includes('the question before download'))).toBe(true)
  })
})

describe('a download that is not stopped', () => {
  it('is an ordinary file: it goes straight to the downloads folder, with no question', async () => {
    const confirm = vi.fn(async () => true)
    const { item, staging } = download({ confirm, filename: 'photo.png', mime: 'image/png' })
    await later()
    expect(confirm).not.toHaveBeenCalled()
    expect(staging.allocate).not.toHaveBeenCalled()
    expect(item.setSavePath).toHaveBeenCalledWith(join(folder, 'photo.png.lcpart'))
  })

  it('is a file that can run when the warning is off: no question, the folder at once', async () => {
    for (const confirm of [null, undefined]) {
      const { item, staging } = download({ confirm })
      expect(staging.allocate).not.toHaveBeenCalled()
      expect(item.setSavePath).toHaveBeenCalledWith(join(folder, 'setup.pkg.lcpart'))
    }
  })

  it('is a resumption after a restart: the record names the file, and no question is asked', async () => {
    const confirm = vi.fn(async () => true)
    const { item, staging } = download({ confirm, resumed: true })
    await later()
    expect(confirm).not.toHaveBeenCalled()
    expect(staging.allocate).not.toHaveBeenCalled()
    expect(item.setSavePath).toHaveBeenCalledWith(join(folder, 'setup.pkg'))
  })
})

describe('a place for a download that is not a file path', () => {
  it('cancels the download and leaves the refused string out of the log: it can name a private folder', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { item } = download({ filename: 'photo.png', mime: 'image/png', ask: async () => 'relative/private-client-name.png' })
    await vi.waitFor(() => expect(item.cancel).toHaveBeenCalledTimes(1))
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('is not a file path'))
    expect(JSON.stringify(logged.mock.calls)).not.toContain('private-client-name')
  })
})

describe('the mark of a finished download', () => {
  it.each([
    { inScope: false, private: false },
    { inScope: true, private: true }
  ])('is told where the file came from, and whether that is private (scope: $inScope)', async (row) => {
    quarantine.mockClear()
    const { finish } = download({ confirm: async () => true, inScope: row.inScope })
    await finish()
    expect(quarantine).toHaveBeenCalledExactlyOnceWith(join(folder, 'setup.pkg'), { source: { url: 'https://files.example/get?token=secret', private: row.private } })
  })

  it('is logged with its reason when it cannot be written', async () => {
    quarantine.mockResolvedValueOnce({ ok: false, reason: 'EINVAL: the volume holds no stream' })
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { finish } = download({ confirm: async () => true })
    await finish()
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('EINVAL: the volume holds no stream'))
  })
})

describe('a download resumed from a record without the waiting name (an earlier version)', () => {
  it('keeps its name once whole', async () => {
    const real = mkdtempSync(join(tmpdir(), 'lucium-part-'))
    const { done } = download({ filename: 'archive.zip', mime: 'application/zip', folder: real, resumed: true, resumedPath: join(real, 'archive.zip') })
    writeFileSync(join(real, 'archive.zip'), 'x')
    done()
    await later()
    expect(readdirSync(real)).toEqual(['archive.zip'])
  })
})

describe('the name of a download on Windows', () => {
  afterEach(() => void (system.id = undefined))

  it('loses what Windows cannot write, in the name an extension chose too', () => {
    system.id = 'win32'
    const { item } = download({ filename: 'x', mime: 'image/png', extensionName: 'sous:dossier/a?b.png', folder: mkdtempSync(join(tmpdir(), 'lucium-win-')) })
    expect(item.setSavePath).toHaveBeenCalledWith(expect.stringMatching(/sous_dossier[\\/]a_b\.png\.lcpart$/))
  })
})

describe('a download being written', () => {
  it('waits under another name and takes its own once whole', async () => {
    const real = mkdtempSync(join(tmpdir(), 'lucium-part-'))
    const { item, done } = download({ filename: 'photo.png', mime: 'image/png', folder: real })
    const writing = join(real, 'photo.png.lcpart')
    expect(item.setSavePath).toHaveBeenCalledWith(writing)
    writeFileSync(writing, 'x')
    expect(existsSync(join(real, 'photo.png'))).toBe(false)
    done()
    await vi.waitFor(() => expect(existsSync(join(real, 'photo.png'))).toBe(true))
    expect(existsSync(writing)).toBe(false)
  })

  it('keeps the waiting name when it stops short', async () => {
    const real = mkdtempSync(join(tmpdir(), 'lucium-part-'))
    const { done } = download({ filename: 'photo.png', mime: 'image/png', folder: real })
    writeFileSync(join(real, 'photo.png.lcpart'), 'x')
    done('interrupted')
    await later()
    expect(existsSync(join(real, 'photo.png'))).toBe(false)
  })
})

describe('downloads nobody clicked for', () => {
  it('asks before the second one of a site, and cancels it on a no', async () => {
    const multiple = vi.fn(async () => false)
    const { item, again } = download({ filename: 'photo.png', mime: 'image/png', multiple, gesture: false })
    await later()
    expect(multiple).not.toHaveBeenCalled()
    again()
    await vi.waitFor(() => expect(item.cancel).toHaveBeenCalledTimes(1))
    expect(multiple).toHaveBeenCalledTimes(1)
  })

  it('asks nothing for a download asked in a menu of Lucium, which carries no gesture', async () => {
    const multiple = vi.fn(async () => true)
    const unsaved = new UnsavedRequests()
    const { again } = download({ filename: 'photo.png', mime: 'image/png', multiple, gesture: false, requests: unsaved })
    unsaved.expectFromMenu(sessionOfTheLast, 'https://files.example/get?token=secret')
    again()
    await later()
    expect(multiple).not.toHaveBeenCalled()
  })

  it('asks nothing for a download that was clicked', async () => {
    const multiple = vi.fn(async () => true)
    const { again } = download({ filename: 'photo.png', mime: 'image/png', multiple })
    again()
    await later()
    expect(multiple).not.toHaveBeenCalled()
  })
})
