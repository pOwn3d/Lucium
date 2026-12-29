// The question of a login (401 of a server, 407 of a proxy) as the real ElectronPage puts it, over a fake web contents: a frame or a picture of
// another site never gets the login panel of the tab around it, the page itself does, wherever its navigation leads, and the user's answer goes back
// to Chromium. The rule alone is in http-login.test.ts; before this file a test only read that the line was in the source.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { makePage, settle } from './electron-page.test-support'
import { listenerLogins, sessionNets, ExtensionNet, type ProxyLogin } from './extension-net'
import { ProxyApplier } from './network'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

afterEach(() => vi.restoreAllMocks())

/** A page at https://bank.example/ whose shell answers the question of a login with `credentials` (null: the user cancelled). */
async function pageAsking(credentials: { username: string; password: string } | null = { username: 'ada', password: 'the password' }) {
  const authenticate = vi.fn(async () => credentials)
  const made = await makePage({ events: { authenticate } })
  made.wc.url = 'https://bank.example/accounts'
  /** A login asked of the page: what Chromium was answered (`[]` is a refusal), and whether the default box of Electron was stopped. */
  const login = async (details: { url: string; isRequestForNavigation: boolean; firstAuthAttempt?: boolean }, info: { isProxy?: boolean; host?: string; realm?: string } = {}) => {
    const answered: unknown[][] = []
    const event = { preventDefault: vi.fn() }
    made.wc.emit('login', event, details, { isProxy: false, host: new URL(details.url).hostname, port: 443, scheme: 'basic', realm: 'Connexion', ...info }, (...args: unknown[]) => void answered.push(args))
    // Twice: the answer of an extension for a proxy comes by a promise, and is handed over on the next turn.
    await settle()
    await settle()
    return { answered, prevented: event.preventDefault.mock.calls.length > 0 }
  }
  return { ...made, authenticate, login }
}

describe('the login of the request of an extension page shown in a tab', () => {
  it('is what the extensions of its session answered, without a panel; nothing without an answer, and nothing for a web page', async () => {
    const page = await pageAsking()
    const url = 'https://vault.example/api'
    const keep = (): void => listenerLogins.keep(page.wc.session as object, url, { credentials: { username: 'ext', password: 'y' } }, Date.now())
    page.wc.url = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop/page.html'
    keep()
    expect((await page.login({ url, isRequestForNavigation: false, firstAuthAttempt: true })).answered).toEqual([['ext', 'y']])
    expect((await page.login({ url, isRequestForNavigation: false, firstAuthAttempt: true })).answered).toEqual([[]])
    page.wc.url = 'https://bank.example/accounts'
    keep()
    expect((await page.login({ url, isRequestForNavigation: false, firstAuthAttempt: true })).answered).toEqual([[]])
    expect(page.authenticate).not.toHaveBeenCalled()
  })
})

