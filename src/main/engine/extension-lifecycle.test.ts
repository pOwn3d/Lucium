// What a Manifest V2 background page is told: its load (`takeLifecycle`) and the events of Lucium's own APIs (`emitShimEvent`).

import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', async () =>
  (await import('./electron-page.test-support')).electronStub({
    app: { getPath: (name: string) => `/tmp/lucium-test-${name}` },
    session: { defaultSession: {} }
  })
)
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: any[]) => any>

const EXT = 'abcdefghijklmnopabcdefghijklmnop'

function engine(previous?: string) {
  return Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    lifecycleHeld: new Map(),
    lifecycleWaiting: new Map(),
    loaded: new Set(),
    manifests: new Map(),
    extensionLedger: () => ({ versionOf: () => previous, record: () => {} }),
    deliverToWorker: () => Promise.resolve()
  })
}

const installed = [{ event: 'onInstalled', details: { reason: 'install' } }]

describe('the load of an extension, asked by its background page', () => {
  it('is answered once, whether the page asks before or after the load is announced', async () => {
    const early = engine()
    const answer = methods['takeLifecycle']!.call(early, EXT, 'default')
    methods['announceLifecycle']!.call(early, 'default', EXT, '1.0')
    await expect(answer).resolves.toEqual(installed)
    await expect(methods['takeLifecycle']!.call(early, EXT, 'default')).resolves.toEqual([])

    const late = engine()
    methods['announceLifecycle']!.call(late, 'default', EXT, '1.0')
    await expect(methods['takeLifecycle']!.call(late, EXT, 'default')).resolves.toEqual(installed)
    await expect(methods['takeLifecycle']!.call(late, EXT, 'default')).resolves.toEqual([])
  })

  it('is announced afresh after an unload', async () => {
    const one = engine('1.0')
    methods['announceLifecycle']!.call(one, 'default', EXT, '1.0')
    await methods['takeLifecycle']!.call(one, EXT, 'default')
    methods['forgetLoaded']!.call(one, 'default', EXT)
    const answer = methods['takeLifecycle']!.call(one, EXT, 'default')
    methods['announceLifecycle']!.call(one, 'default', EXT, '1.0')
    await expect(answer).resolves.toEqual([{ event: 'onStartup' }])
  })
})

describe('an event of Lucium’s own APIs', () => {
  it('reaches the background page of the extension with the permission, in its profile only, and requests are not doubled', () => {
    const page = (profile: string) => ({ session: profile, send: vi.fn(), isDestroyed: () => false, getURL: () => `chrome-extension://${EXT}/_generated_background_page.html` })
    const mine = page('default')
    const other = page('work')
    const one = Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
      manifests: new Map([[`default:${EXT}`, { manifest_version: 2, permissions: ['downloads', 'webRequest'] }], [`work:${EXT}`, { manifest_version: 2, permissions: ['downloads'] }]]),
      extensionWorkers: new Set(),
      extensionFrames: new Set(),
      backgroundPages: new Set([mine, other]),
      profileOfSession: (session: string) => session
    })
    methods['emitShimEvent']!.call(one, EXT, 'downloads', 'onCreated', [{ id: 1 }], 'default')
    expect(mine.send).toHaveBeenCalledWith(expect.any(String), 'downloads', 'onCreated', [{ id: 1 }])
    expect(other.send).not.toHaveBeenCalled()
    mine.send.mockClear()
    methods['emitShimEvent']!.call(one, EXT, 'history', 'onVisited', [], 'default')
    methods['emitShimEvent']!.call(one, EXT, 'webRequest', 'onCompleted', [], 'default')
    expect(mine.send).not.toHaveBeenCalled()
  })
})
