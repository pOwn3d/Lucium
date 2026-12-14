// The login a server asks from a window that is not a tab (popup, side panel, offscreen document), through the listener the real engine registers:
// the answer the extensions of that session gave is handed over, and never to another session, nor to a request that names none.

import { describe, expect, it, vi } from 'vitest'
import { constructEngine, world } from './engine-constructed.test-support'
import { listenerLogins } from './extension-net'

vi.mock('electron', async () => (await import('./engine-constructed.test-support')).engineElectron())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined, handleCRXProtocol: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const URL_OF_SERVER = 'https://vault.example/api'
const given = { credentials: { username: 'ada', password: 'x' } }
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

async function ask(contents: unknown, over: { url?: string; firstAuthAttempt?: boolean; isProxy?: boolean } = {}) {
  const answered: unknown[][] = []
  const preventDefault = vi.fn()
  for (const listener of world.appListeners.get('login') ?? []) {
    listener({ preventDefault }, contents, { url: over.url ?? URL_OF_SERVER, firstAuthAttempt: over.firstAuthAttempt ?? true, isRequestForNavigation: false }, { isProxy: over.isProxy ?? false, host: 'vault.example', port: 443, scheme: 'basic', realm: 'r' }, (...args: unknown[]) => void answered.push(args))
  }
  await settle()
  return { answered, prevented: preventDefault.mock.calls.length }
}

const popup = (session: object, url = 'chrome-extension://abc/popup.html', listeners = 0) => ({ session, getURL: () => url, listenerCount: () => listeners })

describe('a server login with no tab', () => {
  it('gives a window of an extension what the extensions of its session answered, once', async () => {
    await constructEngine()
    const mine = {}
    listenerLogins.keep(mine, URL_OF_SERVER, given, Date.now())
    expect(await ask(popup(mine))).toEqual({ answered: [['ada', 'x']], prevented: 1 })
    expect(await ask(popup(mine))).toEqual({ answered: [], prevented: 0 })
  })

  it('gives nothing to another session, to a request with no window, to a window of another site, to a second attempt or to a tab', async () => {
    const mine = {}
    listenerLogins.keep(mine, URL_OF_SERVER, given, Date.now())
    const nothing = { answered: [], prevented: 0 }
    expect(await ask(popup({}))).toEqual(nothing)
    expect(await ask(undefined)).toEqual(nothing)
    expect(await ask(popup(mine, 'https://other.example/'))).toEqual(nothing)
    expect(await ask(popup(mine), { firstAuthAttempt: false })).toEqual(nothing)
    expect(await ask(popup(mine, undefined, 1))).toEqual(nothing)
    // Still held: none of the above took it.
    expect(listenerLogins.take(mine, URL_OF_SERVER, Date.now())).toEqual(given)
  })
})

describe('a reordered sidebar', () => {
  it('is looked at only for a profile that has an extension loaded', async () => {
    const engine = (await constructEngine()) as unknown as { profiles: Map<string, { tabOrderChanged(): void }>; loaded: Map<string, unknown>; tabOrderChanged(): void }
    const bare = { tabOrderChanged: vi.fn() }
    const extended = { tabOrderChanged: vi.fn() }
    engine.profiles.set('bare', bare)
    engine.profiles.set('extended', extended)
    engine.loaded.set('extended:abc', {})
    engine.tabOrderChanged()
    expect(extended.tabOrderChanged).toHaveBeenCalledTimes(1)
    expect(bare.tabOrderChanged).not.toHaveBeenCalled()
  })
})
