// Engine checks of a VPN extension that drives the proxy of a profile, with compat/proxy-probe and a fake HTTPS proxy of its own on this machine.
// Nothing leaves it: every site is a made-up `.test` name that only the proxy answers, so a request that went direct fails.
//
// What only a real engine can show: the login of the proxy reaching the requests with no page (workers), a wrong password that neither loops nor
// freezes the main process, the exceptions, the cookies kept, the way back to a direct connection, and the private tabs, private windows and
// containers of the profile going the same way (never those of another profile).

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer as createHttps, type Server } from 'node:https'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { connect, type AddressInfo, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app, session, webContents as allWebContents, type Session, type WebContents } from 'electron'
import { activeProfileId } from '@shared/profiles'
import { recordCertificates } from './engine/certificate-recorder'
import { profilePartition } from './engine/profile-partition'
import { getWindowManager } from './shell/windows'
import type { SmokeContext } from './smoke'
import { noteCheck, recorderOf, waiterOf, type CheckFn, type CheckRecord, opensslCommand } from './smoke-kit'
import { settled } from './smoke-probe-kit'

const PROBE_FOLDER = 'proxy-probe'
const PROBE = 'Lucium Proxy Probe'
const EXPECTED = `Basic ${Buffer.from('probe:made-up').toString('base64')}`
const SITE = 'https://site.proxy.test'

const waitFor = waiterOf(20_000, 150)

const WORKER = `const get = (u) => fetch(u, { cache: 'no-store' }).then((r) => 'HTTP ' + r.status, (e) => 'failed ' + e.message)\n`
const PAGE = `<!doctype html><title>proxied</title><script>
 const ask = (port, message, from) => new Promise((done) => { const t = setTimeout(() => done('timeout'), 8000); from.addEventListener('message', (e) => { clearTimeout(t); done(e.data) }, { once: true }); port.postMessage(message) })
 window.viaDedicated = (u) => { const w = new Worker('/worker.js'); return ask(w, u, w) }
 window.viaShared = (u) => { const w = new SharedWorker('/shared.js'); w.port.start(); return ask(w.port, u, w.port) }
 window.viaService = async (u) => { await navigator.serviceWorker.register('/sw.js'); const r = await navigator.serviceWorker.ready; return ask(r.active, u, navigator.serviceWorker) }
</script>`

function site(req: IncomingMessage, res: ServerResponse): void {
  const path = (req.url ?? '/').replace(/^https?:\/\/[^/]+/, '')
  const send = (type: string, body: string, headers: Record<string, string> = {}): void => {
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', 'access-control-allow-origin': '*', ...headers })
    res.end(body)
  }
  if (path.startsWith('/sw.js')) return send('text/javascript', `${WORKER}self.onmessage = async (e) => e.source.postMessage(await get(e.data))`)
  if (path.startsWith('/worker.js')) return send('text/javascript', `${WORKER}self.onmessage = async (e) => self.postMessage(await get(e.data))`)
  if (path.startsWith('/shared.js')) return send('text/javascript', `${WORKER}onconnect = (c) => { const p = c.ports[0]; p.onmessage = async (e) => p.postMessage(await get(e.data)) }`)
  if (path.startsWith('/cookie')) return send('text/html', '<title>proxied</title>', { 'set-cookie': 'kept=1; Max-Age=86400; Secure' })
  send('text/html; charset=utf-8', PAGE)
}

/** A certificate for 127.0.0.1 and the made-up sites, made with the system's openssl in a throw-away folder. */
function certificate(): { key: string; cert: string } {
  const dir = mkdtempSync(join(tmpdir(), 'lucium-proxy-cert-'))
  try {
    execFileSync(opensslCommand(), ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k.pem'), '-out', join(dir, 'c.pem'), '-days', '2', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:*.proxy.test'], { stdio: 'ignore' })
    return { key: readFileSync(join(dir, 'k.pem'), 'utf8'), cert: readFileSync(join(dir, 'c.pem'), 'utf8') }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const listen = (server: Server): Promise<number> => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)))

interface Seen {
  target: string
  auth: 'none' | 'ok' | 'wrong'
}