describe('a login asked while a page is shown', () => {
  it('is put to the user for the page itself, and the answer goes back to the server', async () => {
    const page = await pageAsking()
    page.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url: 'https://intranet.example/' })
    const { answered, prevented } = await page.login({ url: 'https://intranet.example/', isRequestForNavigation: true })
    expect(prevented).toBe(true)
    expect(page.authenticate).toHaveBeenCalledWith(expect.objectContaining({ host: 'intranet.example', realm: 'Connexion', isProxy: false, url: 'https://intranet.example/' }))
    expect(answered).toEqual([['ada', 'the password']])
  })

  it('is refused without a question for a frame of another site: its realm would be read as the page’s own', async () => {
    const page = await pageAsking()
    const { answered, prevented } = await page.login({ url: 'https://evil.example/401', isRequestForNavigation: true }, { realm: 'Connexion à votre banque' })
    expect(page.authenticate).not.toHaveBeenCalled()
    expect(answered).toEqual([[]])
    expect(prevented).toBe(true)
  })

  it('is refused for that frame while the page itself navigates elsewhere, and once the navigation of the page has ended', async () => {
    const page = await pageAsking()
    page.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url: 'https://bank.example/next' })
    expect((await page.login({ url: 'https://evil.example/401', isRequestForNavigation: true })).answered).toEqual([[]])
    // The page went to intranet.example and arrived: a later "navigation" there is a frame's, and the page is still at bank.example.
    page.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url: 'https://intranet.example/' })
    page.wc.emit('did-navigate')
    expect((await page.login({ url: 'https://intranet.example/frame', isRequestForNavigation: true })).answered).toEqual([[]])
    expect(page.authenticate).not.toHaveBeenCalled()
  })

  it('follows the redirects of the page: the login of the address it was sent to is the page’s', async () => {
    const page = await pageAsking()
    page.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url: 'http://intranet.example/' })
    page.wc.emit('did-redirect-navigation', { isMainFrame: true, url: 'https://sso.example/login' })
    expect((await page.login({ url: 'https://sso.example/login', isRequestForNavigation: true })).answered).toEqual([['ada', 'the password']])
    // A frame that starts a navigation does not become the navigation of the page.
    page.wc.emit('did-start-navigation', { isMainFrame: false, isSameDocument: false, url: 'https://evil.example/frame' })
    expect((await page.login({ url: 'https://evil.example/frame', isRequestForNavigation: true })).answered).toEqual([[]])
  })

  it('is refused for a picture or a request of another site, and put to the user for one of the page’s own site and for a proxy', async () => {
    const page = await pageAsking()
    expect((await page.login({ url: 'https://tracker.example/pixel.png', isRequestForNavigation: false })).answered).toEqual([[]])
    expect(page.authenticate).not.toHaveBeenCalled()
    expect((await page.login({ url: 'https://bank.example/api/list', isRequestForNavigation: false })).answered).toEqual([['ada', 'the password']])
    expect((await page.login({ url: 'https://cdn.example/a.png', isRequestForNavigation: false }, { isProxy: true })).answered).toEqual([['ada', 'the password']])
    expect(page.authenticate).toHaveBeenCalledTimes(2)
  })

  it('is refused when the user cancels, and when the question itself fails (the reason is in the journal, never the credentials)', async () => {
    const cancelled = await pageAsking(null)
    expect((await cancelled.login({ url: 'https://bank.example/private', isRequestForNavigation: false })).answered).toEqual([[]])

    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const failing = await pageAsking()
    failing.authenticate.mockRejectedValueOnce(new Error('the panel is gone'))
    expect((await failing.login({ url: 'https://bank.example/private', isRequestForNavigation: false })).answered).toEqual([[]])
    expect(error).toHaveBeenCalledWith('[engine] cannot ask for a login:', 'the panel is gone')
  })

  it('takes what a blocking listener of onAuthRequired answered: a cancel ends it without a question, credentials go at the first attempt only', async () => {
    const page = await pageAsking()
    const url = 'https://bank.example/private'
    listenerLogins.keep(page.wc.session, url, { cancel: true }, Date.now())
    expect((await page.login({ url, isRequestForNavigation: false })).answered).toEqual([[]])
    expect(page.authenticate).not.toHaveBeenCalled()
    listenerLogins.keep(page.wc.session, url, { credentials: { username: 'from', password: 'the extension' } }, Date.now())
    expect((await page.login({ url, isRequestForNavigation: false, firstAuthAttempt: true })).answered).toEqual([['from', 'the extension']])
    expect(page.authenticate).not.toHaveBeenCalled()
    // They were wrong, and the server asks again: the user is asked, not the listener's credentials given again.
    listenerLogins.keep(page.wc.session, url, { credentials: { username: 'from', password: 'the extension' } }, Date.now())
    expect((await page.login({ url, isRequestForNavigation: false, firstAuthAttempt: false })).answered).toEqual([['ada', 'the password']])
    // Nothing is given to a frame of another site the page would not ask for.
    listenerLogins.keep(page.wc.session, 'https://evil.example/401', { credentials: { username: 'from', password: 'the extension' } }, Date.now())
    expect((await page.login({ url: 'https://evil.example/401', isRequestForNavigation: true, firstAuthAttempt: true })).answered).toEqual([[]])
  })

  it('asks the pilot of the proxy again at a second 407, with the same requestId, then the user once the bound is reached', async () => {
    const page = await pageAsking()
    const told: Array<{ requestId: unknown; ask?: string }> = []
    const net = new ExtensionNet({ saved: () => undefined, save: () => undefined, siteOf: () => null, changed: () => {}, warn: () => {}, badge: () => {}, ruleGivenUp: () => {}, readRuleset: async () => [], send: (_id, _event, details, _wake, _contexts, ask) => void told.push({ requestId: details['requestId'], ask }) })
    net.add('a', '/ext/a', { manifest_version: 3, permissions: ['webRequest', 'webRequestAuthProvider'], host_permissions: ['<all_urls>'] })
    net.listen('a', 'worker:a', 'onAuthRequired', { urls: ['<all_urls>'] }, ['asyncBlocking'], true)
    net.pilot = { id: 'a', name: 'A', server: 'proxy.example:443', bypass: [] }
    sessionNets.set(page.wc.session, net)
    const attempt = async (firstAuthAttempt: boolean) => {
      const before = told.length
      const asked = page.login({ url: 'https://cdn.example/a.png', isRequestForNavigation: false, firstAuthAttempt }, { isProxy: true, host: 'proxy.example' })
      if (told.length > before) net.answer('a', 'worker:a', told.at(-1)!.ask, [{ authCredentials: { username: 'from', password: 'the extension' } }])
      return (await asked).answered
    }
    for (const first of [true, false, false]) expect(await attempt(first)).toEqual([['from', 'the extension']])
    expect(page.authenticate).not.toHaveBeenCalled()
    expect(await attempt(false)).toEqual([['ada', 'the password']])
    expect(told).toHaveLength(3)
    expect(new Set(told.map((each) => each.requestId)).size).toBe(1)
  })

  it('asks the extensions of its session for the login of a proxy, at the first attempt only, and the user when they say nothing', async () => {
    const page = await pageAsking()
    const answer = vi.fn(() => Promise.resolve<{ credentials: { username: string; password: string } } | null>({ credentials: { username: 'from', password: 'the extension' } }))
    // As ExtensionNet does for a proxy no extension drives: nobody is asked again.
    const proxyLogin = vi.fn((login: ProxyLogin) => (login.again ? null : answer()))
    sessionNets.set(page.wc.session, { proxyLogin } as unknown as ExtensionNet)
    const url = 'https://cdn.example/a.png'
    const proxy = { isProxy: true, host: 'proxy.example', realm: 'p' }
    expect((await page.login({ url, isRequestForNavigation: false, firstAuthAttempt: true }, proxy)).answered).toEqual([['from', 'the extension']])
    expect(proxyLogin).toHaveBeenCalledWith(expect.objectContaining({ url, host: 'proxy.example', port: 443, realm: 'p', scheme: 'basic', pageUrl: 'https://bank.example/accounts' }))
    expect(page.authenticate).not.toHaveBeenCalled()
    // They were wrong: the listeners are not asked again.
    expect((await page.login({ url, isRequestForNavigation: false, firstAuthAttempt: false }, proxy)).answered).toEqual([['ada', 'the password']])
    expect(answer).toHaveBeenCalledTimes(1)
    answer.mockResolvedValueOnce(null)
    expect((await page.login({ url, isRequestForNavigation: false, firstAuthAttempt: true }, proxy)).answered).toEqual([['ada', 'the password']])
    // A server's login is not a proxy's.
    await page.login({ url: 'https://bank.example/private', isRequestForNavigation: false, firstAuthAttempt: true })
    expect(answer).toHaveBeenCalledTimes(2)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    answer.mockRejectedValueOnce(new Error('broken'))
    expect((await page.login({ url, isRequestForNavigation: false, firstAuthAttempt: true }, proxy)).answered).toEqual([['ada', 'the password']])
    expect(error).toHaveBeenCalledWith('[engine] cannot ask the extensions for the login of a proxy:', 'broken')
  })

  it('is refused when no window answers the questions of the page', async () => {
    const made = await makePage()
    const answered: unknown[][] = []
    made.wc.emit('login', { preventDefault: () => {} }, { url: 'https://site.example/', isRequestForNavigation: true }, { isProxy: false, host: 'site.example', port: 443, scheme: 'basic', realm: 'x' }, (...args: unknown[]) => void answered.push(args))
    expect(answered).toEqual([[]])
  })
})

