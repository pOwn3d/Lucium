// A download that is cut, against a real server on this machine: the link redirects to an address good for one request, and the connection drops in the
// middle of the file. The real `will-download` listener of the engine runs; the stand-in of the session asks the server as Chromium does.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, get, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DownloadInfo } from '@shared/model'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ app: { getPath: (name: string) => `/tmp/lucium-test-${name}` }, session: { defaultSession: {} } }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))
vi.mock('./download-quarantine', () => ({ earlyQuarantine: () => () => undefined, quarantineDownload: async () => ({ ok: true }) }))

const { ElectronEngine } = await import('./electron-engine')
const { DownloadRetries, RETRY_WAIT_MS, documentMethods } = await import('./download-retry')
const { ReservedPaths } = await import('./download-paths')
const { RequestedDownloads } = await import('./requested-downloads')
const { UnsavedRequests } = await import('./download-staging')

const FILE = Buffer.from('0123456789'.repeat(1000))
let server: Server
let origin = ''
let folder = ''
let cuts = 0
let asked: string[] = []
const spent = new Set<string>()

beforeEach(async () => {
  cuts = 1
  asked = []
  spent.clear()
  folder = mkdtempSync(join(tmpdir(), 'lucium-retry-'))
  let tokens = 0
  server = createServer((request, response) => {
    asked.push(request.url!)
    if (request.url === '/link') return void response.writeHead(302, { location: `/file?token=${++tokens}` }).end()
    if (!request.url!.startsWith('/file') || spent.has(request.url!)) return void response.writeHead(403).end()
    spent.add(request.url!)
    response.writeHead(200, { 'content-type': 'application/zip', 'content-length': FILE.length })
    if (cuts-- <= 0) return void response.end(FILE)
    response.write(FILE.subarray(0, 4000), () => setTimeout(() => response.destroy(), 20))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterEach(async () => {
  vi.useRealTimers()
  await new Promise((resolve) => server.close(resolve))
  rmSync(folder, { recursive: true, force: true })
})

const answerOf = (url: string): Promise<IncomingMessage> => new Promise((resolve, reject) => get(url, resolve).on('error', reject))

/** The engine with one session whose downloads are real requests to the server above. */
function engineOn(options: { method?: string; workers?: string[] } = {}) {
  type Listener = (event: { preventDefault(): void }, item: unknown, source: unknown) => void
  let listener: Listener | undefined
  const rows = new Map<string, DownloadInfo>()
  /** What Chromium does with an address to download: the redirections, then the file, written as it comes; not resumable, as a server with no validator. */
  const fetchFile = async (url: string, source: object | null): Promise<void> => {
    const chain = [url]
    if (source) documentMethods.note(ses, url, options.method ?? 'GET')
    let answer = await answerOf(url)
    while (answer.headers.location) {
      answer.resume()
      chain.push(new URL(answer.headers.location, url).href)
      answer = await answerOf(chain.at(-1)!)
    }
    // A refusal begins no download.
    if (answer.statusCode !== 200) return void answer.resume()
    const heard: Record<string, (event: object, state: string) => void> = {}
    const parts: Buffer[] = []
    let path = ''
    const received = (): number => parts.reduce((sum, part) => sum + part.length, 0)
    const item = {
      getURL: () => chain.at(-1), getURLChain: () => chain, getFilename: () => 'files.zip', getMimeType: () => 'application/zip', hasUserGesture: () => source !== null,
      setSavePath: (given: string) => void (path = given), getState: () => 'progressing', isPaused: () => false, canResume: () => false, cancel: () => undefined,
      getReceivedBytes: received, getTotalBytes: () => FILE.length,
      on: (name: string, handler: (typeof heard)[string]) => void (heard[name] = handler), once: (name: string, handler: (typeof heard)[string]) => void (heard[name] = handler)
    }
    listener!({ preventDefault: () => undefined }, item, source)
    answer.on('data', (part: Buffer) => void parts.push(part))
    // Cut before the end: `aborted`, then an error on the message.
    answer.on('error', () => undefined)
    answer.on('close', () => {
      writeFileSync(path, Buffer.concat(parts))
      heard['done']!({}, answer.complete ? 'completed' : 'interrupted')
    })
  }
  const ses = {
    on: (name: string, given: Listener) => void (name === 'will-download' && (listener = given)),
    serviceWorkers: { getAllRunning: () => Object.fromEntries((options.workers ?? []).map((scope, i) => [i, { scope }])) },
    downloadURL: vi.fn((url: string) => void fetchFile(url, null))
  }
  const engine = Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    pages: new Map(), popups: { ownerKeyOf: () => undefined }, pendingDownloads: new RequestedDownloads(), unsaved: new UnsavedRequests(), reservedPaths: new ReservedPaths(),
    downloads: new Map(), downloadListeners: [(info: DownloadInfo) => void rows.set(info.id, info)], downloadNamer: null, downloadPolicy: { ask: null, openUnsaved: false },
    downloadFolder: () => folder, downloadCounter: 0, staging: null, resume: null
  }) as unknown as { installDownloads(ses: unknown, profile: string): void; retryDownload(id: string): Promise<boolean>; forgetSavedDownload(id: string): void }
  engine.installDownloads(ses, 'profile-1')
  const ended = async (id: string, state: DownloadInfo['state']): Promise<DownloadInfo> => {
    await vi.waitFor(() => expect(rows.get(id)?.state).toBe(state))
    return rows.get(id)!
  }
  return { engine, ses, rows, ended, click: (path: string) => fetchFile(origin + path, {}) }
}

describe('a download whose connection drops', () => {
  it('is asked again from its link, which gives a new address good for one request, and ends whole in the same row', async () => {
    const { engine, rows, ended, click } = engineOn()
    await click('/link')
    expect(await ended('dl-1', 'interrupted')).toMatchObject({ retryable: true, receivedBytes: 4000 })
    // The address the file came from is spent: asked again as it is, the server refuses it.
    expect((await answerOf(`${origin}/file?token=1`)).statusCode).toBe(403)
    expect(await engine.retryDownload('dl-1')).toBe(true)
    const whole = await ended('dl-1', 'completed')
    expect(readFileSync(whole.path).equals(FILE)).toBe(true)
    expect([[...rows.keys()], asked.filter((path) => path === '/link').length]).toEqual([['dl-1'], 2])
  })

  it('that is cut a second time can be asked again a second time', async () => {
    cuts = 2
    const { engine, rows, ended, click } = engineOn()
    await click('/link')
    await ended('dl-1', 'interrupted')
    rows.clear()
    expect(await engine.retryDownload('dl-1')).toBe(true)
    await ended('dl-1', 'interrupted')
    expect(await engine.retryDownload('dl-1')).toBe(true)
    await ended('dl-1', 'completed')
  })

  it('is not asked again when it answered a form: only its page can send the form', async () => {
    const { engine, ses, ended, click } = engineOn({ method: 'POST' })
    await click('/link')
    expect((await ended('dl-1', 'interrupted')).retryable).toBe(false)
    expect(await engine.retryDownload('dl-1')).toBe(false)
    expect(ses.downloadURL).not.toHaveBeenCalled()
  })

  it('is forgotten with its row', async () => {
    const { engine, ses, ended, click } = engineOn()
    await click('/link')
    await ended('dl-1', 'interrupted')
    engine.forgetSavedDownload('dl-1')
    expect(await engine.retryDownload('dl-1')).toBe(false)
    expect(ses.downloadURL).not.toHaveBeenCalled()
  })
})

it('says so when the server gives nothing in time', async () => {
  vi.useFakeTimers()
  const retries = new DownloadRetries<{ downloadURL(url: string): void }>()
  const ses = { downloadURL: vi.fn() }
  retries.keep('dl-1', ses, 'https://files.example/a')
  const answer = retries.ask('dl-1')
  // A second click asks for nothing more.
  void retries.ask('dl-1')
  await vi.advanceTimersByTimeAsync(RETRY_WAIT_MS)
  expect(await answer).toBe(false)
  expect(ses.downloadURL).toHaveBeenCalledTimes(1)
  // Too late: what begins now is another download.
  expect(retries.take(ses, null, ['https://files.example/a'])).toBeNull()
})
