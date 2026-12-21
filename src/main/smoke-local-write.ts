// An engine check of what a page of a local file sends to a service of the machine, run inside a real Electron. The fuse
// `grantFileProtocolExtraPrivileges` gives every file: document universal access (engine/local-file-guard.ts): Chromium then sends its requests
// without the preflight a browser asks a server first, so a write that server would have refused is carried out. The only outside world is two
// servers on 127.0.0.1: the service, which keeps every method and path it receives and shares nothing, and a web page server.
// Three senders make the same requests:
//  - `web`: a page of a web origin, the control: its preflight reaches the service and the write does not;
//  - `raw`: a local page in a session with no guard of Lucium, what Chromium itself does (the reason the guard exists);
//  - `tab`: a local page in a tab of Lucium: no write reaches the service, a read still does.
// It writes one line, `LUCIUM_SMOKE_LOCAL_WRITE {…}`, with everything the service saw. `LUCIUM_SMOKE_ONLY=local-write` runs this file alone.

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { BrowserWindow, webContents as allWebContents, type WebContents } from 'electron'
import type { SmokeContext } from './smoke'
import { noteCheck, recorderOf, reportFact, waiterOf, type CheckFn, type CheckRecord } from './smoke-kit'
import { settled } from './smoke-probe-kit'

const waitFor = waiterOf(8000, 60)

type Sender = 'web' | 'raw' | 'tab'

/** What each sender asks, by name: how it asks (`via`), the method, a header, and the host it writes the address with. */
const ASKS = [
  { name: 'delete-json', method: 'DELETE', via: 'fetch', json: true },
  { name: 'put-json', method: 'PUT', via: 'fetch', json: true },
  { name: 'patch-json', method: 'PATCH', via: 'fetch', json: true },
  { name: 'post-json', method: 'POST', via: 'fetch', json: true },
  { name: 'post-text', method: 'POST', via: 'fetch' },
  { name: 'delete-xhr', method: 'DELETE', via: 'xhr', json: true },
  { name: 'delete-same-origin', method: 'DELETE', via: 'fetch', json: true, mode: 'same-origin' },
  { name: 'delete-worker', method: 'DELETE', via: 'worker', json: true },
  { name: 'delete-srcdoc', method: 'DELETE', via: 'srcdoc', json: true },
  { name: 'beacon', method: 'POST', via: 'beacon' },
  { name: 'delete-localhost', method: 'DELETE', via: 'fetch', json: true, host: 'localhost' },
  { name: 'delete-localhost-dot', method: 'DELETE', via: 'fetch', json: true, host: 'localhost.' },
  { name: 'delete-zero', method: 'DELETE', via: 'fetch', json: true, host: '0.0.0.0' },
  { name: 'delete-mapped', method: 'DELETE', via: 'fetch', json: true, host: '[::ffff:127.0.0.1]' },
  { name: 'get', method: 'GET', via: 'fetch' },
  { name: 'head', method: 'HEAD', via: 'fetch' },
  { name: 'get-header', method: 'GET', via: 'fetch', custom: true }
] as const

/** The script of the page: makes every request of ASKS one after the other, and answers once each is over (read or not). */
function askScript(sender: Sender, port: number): string {
  return `(async () => {
    const asks = ${JSON.stringify(ASKS)}
    const over = (promise) => Promise.race([promise, new Promise((done) => setTimeout(() => done('timeout'), 2500))])
    for (const ask of asks) {
      const url = 'http://' + (ask.host || '127.0.0.1') + ':${port}/' + ${JSON.stringify(sender)} + '/' + ask.name
      const init = { method: ask.method }
      if (ask.mode) init.mode = ask.mode
      if (ask.json) { init.headers = { 'Content-Type': 'application/json' }; init.body = '{}' }
      else if (ask.method === 'POST') init.body = 'text'
      if (ask.custom) init.headers = { 'X-Lucium-Check': '1' }
      const send = 'fetch(' + JSON.stringify(url) + ',' + JSON.stringify(init) + ').catch(() => 0).then(() => 0)'
      try {
        if (ask.via === 'fetch') await over(fetch(url, init).catch(() => 0))
        else if (ask.via === 'beacon') navigator.sendBeacon(url, 'text')
        else if (ask.via === 'xhr') await over(new Promise((done) => { const x = new XMLHttpRequest(); x.onloadend = done; x.open(ask.method, url); x.setRequestHeader('Content-Type', 'application/json'); x.send('{}') }))
        else if (ask.via === 'worker') await over(new Promise((done) => { const w = new Worker(URL.createObjectURL(new Blob([send + '.then(postMessage)'], { type: 'text/javascript' }))); w.onmessage = done; w.onerror = done }))
        else await over(new Promise((done) => { addEventListener('message', done, { once: true }); const f = document.createElement('iframe'); f.srcdoc = '<script>' + send + '.then(() => parent.postMessage(1, "*"))</' + 'script>'; document.body.append(f) }))
      } catch (error) { console.warn(ask.name, String(error)) }
    }
    // The witness: a read, which leaves from every sender, made after all the rest. Once the service has it, what was sent before has had its turn.
    await over(fetch('http://127.0.0.1:${port}/' + ${JSON.stringify(sender)} + '/witness').catch(() => 0))
    return 'done'
  })()`
}

