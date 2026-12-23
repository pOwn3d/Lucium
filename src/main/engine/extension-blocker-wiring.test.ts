// The blocker of Lucium and the requests of the extensions: what an extension asks for itself (its worker, its pages) goes through, as in Chrome,
// where a blocker does not see the requests of another extension. What a web page asks, content scripts included, is still judged.

import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', async () =>
  (await import('./electron-page.test-support')).electronStub({
    app: { getPath: () => '/tmp/lucium-test' },
    session: { defaultSession: {}, fromPartition: () => undefined }
  })
)
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

type Listener = (details: Record<string, unknown>, callback: (answer: Record<string, unknown>) => void) => void

/** The `onBeforeRequest` hook of a session whose blocker cancels everything it is asked about. */
function blockingHook(): Listener {
  let listener: Listener | null = null
  const session = {
    webRequest: { onBeforeRequest: (_filter: unknown, hook: Listener) => void (listener = hook), onBeforeSendHeaders: () => undefined, onHeadersReceived: () => undefined },
    protocol: { handle: () => undefined, unhandle: () => undefined }
  }
  const engine = Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    pageByContents: new Map(),
    requestHooks: new WeakMap(),
    extensionNets: new WeakMap(),
    headerHooks: new WeakMap(),
    standInSessions: new WeakSet(),
    signInSessions: new WeakSet(),
    localPageSessions: new WeakSet(),
    signIn: null
  })
  methods['installRequestBlocker']!.call(engine, session, () => () => true, '', () => null)
  return listener!
}

const answer = (details: Record<string, unknown>): Promise<Record<string, unknown>> => new Promise((resolve) => blockingHook()({ id: 1, url: 'https://tracker.test/collect', method: 'POST', ...details }, resolve))

const EXTENSION = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop'

describe('the blocker and the requests of the extensions', () => {
  it('lets through what an extension asks for itself', async () => {
    expect(await answer({ resourceType: 'xhr', initiatorOrigin: EXTENSION })).toEqual({ cancel: false })
    expect(await answer({ resourceType: 'ping', initiatorOrigin: EXTENSION })).toEqual({ cancel: false })
  })

  it('still judges what a web page asks, and what the browser gives no origin for', async () => {
    expect(await answer({ resourceType: 'xhr', initiatorOrigin: 'https://news.test' })).toEqual({ cancel: true })
    expect(await answer({ resourceType: 'xhr' })).toEqual({ cancel: true })
  })

  it('still judges the page a tab opens, even asked by an extension', async () => {
    expect(await answer({ resourceType: 'mainFrame', initiatorOrigin: EXTENSION })).toEqual({ cancel: true })
  })
})
