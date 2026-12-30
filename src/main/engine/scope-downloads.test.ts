// A download that starts in a private context or in a container goes where the shell says for the tab it started from: such a context is of no
// profile, so the engine hands the page of the download to the resolver of the context. The real `will-download` listener of the engine runs
// with stand-ins of the session and of the download.

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

type DownloadListener = (event: { preventDefault(): void }, item: unknown, source: unknown) => void

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ app: { getPath: (name: string) => `/tmp/lucium-test-${name}` }, session: { defaultSession: {} } }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const { ReservedPaths } = await import('./download-paths')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

// The folder the stand-in of `app.getPath('downloads')` gives, as the path module of the system writes it back (`\tmp\…` on Windows).
const systemFolder = join('/tmp', 'lucium-test-downloads')
const made: string[] = []
afterEach(() => {
  for (const folder of made.splice(0)) rmSync(folder, { recursive: true, force: true })
})

/** A download of `rapport.pdf` started by the page `pageKey` of a context whose pages are named `ephemeral:1/<tab>`. */
function downloadIn(resolver: ((context: string, pageId?: string) => string | undefined) | null, pageKey: string | undefined, { policy = { ask: null, openUnsaved: false } as object, popup = false, context = true, filename = 'rapport.pdf', told = [] as Array<{ private?: boolean }>, key = 'ephemeral:1' } = {}) {
  let listener: DownloadListener | undefined
  const ses = { on: (name: string, given: DownloadListener) => void (name === 'will-download' && (listener = given)), serviceWorkers: { getAllRunning: () => ({}) } }
  const source = { id: 7 }
  const scope = { key, prefix: `${key}/`, namer: null, dirResolver: resolver, downloadPolicy: policy, downloadListeners: [(info: { private?: boolean }) => void told.push(info)] }
  const engine = Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    pages: new Map(pageKey === undefined || popup ? [] : [[pageKey, { webContents: source }]]),
    popups: { ownerKeyOf: () => (popup ? pageKey : undefined) },
    // A download of no context is of the engine itself.
    downloadListeners: [],
    downloadNamer: null,
    downloadDirResolver: null,
    downloadPolicy: policy,
    pendingDownloads: { take: () => undefined },
    unsaved: { take: () => false },
    staging: { allocate: () => join(tmpdir(), 'lucium-scope-staging', filename), release: () => undefined, contains: () => true },
    reservedPaths: new ReservedPaths(),
    downloads: new Map(),
    downloadCounter: 0,
    resume: null
  })
  methods['installDownloads']!.call(engine, ses, context ? scope.key : 'profile-1', context ? scope : undefined)
  const item = {
    getURL: () => 'https://site.example/rapport.pdf',
    getURLChain: () => ['https://site.example/rapport.pdf'],
    getMimeType: () => 'application/pdf',
    getFilename: () => filename,
    cancel: vi.fn(),
    resume: vi.fn(),
    setSavePath: vi.fn(),
    getState: () => 'progressing',
    getReceivedBytes: () => 0,
    getTotalBytes: () => 10,
    isPaused: () => false,
    canResume: () => false,
    on: () => undefined,
    once: () => undefined
  }
  listener!({ preventDefault: () => undefined }, item, pageKey === undefined ? null : source)
  return item.setSavePath.mock.calls[0]?.[0] as string | undefined
}

describe('the page the questions of a download name', () => {
  /** What the two questions are told, for a download of a page named `pageKey`, or of a popup of that page (`popup`). */
  async function askedBy(pageKey: string | undefined, { popup = false, context = true } = {}) {
    const ask = vi.fn(async (_request: { pageId?: string }) => null)
    const confirmExecutable = vi.fn(async (_request: { pageId?: string }) => true)
    downloadIn(null, pageKey, { policy: { ask, openUnsaved: false, confirmExecutable }, popup, context, filename: 'setup.pkg' })
    await vi.waitFor(() => expect(ask).toHaveBeenCalled())
    return [confirmExecutable.mock.calls[0]![0].pageId, ask.mock.calls[0]![0].pageId]
  }

  it('is the tab, named without the mark of its context', async () => {
    expect(await askedBy('ephemeral:1/tab-9')).toEqual(['tab-9', 'tab-9'])
    expect(await askedBy('tab-3', { context: false })).toEqual(['tab-3', 'tab-3'])
  })

  it('is the tab that opened the popup the download started in', async () => {
    expect(await askedBy('ephemeral:1/tab-9', { popup: true })).toEqual(['tab-9', 'tab-9'])
    expect(await askedBy('tab-3', { popup: true, context: false })).toEqual(['tab-3', 'tab-3'])
  })

  it('is none when no page started the download', async () => {
    expect(await askedBy(undefined)).toEqual([undefined, undefined])
  })
})

describe('the folder of a download started in a private context or a container', () => {
  it('is the one the shell gives for the tab the download started from, named without the mark of its context', () => {
    const own = mkdtempSync(join(tmpdir(), 'lucium-scope-downloads-'))
    made.push(own)
    const resolver = vi.fn((_context: string, pageId?: string) => (pageId === 'tab-9' ? own : undefined))
    const path = downloadIn(resolver, 'ephemeral:1/tab-9')
    expect(resolver).toHaveBeenCalledWith('ephemeral:1', 'tab-9')
    expect(path).toBe(join(own, 'rapport.pdf.lcpart'))
  })

  it('is the folder of the system when no page started the download, when the page is of another context, and when the shell names none', () => {
    const resolver = vi.fn((_context: string, pageId?: string) => (pageId === undefined ? undefined : '/nowhere/that/exists'))
    expect(dirname(downloadIn(resolver, undefined)!)).toBe(systemFolder)
    expect(dirname(downloadIn(resolver, 'tab-of-a-profile')!)).toBe(systemFolder)
    expect(resolver.mock.calls.map((call) => call[1])).toEqual([undefined, undefined])
    expect(dirname(downloadIn(null, 'ephemeral:1/tab-9')!)).toBe(systemFolder)
  })
})

describe('a download told to the window', () => {
  it('is marked private in a private context, not in a container', () => {
    const secret: Array<{ private?: boolean }> = []
    downloadIn(null, undefined, { told: secret })
    const container: Array<{ private?: boolean }> = []
    downloadIn(null, undefined, { told: container, key: 'container:work' })
    expect(secret[0]!.private).toBe(true)
    expect(container[0]!.private).toBeUndefined()
  })
})
