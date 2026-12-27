// The language of one site in the header hook of a session of pages (shared/site-language.ts): installed only when a site has a choice, and written on the
// requests to that host alone. Stand-ins of the engine and the session.

import { describe, expect, it, vi } from 'vitest'

type Listener = (details: Record<string, unknown>, callback: (answer: Record<string, unknown>) => void) => void
type Hook = { filter: { urls: string[]; types?: string[] } | null; listener: Listener | null }

vi.mock('electron', async () =>
  (await import('./electron-page.test-support')).electronStub({
    app: { getPath: () => '/tmp/lucium-test' },
    session: { defaultSession: {}, fromPartition: () => undefined }
  })
)
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const { PendingReads } = await import('./local-file-guard')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

function fakeSession() {
  const sending: Hook = { filter: null, listener: null }
  const received: Hook = { filter: null, listener: null }
  const keep = (into: Hook) => (filter: Hook['filter'], listener?: Listener) => {
    into.filter = filter
    into.listener = listener ?? null
  }
  return {
    sending,
    received,
    webRequest: { onBeforeRequest: () => undefined, onBeforeSendHeaders: keep(sending), onHeadersReceived: keep(received) },
    protocol: { handle: () => undefined, unhandle: () => undefined },
    isPersistent: () => false,
    getStoragePath: () => null
  }
}

function idleEngine(): Record<string, unknown> {
  return Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    requestBlocker: null,
    privacy: null,
    pageByContents: new Map(),
    scopes: new Map(),
    localPageSessions: new WeakSet(),
    headerHooks: new WeakMap(),
    signIn: null,
    signInSessions: new WeakSet(),
    requestHooks: new WeakMap(),
    extensionNets: new WeakMap(),
    localPageReads: new PendingReads(),
    standInSessions: new WeakSet(),
    standInWords: new WeakMap(),
    ownRequests: { set: () => undefined },
    profiles: new Map(),
    jsonViewer: { enabled: false },
    siteIcons: { clear: () => undefined }
  })
}

const OFF = { httpsUpgrade: false, globalPrivacyControl: false, stripTrackingParams: false, blockThirdPartyCookies: false, thirdPartyCookieExceptions: [] as string[], trimReferer: false, httpsOnly: false, httpsOnlyExceptions: [] as string[] }
const answer = (listener: Listener, url: string, resourceType = 'image'): Promise<Record<string, unknown>> =>
  new Promise((resolve) => listener({ id: 1, url, method: 'GET', resourceType, webContents: { getURL: () => url, isDestroyed: () => false, id: 7 }, requestHeaders: { 'Accept-Language': 'fr' } }, resolve))

describe('the language of a site in the header hook', () => {
  it('sees every request and speaks the chosen language to that host alone', async () => {
    const ses = fakeSession()
    const engine = idleEngine()
    methods['installRequestBlocker']!.call(engine, ses, () => null, '', () => ({ ...OFF, siteLanguage: { 'example.org': 'de' } }))
    methods['installResponsePolicy']!.call(engine, ses, () => null)
    expect(ses.sending.filter).toEqual({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] })
    expect(await answer(ses.sending.listener!, 'https://example.org/a.png')).toEqual({ requestHeaders: { 'Accept-Language': 'de' } })
    expect(await answer(ses.sending.listener!, 'https://other.net/a.png')).toEqual({})
  })
})