/** An HTTPS proxy that asks for the made-up login and tunnels everything to the one fake site. */
async function fakeProxy(tls: { key: string; cert: string }, sitePort: number): Promise<{ port: number; seen: Seen[]; close: () => void }> {
  const seen: Seen[] = []
  const sockets = new Set<Socket>()
  const note = (target: string, header: string | undefined): boolean => {
    seen.push({ target, auth: header === undefined ? 'none' : header === EXPECTED ? 'ok' : 'wrong' })
    return header === EXPECTED
  }
  const refusal = 'HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="fake proxy"\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'
  const proxy = createHttps(tls, (req, res) => {
    if (!note(req.url ?? '', req.headers['proxy-authorization'])) {
      res.writeHead(407, { 'proxy-authenticate': 'Basic realm="fake proxy"' })
      return void res.end()
    }
    if ((req.url ?? '').includes('.invalid')) {
      res.writeHead(502)
      return void res.end()
    }
    site(req, res)
  })
  proxy.on('connect', (req: IncomingMessage, client: Socket, head: Buffer) => {
    // A browser that drops a tunnel half way is not a failure of the checks.
    client.on('error', (error) => console.log(`[smoke-ext-proxy] tunnel dropped: ${error.message}`))
    if (!note(req.url ?? '', req.headers['proxy-authorization'])) return void client.end(refusal)
    const up = connect(sitePort, '127.0.0.1', () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      if (head.length > 0) up.write(head)
      up.pipe(client)
      client.pipe(up)
    })
    sockets.add(up)
    sockets.add(client)
    up.on('error', () => client.destroy())
  })
  const port = await listen(proxy)
  return {
    port,
    seen,
    close: () => {
      for (const socket of sockets) socket.destroy()
      proxy.closeAllConnections()
      proxy.close()
    }
  }
}

