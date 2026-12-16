// The refusal of passkey creation in the hook of the answers (installResponsePolicy, electron-engine-network.ts): in a session held in memory, in a
// build that serves Touch ID, the frames and the Google sign-in pages are answered with it; nowhere else.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

type Listener = (details: Record<string, unknown>, callback: (answer: { responseHeaders?: Record<string, string[]> }) => void) => void

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ app: { getPath: () => '/tmp/lucium-test' } }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const { JsonViewer } = await import('./json-viewer')
const { PendingReads } = await import('./local-file-guard')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

function hooked(passkeys: boolean, persistent: boolean) {
  const hook: { filter: unknown; listener: Listener | null } = { filter: null, listener: null }
  const ses = {
    webRequest: { onHeadersReceived: (filter: unknown, listener: Listener) => Object.assign(hook, { filter, listener }), onBeforeRequest: () => undefined, onBeforeSendHeaders: () => undefined },
    protocol: { handle: () => undefined, unhandle: () => undefined },
    isPersistent: () => persistent,
    getStoragePath: () => null
  }
  const engine = Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    passkeys,
    localPageSessions: new WeakSet(),
    headerHooks: new WeakMap(),
    standInSessions: new WeakSet(),
    standInWords: new WeakMap(),
    extensionNets: new WeakMap(),
    localPageReads: new PendingReads(),
    jsonViewer: new JsonViewer()
  })
  methods['installResponsePolicy']!.call(engine, ses, () => null)
  const answer = (url: string, resourceType: string): Promise<Record<string, string[]> | undefined> =>
    new Promise((resolve) => hook.listener!({ id: 1, url, resourceType, statusCode: 200, responseHeaders: {} }, (given) => resolve(given.responseHeaders)))
  return { filter: hook.filter, answer }
}

describe('passkey creation in a session held in memory', () => {
  it('sees the frames of http and https, and refuses them and the Google sign-in pages', async () => {
    const { filter, answer } = hooked(true, false)
    expect(filter).toEqual({ urls: ['http://*/*', 'https://*/*'], types: ['mainFrame', 'subFrame', 'object'] })
    for (const [url, type] of [['https://widget.example/', 'subFrame'], ['https://widget.example/', 'object'], ['https://accounts.google.com/signin', 'mainFrame']] as const) {
      expect((await answer(url, type))?.['Permissions-Policy']).toEqual(['publickey-credentials-create=()'])
    }
    expect(await answer('https://github.com/', 'mainFrame')).toBeUndefined()
  })

  it('changes nothing in a session kept on disk, nor in a build without Touch ID', async () => {
    for (const { filter, answer } of [hooked(true, true), hooked(false, false)]) {
      expect(filter).toEqual({ urls: ['https://*/*'], types: ['mainFrame'] })
      expect(await answer('https://accounts.google.com/signin', 'mainFrame')).toBeUndefined()
    }
  })
})

describe('the wiring of passkeys', () => {
  const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')

  it('installs the hook on a private session as soon as it is made', () => {
    expect(read('./electron-engine.ts')).toContain('if (this.passkeys) this.installResponsePolicy(ses, () => scope.responsePolicy)')
  })

  it('configures Touch ID at startup, follows the language, and tells the engine', () => {
    const index = read('../index.ts')
    expect(index).toMatch(/^ {2}passkeys\.configure\(\)$/m)
    expect(index).toContain('sharedStore.subscribe(() => passkeys.configure())')
    expect(index).toContain('}, passkeys.served)')
  })
})