// HTTPS first: the login panel waits for a person. The 5 s delay of the upgrade must not send the page to http under it, where the password would
// travel in clear.
describe('a login asked by a page HTTPS first is upgrading', () => {
  afterEach(() => vi.useRealTimers())

  const HTTP = 'http://intranet.example/'
  const HTTPS = 'https://intranet.example/'

  /** A page whose navigation to `HTTP` was upgraded and has not committed yet, with the delay of the upgrade under a fake clock. */
  async function upgrading() {
    const page = await pageAsking()
    // Only the timers: `settle` waits on a real `setImmediate`.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    page.wc.loading = true
    const stop = vi.spyOn(page.wc, 'stop')
    page.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url: HTTP })
    expect(page.upgrades.upgrade(page.wc.id, HTTP)).toBe(HTTPS)
    page.wc.emit('did-redirect-navigation', { isMainFrame: true, url: HTTPS })
    const wait = (): void => void vi.advanceTimersByTime(60_000)
    return { ...page, stop, wait }
  }

  it('is not sent back to http while the person types, nor after', async () => {
    const page = await upgrading()
    expect((await page.login({ url: HTTPS, isRequestForNavigation: true })).answered).toEqual([['ada', 'the password']])
    page.wait()
    expect(page.stop).not.toHaveBeenCalled()
    expect(page.wc.loadURL).not.toHaveBeenCalled()
  })

  it('counts the login of the address the upgraded one redirects to', async () => {
    const page = await upgrading()
    page.wc.emit('did-redirect-navigation', { isMainFrame: true, url: 'https://sso.example/login' })
    await page.login({ url: 'https://sso.example/login', isRequestForNavigation: true })
    page.wait()
    expect(page.wc.loadURL).not.toHaveBeenCalled()
  })

  it('waits for the answer to the question of a proxy, then gives the upgrade its whole delay again', async () => {
    // Answered, cancelled, or a question that failed: the delay starts again in every case.
    for (const outcome of [{ username: 'ada', password: 'the password' }, null, new Error('the panel is gone')]) {
      const page = await upgrading()
      vi.spyOn(console, 'error').mockImplementation(() => {})
      let close = (): void => {}
      page.authenticate.mockReturnValueOnce(
        new Promise((resolve, reject) => {
          close = () => (outcome instanceof Error ? reject(outcome) : resolve(outcome))
        })
      )
      expect((await page.login({ url: HTTPS, isRequestForNavigation: true }, { isProxy: true, host: 'proxy.example' })).answered).toEqual([])
      page.wait()
      expect(page.stop).not.toHaveBeenCalled()
      expect(page.wc.loadURL).not.toHaveBeenCalled()
      close()
      await settle()
      vi.advanceTimersByTime(4999)
      expect(page.wc.loadURL).not.toHaveBeenCalled()
      vi.advanceTimersByTime(2)
      expect(page.stop).toHaveBeenCalledTimes(1)
      expect(page.wc.loadURL).toHaveBeenCalledWith(HTTP)
      vi.useRealTimers()
    }
  })

  it('still falls back after the login of a proxy or of another site, which say nothing of the site', async () => {
    for (const [url, info] of [[HTTPS, { isProxy: true, host: 'proxy.example' }], ['https://evil.example/401', {}]] as const) {
      const page = await upgrading()
      await page.login({ url, isRequestForNavigation: true }, info)
      page.wait()
      expect(page.stop).toHaveBeenCalledTimes(1)
      expect(page.wc.loadURL).toHaveBeenCalledWith(HTTP)
      vi.useRealTimers()
    }
  })
})