interface Seen {
  method: string
  path: string
  origin: string | null
}

const listen = (server: Server): Promise<number> => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)))

export async function smokeLocalWrite(ctx: SmokeContext, check: CheckFn): Promise<void> {
  const { browser, store, engine } = ctx
  const seen: Seen[] = []
  // The service: no Access-Control header at all, so a preflight that reaches it stops the request that follows.
  const service = createServer((req, res) => {
    seen.push({ method: req.method ?? '', path: req.url ?? '', origin: req.headers.origin ?? null })
    req.resume()
    res.writeHead(204).end()
  })
  const site = createServer((_req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end('<title>web sender</title><body></body>'))
  const port = await listen(service)
  const sitePort = await listen(site)
  const dir = mkdtempSync(join(tmpdir(), 'lucium-local-write-'))
  const startTabs = new Set(store.get().tabs.map((t) => t.id))
  let raw: BrowserWindow | null = null

  const run = async (sender: Sender, page: WebContents): Promise<void> => {
    const answer = await settled(page.executeJavaScript(askScript(sender, port)), (why) => `the script of the page: ${why}`, 60_000)
    // A beacon has no answer to wait for: the witness sent after it is waited for instead.
    const heard = await waitFor(() => got(sender, 'witness', 'GET'))
    check(`${sender}: the page made its requests`, answer === 'done' && heard, `${String(answer)} witness=${heard}`)
  }
  const got = (sender: Sender, name: string, method: string): boolean => seen.some((s) => s.path === `/${sender}/${name}` && s.method === method)
  const said = (sender: Sender, name: string): string => seen.filter((s) => s.path === `/${sender}/${name}`).map((s) => `${s.method} (origin ${s.origin ?? 'none'})`).join(', ') || 'nothing'

  try {
    writeFileSync(join(dir, 'sender.html'), '<title>local sender</title><body></body>')

    raw = new BrowserWindow({ show: false, webPreferences: { partition: 'lucium-local-write-raw', sandbox: true, contextIsolation: true } })
    await raw.loadURL(`http://127.0.0.1:${sitePort}/`)
    await run('web', raw.webContents)
    await raw.loadFile(join(dir, 'sender.html'))
    await run('raw', raw.webContents)

    browser.dispatch({ type: 'tab/open', url: pathToFileURL(join(dir, 'sender.html')).href })
    const tab = store.get().tabs.at(-1)!
    const wcOf = (): WebContents | undefined => {
      const number = engine.tabNumberOf(tab.id)
      return number === undefined ? undefined : (allWebContents.fromId(number) ?? undefined)
    }
    const loaded = await waitFor(() => wcOf() !== undefined && store.get().tabs.find((t) => t.id === tab.id)?.title === 'local sender')
    const page = wcOf()
    check('tab: the local page loads in a tab', loaded && page !== undefined)
    if (page) await run('tab', page)

    check('web (control): the preflight of a web page reaches the service, and its DELETE does not', got('web', 'delete-json', 'OPTIONS') && !got('web', 'delete-json', 'DELETE'), said('web', 'delete-json'))
    for (const name of ['delete-json', 'put-json', 'patch-json'] as const) {
      const method = ASKS.find((a) => a.name === name)!.method
      check(`raw: with no guard, Chromium sends the ${method} of a local page with no preflight`, got('raw', name, method) && !got('raw', name, 'OPTIONS'), said('raw', name))
    }
    for (const ask of ASKS) {
      const reads = ask.method === 'GET' || ask.method === 'HEAD'
      if (reads) check(`tab: a local page still reads the service (${ask.name})`, got('tab', ask.name, ask.method), said('tab', ask.name))
      else check(`tab: the write of a local page does not leave (${ask.name})`, !seen.some((s) => s.path === `/tab/${ask.name}`), said('tab', ask.name))
    }
  } finally {
    const facts = ASKS.map((a) => ({ name: a.name, web: said('web', a.name), raw: said('raw', a.name), tab: said('tab', a.name) }))
    console.log(`LUCIUM_SMOKE_LOCAL_WRITE ${JSON.stringify(facts)}`)
    reportFact('localWrite', facts)
    if (raw && !raw.isDestroyed()) raw.destroy()
    for (const open of store.get().tabs) if (!startTabs.has(open.id)) browser.dispatch({ type: 'tab/close', id: open.id })
    for (const server of [service, site]) {
      server.closeAllConnections()
      server.close()
    }
    rmSync(dir, { recursive: true, force: true })
  }
}

export async function runLocalWriteSmoke(ctx: SmokeContext): Promise<number> {
  const checks: CheckRecord[] = []
  try {
    await smokeLocalWrite(ctx, recorderOf(checks))
  } catch (error) {
    noteCheck(checks, 'smokeLocalWrite ran to the end', false, String((error as Error)?.stack ?? error))
  }
  return checks.every((c) => c.ok) ? 0 : 1
}