export async function smokeExtProxy(ctx: SmokeContext, check: CheckFn): Promise<void> {
  const { store, engine, browser } = ctx
  const profileId = activeProfileId(store.get())
  const folder = join(app.getAppPath(), 'compat', PROBE_FOLDER)
  const startTabs = new Set(store.get().tabs.map((tab) => tab.id))
  const ses: Session = session.fromPartition(profilePartition(profileId, 'the proxy checks'))
  const tls = certificate()
  const origin = createHttps(tls, site)
  const sitePort = await listen(origin)
  const refusing = await fakeProxy(tls, sitePort)
  const proxy = await fakeProxy(tls, sitePort)
  // The longest the main process stayed silent: a freeze shows here (and the run's time limit ends one that never returns).
  let last = Date.now()
  let silence = 0
  const pulse = setInterval(() => {
    silence = Math.max(silence, Date.now() - last)
    last = Date.now()
  }, 100)
  const trust = (each: Session): void => each.setCertificateVerifyProc((request, callback) => callback(request.hostname === '127.0.0.1' || request.hostname.endsWith('.proxy.test') ? 0 : -3))
  trust(ses)
  // The sessions of the private tabs and of the containers are made during the checks: they trust the made-up certificate from their first moment.
  // Right after they are made, not inside the event: the engine sets its recorder on them once `fromPartition` has returned, and the last one set stays.
  const trustOnceMade = (each: Session): void => queueMicrotask(() => trust(each))
  app.on('session-created', trustOnceMade)
  const kept = async (): Promise<boolean> => (await ses.cookies.get({ name: 'smoke-ext-proxy' })).length === 1
  try {
    await ses.cookies.set({ url: SITE, name: 'smoke-ext-proxy', value: '1', secure: true, expirationDate: Date.now() / 1000 + 3600 })
    await engine.loadExtension(profileId, folder)
    const extension = ses.extensions.getAllExtensions().find((each) => each.name === PROBE)
    check('ext proxy: the probe is loaded', extension !== undefined)
    if (!extension) return

    const openTab = async (url: string, title: string): Promise<{ id: string; page: WebContents | undefined; loaded: boolean }> => {
      browser.dispatch({ type: 'tab/open', url, ...(url.startsWith('chrome-extension://') ? { allowExtensionPages: true } : {}) })
      const tab = store.get().tabs.at(-1)!
      const loaded = await waitFor(() => store.get().tabs.find((each) => each.id === tab.id)?.title === title, 12_000)
      if (browser.currentPanel() === 'auth') browser.closeOverlay()
      const number = engine.tabNumberOf(tab.id)
      return { id: tab.id, page: number === undefined ? undefined : allWebContents.fromId(number), loaded }
    }
    // A tab that lives apart from the profile (private, container): its page is found among those that appear when it is opened.
    const openApart = async (path: string, extra: { private: true } | { container: string }, wait = 12_000, from = { browser, store }): Promise<{ id: string; page: WebContents | undefined; loaded: boolean }> => {
      const known = new Set(allWebContents.getAllWebContents().map((each) => each.id))
      const find = (): WebContents | undefined => allWebContents.getAllWebContents().find((each) => !known.has(each.id) && each.session !== ses && each.session !== session.defaultSession && !each.session.extensions.getAllExtensions().some((e) => e.name === PROBE))
      from.browser.dispatch({ type: 'tab/open', url: `${SITE}/${path}`, ...extra })
      const id = from.store.get().tabs.at(-1)!.id
      await waitFor(() => find() !== undefined, 5000)
      const page = find()
      const loaded = await waitFor(() => from.store.get().tabs.find((each) => each.id === id)?.title === 'proxied', wait)
      if (from.browser.currentPanel() === 'auth') from.browser.closeOverlay()
      return { id, page, loaded }
    }
    const roadOf = async (contents: WebContents | undefined): Promise<string> => (contents ? contents.session.resolveProxy(`${SITE}/`) : 'no page')

    const drive = await openTab(`chrome-extension://${extension.id}/drive.html`, 'proxy-probe')
    check('ext proxy: the page of the probe loads', drive.loaded && drive.page !== undefined)
    const driver = drive.page
    if (!driver) return
    const inProbe = (code: string): Promise<unknown> => settled(driver.executeJavaScript(code) as Promise<unknown>, (why) => why, 12_000)
    const setTo = (port: number): Promise<unknown> =>
      inProbe(`chrome.proxy.settings.set({ value: { mode: 'fixed_servers', rules: { singleProxy: { scheme: 'https', host: '127.0.0.1', port: ${port} }, bypassList: ['except.proxy.test'] } }, scope: 'regular' }).then(() => 'set', (e) => 'refused: ' + e.message)`)
    const level = (): Promise<unknown> => inProbe(`chrome.proxy.settings.get({}).then((a) => a.levelOfControl)`)

    // 1. Off by default.
    const before = await setTo(proxy.port)
    check('ext proxy: before the switch, set() is refused and the level says why', String(before).startsWith('refused') && (await level()) === 'not_controllable', JSON.stringify(before))
    check('ext proxy: before the switch, the profile stays on its own road', (await ses.resolveProxy(`${SITE}/`)) === 'DIRECT')
    // Opened now, and used again once the proxy is on.
    const early = await openApart('early', { private: true }, 3000)
    check('ext proxy: before the switch, a private tab is direct too', !early.loaded && (await roadOf(early.page)) === 'DIRECT', await roadOf(early.page))

    // 2. A wrong password: refused once, no loop, no freeze.
    browser.dispatch({ type: 'extension/set-proxy-control', profileId, extensionId: extension.id, name: PROBE, allowed: true })
    await inProbe(`chrome.storage.local.set({ wrong: true })`)
    const wrong = await setTo(refusing.port)
    check('ext proxy: once allowed, set() puts the profile on the proxy', wrong === 'set' && (await ses.resolveProxy(`${SITE}/`)) === `HTTPS 127.0.0.1:${refusing.port}`, JSON.stringify(wrong))
    // The sign-in sent ahead of any page, refused. The page then has the whole wait of a load that fails to try again in a loop.
    await waitFor(() => refusing.seen.some((each) => each.auth === 'wrong'), 8000)
    const refused = await openTab(`${SITE}/wrong`, 'proxied')
    const attempts = refusing.seen.filter((each) => each.auth === 'wrong').length
    check('ext proxy: with a wrong password the page does not load, and the password is not tried in a loop', !refused.loaded && attempts > 0 && attempts <= 6, `${attempts} attempts`)
    browser.dispatch({ type: 'tab/close', id: refused.id })

    // 3. The right password, on a second proxy (the session keeps nothing of the first).
    await inProbe(`chrome.storage.local.set({ wrong: false })`)
    const set = await setTo(proxy.port)
    check('ext proxy: a change of server is applied', set === 'set' && (await level()) === 'controlled_by_this_extension', JSON.stringify(set))
    await waitFor(() => proxy.seen.some((each) => each.target.includes('lucium-proxy.invalid') && each.auth === 'ok'), 8000)
    check('ext proxy: the session is signed in to the proxy before any page asks', proxy.seen.some((each) => each.target.includes('lucium-proxy.invalid') && each.auth === 'ok'), JSON.stringify(proxy.seen.slice(0, 5)))
    const page = await openTab(`${SITE}/page`, 'proxied')
    check('ext proxy: a page loads through the proxy with the login of the extension', page.loaded && proxy.seen.some((each) => each.auth === 'ok' && each.target.startsWith('site.proxy.test')), JSON.stringify(proxy.seen.slice(-3)))
    if (page.page) {
      for (const kind of ['Dedicated', 'Shared', 'Service']) {
        const got = await settled(page.page.executeJavaScript(`window.via${kind}('${SITE}/from-${kind}')`) as Promise<string>, (why) => why, 12_000)
        check(`ext proxy: a ${kind.toLowerCase()} worker of a site goes through it`, got === 'HTTP 200', JSON.stringify(got))
      }
      check('ext proxy: the pages keep WebRTC on the proxy', page.page.getWebRTCIPHandlingPolicy() === 'disable_non_proxied_udp', page.page.getWebRTCIPHandlingPolicy())
      await settled(page.page.executeJavaScript(`fetch('https://except.proxy.test/x').then(() => 'in', () => 'out')`) as Promise<string>, (why) => why, 8000)
      check('ext proxy: an exception of the extension does not reach the proxy', !proxy.seen.some((each) => each.target.includes('except.proxy.test')))
    }
    const own = await inProbe(`chrome.runtime.sendMessage({ fetch: '${SITE}/from-extension' })`)
    check('ext proxy: the worker of the extension goes through it', own === 'HTTP 200', JSON.stringify(own))
    check('ext proxy: another session stays direct', (await session.fromPartition(`smoke-ext-proxy-${Date.now()}`).resolveProxy(`${SITE}/`)) === 'DIRECT')
    const pilot = store.get().settings.profiles[profileId]?.proxyPilot
    check('ext proxy: the settings keep the server and the exceptions, and no login', pilot?.server === `127.0.0.1:${proxy.port}` && !/made-up|password|username/.test(JSON.stringify(pilot)), JSON.stringify(pilot))

    // 3b. The private tabs, private windows and containers of the profile go the same way.
    const road = `HTTPS 127.0.0.1:${proxy.port}`
    const rtc = (contents: WebContents | undefined): string => contents?.getWebRTCIPHandlingPolicy() ?? 'no page'
    if (early.page) await settled(early.page.loadURL(`${SITE}/early-after`).then(() => 'loaded'), (why) => why, 12_000)
    check('ext proxy: a private tab opened before the switch goes through the proxy', (await roadOf(early.page)) === road && early.page?.getTitle() === 'proxied', `${await roadOf(early.page)} ${early.page?.getTitle()}`)
    const late = await openApart('private-late', { private: true })
    check('ext proxy: a private tab opened after it loads through the proxy, signed in', late.loaded && (await roadOf(late.page)) === road, `${late.loaded} ${await roadOf(late.page)}`)
    check('ext proxy: its session is not the profile’s and loads no extension', late.page !== undefined && late.page.session !== ses && late.page.session.extensions.getAllExtensions().length === 0)
    check('ext proxy: the private pages keep WebRTC on the proxy', rtc(early.page) === 'disable_non_proxied_udp' && rtc(late.page) === 'disable_non_proxied_udp', `${rtc(early.page)} ${rtc(late.page)}`)
    if (late.page) {
      for (const kind of ['Dedicated', 'Service']) {
        const got = await settled(late.page.executeJavaScript(`window.via${kind}('${SITE}/private-${kind}')`) as Promise<string>, (why) => why, 12_000)
        check(`ext proxy: a ${kind.toLowerCase()} worker of a private tab goes through it`, got === 'HTTP 200', JSON.stringify(got))
      }
    }
    browser.dispatch({ type: 'settings/update', patch: { tabContainers: true } })
    browser.dispatch({ type: 'container/create', name: 'Proxy' })
    const container = store.get().settings.containers.at(-1)?.id ?? ''
    const contained = await openApart('contained', { container })
    check('ext proxy: a container of the profile loads through the proxy', contained.loaded && (await roadOf(contained.page)) === road && rtc(contained.page) === 'disable_non_proxied_udp', `${contained.loaded} ${await roadOf(contained.page)}`)
    const window = getWindowManager().openPrivate({ commandBar: false })
    const inWindow = await openApart('private-window', { private: true }, 12_000, { browser: window.browser, store: window.store })
    check('ext proxy: a private window opened from the profile loads through the proxy', inWindow.loaded && (await roadOf(inWindow.page)) === road, `${inWindow.loaded} ${await roadOf(inWindow.page)}`)
    window.win.close()
    await waitFor(() => window.win.isDestroyed(), 5000)
    // Another profile: its private tab has nothing of this proxy.
    const home = store.get().activeSpaceId
    browser.dispatch({ type: 'space/create', name: 'Autre', emoji: '🧪', hue: 200, profileId: 'vpnother' })
    const other = await openApart('other-private', { private: true }, 3000)
    check('ext proxy: a private tab of another profile does not take this proxy', !other.loaded && (await roadOf(other.page)) === 'DIRECT', await roadOf(other.page))
    browser.dispatch({ type: 'tab/close', id: other.id })
    const added = store.get().spaces.find((space) => space.profileId === 'vpnother')
    if (added && added.id !== home) browser.dispatch({ type: 'space/delete', id: added.id })

    // 4. The proxy goes away: pages fail, nothing goes direct, and the extension is told.
    proxy.close()
    await ses.closeAllConnections()
    const gone = await openTab(`${SITE}/gone`, 'proxied')
    const told = await inProbe(`chrome.runtime.sendMessage({ errors: true })`)
    check('ext proxy: with the proxy gone, a page fails instead of going direct', !gone.loaded && (await ses.resolveProxy(`${SITE}/`)) === `HTTPS 127.0.0.1:${proxy.port}`)
    check('ext proxy: the extension is told of the failure (onProxyError)', Array.isArray(told) && told.some((error) => String(error).includes('ERR_')), JSON.stringify(told))
    const lost = await openApart('private-gone', { private: true }, 3000)
    // Its session is the one of the private tabs above: no new page may appear for it, the road is read on theirs.
    check('ext proxy: with the proxy gone, a private tab fails instead of going direct', !lost.loaded && (await roadOf(late.page)) === road, await roadOf(late.page))
    browser.dispatch({ type: 'tab/close', id: lost.id })

    // 5. The person takes the proxy back.
    browser.dispatch({ type: 'extension/set-proxy-control', profileId, extensionId: extension.id, allowed: false })
    const direct = await waitFor(async () => (await ses.resolveProxy(`${SITE}/`)) === 'DIRECT', 8000)
    check('ext proxy: switched off, the profile is back on its own road and the extension is told it cannot control', direct && (await level()) === 'not_controllable')
    check('ext proxy: switched off, the private tabs are back on their own road', (await roadOf(late.page)) === 'DIRECT' && rtc(late.page) !== 'disable_non_proxied_udp', `${await roadOf(late.page)} ${rtc(late.page)}`)
    check('ext proxy: the cookies were never cleared', await kept())

    // 6. The person switches the extension off while it holds the proxy: the proxy is given back.
    browser.dispatch({ type: 'extension/set-proxy-control', profileId, extensionId: extension.id, name: PROBE, allowed: true })
    await setTo(proxy.port)
    await waitFor(async () => (await roadOf(late.page)) === road, 8000)
    browser.dispatch({ type: 'extension/set-enabled', profileId, extensionId: extension.id, enabled: false })
    await waitFor(() => !ses.extensions.getAllExtensions().some((each) => each.id === extension.id), 8000)
    const freed = await waitFor(async () => (await ses.resolveProxy(`${SITE}/`)) === 'DIRECT' && (await roadOf(late.page)) === 'DIRECT', 8000)
    check('ext proxy: with the extension switched off, the profile and its private tabs are back on their own road', freed, `${await ses.resolveProxy(`${SITE}/`)} ${await roadOf(late.page)}`)
    browser.dispatch({ type: 'extension/set-enabled', profileId, extensionId: extension.id, enabled: true })
    check(`ext proxy: the main process never froze`, silence < 4000, `longest silence ${silence} ms`)
  } catch (error) {
    check('ext proxy: the checks ran to the end', false, String((error as Error)?.stack ?? error))
  } finally {
    clearInterval(pulse)
    const held = store.get().settings.profiles[profileId]?.proxyPilot
    if (held) browser.dispatch({ type: 'extension/set-proxy-control', profileId, extensionId: held.id, allowed: false })
    for (const tab of store.get().tabs) if (!startTabs.has(tab.id)) browser.dispatch({ type: 'tab/close', id: tab.id })
    app.off('session-created', trustOnceMade)
    recordCertificates(ses)
    refusing.close()
    proxy.close()
    origin.close()
    origin.closeAllConnections()
    ;(engine as unknown as { forgetExtensionFolder(path: string): void }).forgetExtensionFolder(folder)
  }
}

/** `LUCIUM_SMOKE_ONLY=ext-proxy`: only these checks, with their own report. */
export async function runExtProxySmoke(ctx: SmokeContext): Promise<number> {
  const checks: CheckRecord[] = []
  try {
    await smokeExtProxy(ctx, recorderOf(checks))
  } catch (error) {
    noteCheck(checks, 'smokeExtProxy ran to the end', false, String((error as Error)?.stack ?? error))
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`LUCIUM_SMOKE_EXT_PROXY ${JSON.stringify({ checks, failed: failed.length }, null, 2)}`)
  return failed.length === 0 ? 0 : 1
}