describe('the question put to the person for a proxy', () => {
  it('says when the login given before was refused, and only then', async () => {
    const page = await pageAsking()
    const asked = { url: 'https://cdn.example/a.png', isRequestForNavigation: false }
    await page.login({ ...asked, firstAuthAttempt: true }, { isProxy: true, host: 'proxy.example' })
    expect(page.authenticate).toHaveBeenLastCalledWith(expect.not.objectContaining({ refused: true }))
    await page.login({ ...asked, firstAuthAttempt: false }, { isProxy: true, host: 'proxy.example' })
    expect(page.authenticate).toHaveBeenLastCalledWith(expect.objectContaining({ refused: true }))
  })

  it('says the way to it is encrypted when the session is on that HTTPS proxy, and not otherwise', async () => {
    const page = await pageAsking()
    const asked = { url: 'http://bank.example/', isRequestForNavigation: true, firstAuthAttempt: true }
    page.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url: asked.url })
    await page.login(asked, { isProxy: true, host: 'proxy.example' })
    expect(page.authenticate).toHaveBeenLastCalledWith(expect.not.objectContaining({ encryptedProxy: true }))
    const ses = page.wc.session as { setProxy?: unknown; closeAllConnections?: unknown }
    Object.assign(ses, { setProxy: async () => {}, closeAllConnections: async () => {} })
    await new ProxyApplier().apply(ses as never, { mode: 'fixed_servers', proxyRules: 'https://proxy.example:443' }, 'x')
    await page.login(asked, { isProxy: true, host: 'proxy.example' })
    expect(page.authenticate).toHaveBeenLastCalledWith(expect.objectContaining({ isProxy: true, encryptedProxy: true }))
  })
})
