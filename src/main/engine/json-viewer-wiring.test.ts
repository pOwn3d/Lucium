// The JSON viewer in the hook of the answers of a session (installResponsePolicy, electron-engine-network.ts): the one hook of the session, never a second;
// widened to the documents of http only while the setting is on; and a session that is not asked costs what it cost before. Run on the stand-ins of the engine
// and the session of local-file-wiring.test.ts.

import { readFileSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

type Listener = (details: Record<string, unknown>, callback: (answer: Record<string, unknown>) => void) => void

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ app: { getPath: () => '/tmp/lucium-test' } }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const { JsonViewer } = await import('./json-viewer')
const { PendingReads } = await import('./local-file-guard')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

type Hook = { filter: { urls: string[]; types?: string[] } | null; listener: Listener | null }
function fakeSession() {
  const received: Hook = { filter: null, listener: null }
  const unused: Hook = { filter: null, listener: null }
  return {
    received,
    webRequest: { onHeadersReceived: (filter: Hook['filter'], listener?: Listener) => Object.assign(received, { filter, listener: listener ?? null }), onBeforeRequest: () => undefined, onBeforeSendHeaders: () => unused },
    protocol: { handle: () => undefined, unhandle: () => undefined },
    isPersistent: () => false,
    getStoragePath: () => null
  }
}

function engineWith(viewer: InstanceType<typeof JsonViewer>, ses: ReturnType<typeof fakeSession>) {
  const engine = Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    requestBlocker: null,
    privacy: null,
    scopes: new Map(),
    profiles: new Map([['p', { session: ses }]]),
    pages: new Map(),
    localPageSessions: new WeakSet(),
    headerHooks: new WeakMap(),
    standInSessions: new WeakSet(),
    standInWords: new WeakMap(),
    extensionNets: new WeakMap(),
    localPageReads: new PendingReads(),
    jsonViewer: viewer,
    siteIcons: { clear: () => undefined }
  })
  methods['installResponsePolicy']!.call(engine, ses, () => null)
  return engine
}

const answer = (listener: Listener, details: Record<string, unknown>): Promise<Record<string, unknown>> => new Promise((resolve) => listener(details, resolve))
const JSON_DOCUMENT = { id: 1, url: 'http://localhost:3000/api/items', resourceType: 'mainFrame', statusCode: 200, webContentsId: 7, responseHeaders: { 'Content-Type': ['application/json'] } }

describe('the hook of the answers, with the JSON viewer off (the default)', () => {
  it('sees the https documents only, as before, and does not hand anything to the viewer', async () => {
    const viewer = new JsonViewer()
    const note = vi.spyOn(viewer, 'noteAnswer')
    const ses = fakeSession()
    engineWith(viewer, ses)
    expect(ses.received.filter).toEqual({ urls: ['https://*/*'], types: ['mainFrame'] })
    expect(await answer(ses.received.listener!, { ...JSON_DOCUMENT, url: 'https://api.example/items' })).toEqual({})
    expect(note).not.toHaveBeenCalled()
  })
})

describe('switching the JSON viewer on and off', () => {
  it('installs the hook of each session again, with the documents of http too while it is on, and the one filter of before when it goes off', () => {
    const viewer = new JsonViewer()
    const ses = fakeSession()
    const engine = engineWith(viewer, ses)
    methods['setJsonViewer']!.call(engine, true)
    expect(viewer.enabled).toBe(true)
    expect(ses.received.filter).toEqual({ urls: ['http://*/*', 'https://*/*'], types: ['mainFrame'] })
    methods['setJsonViewer']!.call(engine, false)
    expect(viewer.enabled).toBe(false)
    expect(ses.received.filter).toEqual({ urls: ['https://*/*'], types: ['mainFrame'] })
  })

  it('binds the pages that exist when it goes on, and lets them go when it goes off', () => {
    const viewer = new JsonViewer()
    const ses = fakeSession()
    const engine = engineWith(viewer, ses)
    const page = Object.assign(new EventEmitter(), { id: 7, isDestroyed: () => false, getURL: () => 'about:blank' })
    ;(engine['pages'] as Map<string, unknown>).set('a', { webContents: page })
    methods['setJsonViewer']!.call(engine, true)
    expect(page.listenerCount('did-finish-load')).toBe(1)
    methods['setJsonViewer']!.call(engine, false)
    expect(page.eventNames()).toEqual([])
  })

  it('does the same for the sessions of private windows and containers', () => {
    const viewer = new JsonViewer()
    const profile = fakeSession()
    const scoped = fakeSession()
    const engine = engineWith(viewer, profile)
    ;(engine['scopes'] as Map<string, unknown>).set('private', { session: scoped })
    methods['installResponsePolicy']!.call(engine, scoped, () => null)
    expect(scoped.received.filter).toEqual({ urls: ['https://*/*'], types: ['mainFrame'] })
    methods['setJsonViewer']!.call(engine, true)
    expect(scoped.received.filter).toEqual({ urls: ['http://*/*', 'https://*/*'], types: ['mainFrame'] })
    expect(profile.received.filter).toEqual({ urls: ['http://*/*', 'https://*/*'], types: ['mainFrame'] })
  })

  it('does nothing when the setting does not change', () => {
    const viewer = new JsonViewer()
    const set = vi.spyOn(viewer, 'set')
    const engine = engineWith(viewer, fakeSession())
    methods['setJsonViewer']!.call(engine, false)
    expect(set).not.toHaveBeenCalled()
  })
})

describe('the hook of the answers, with the JSON viewer on', () => {
  async function onSession() {
    const viewer = new JsonViewer()
    const ses = fakeSession()
    const engine = engineWith(viewer, ses)
    const page = Object.assign(new EventEmitter(), { id: 7, isDestroyed: () => false, getURL: () => 'http://localhost:3000/api/items', executeJavaScriptInIsolatedWorld: vi.fn().mockResolvedValue(false), insertCSS: vi.fn() })
    ;(engine['pages'] as Map<string, unknown>).set('a', { webContents: page })
    methods['setJsonViewer']!.call(engine, true)
    return { viewer, ses, page }
  }

  it('marks the tab of a main document that may be JSON, whose answer it leaves exactly as it came', async () => {
    const { ses, page } = await onSession()
    expect(await answer(ses.received.listener!, JSON_DOCUMENT)).toEqual({})
    page.emit('did-finish-load')
    await new Promise((resolve) => setImmediate(resolve))
    // The page was looked at (the probe, which said no here): that is what the mark is for.
    expect(page.executeJavaScriptInIsolatedWorld).toHaveBeenCalledTimes(1)
  })

  it('marks nothing for a document that is not JSON, or for a request that is not a main document', async () => {
    const { ses, page } = await onSession()
    await answer(ses.received.listener!, { ...JSON_DOCUMENT, responseHeaders: { 'Content-Type': ['text/html'] } })
    await answer(ses.received.listener!, { ...JSON_DOCUMENT, resourceType: 'xhr' })
    page.emit('did-finish-load')
    await new Promise((resolve) => setImmediate(resolve))
    expect(page.executeJavaScriptInIsolatedWorld).not.toHaveBeenCalled()
  })

  it('is still the one hook of the session: it is installed again, never added to', async () => {
    const { ses } = await onSession()
    const listener = ses.received.listener
    expect(listener).not.toBeNull()
    const source = readFileSync(join(process.cwd(), 'src/main/engine/electron-engine-network.ts'), 'utf8')
    expect(source.match(/\.onHeadersReceived\(/g)).toHaveLength(1)
    expect(source).toMatch(/if \(viewing && details\.resourceType === 'mainFrame'\) this\.jsonViewer\.noteAnswer\(details\)/)
  })
})
