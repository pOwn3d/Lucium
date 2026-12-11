// Engine checks of chrome.userScripts (main/engine/user-scripts.ts, preload/user-scripts.ts), run inside a real Electron with a probe the suite writes in a
// throw-away folder, loads and takes out again. What only the real application shows: the switch off by default, the extension started again when it changes, the
// scripts of a tab at the start of its document in both worlds, a message answered by the real service worker (behind the extension library), and nothing once the
// switch is off. A local server is the only outside world. `LUCIUM_SMOKE_ONLY=userscripts` runs this file alone.
//
// By hand, in the same run of a built application (not checked here): Tampermonkey from the Web Store, « Autoriser les scripts utilisateur » in its details, a user
// script on a page (it runs; GM_setValue and GM_xmlhttpRequest answer), the same page in a private window (nothing runs), the switch off (nothing runs).

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webContents as allWebContents, type WebContents } from 'electron'
import { activeProfileId } from '@shared/profiles'
import type { SmokeContext } from './smoke'
import { noteCheck, recorderOf, waiterOf, type CheckFn, type CheckRecord } from './smoke-kit'

const waitFor = waiterOf(15_000, 100)

const MANIFEST = {
  manifest_version: 3,
  name: 'Lucium User Scripts Probe',
  version: '1.0.0',
  permissions: ['userScripts'],
  host_permissions: ['http://127.0.0.1/*'],
  background: { service_worker: 'worker.js' },
  externally_connectable: { matches: ['http://127.0.0.1/*'] }
}

const WORKER = `
chrome.runtime.onMessageExternal.addListener((message, _sender, reply) => {
  if (message === 'state') return reply(typeof chrome.userScripts)
  chrome.userScripts.configureWorld({ messaging: true })
    .then(() => chrome.userScripts.register([
      { id: 'iso', matches: ['http://127.0.0.1/*'], runAt: 'document_start', js: [{ code: "const d = document.documentElement.dataset; d.iso = String(typeof window.pageRan === 'undefined'); chrome.runtime.sendMessage('hi').then((a) => (d.reply = a), (e) => (d.reply = e.message))" }] },
      { id: 'main', matches: ['http://127.0.0.1/*'], world: 'MAIN', runAt: 'document_start', js: [{ code: 'window.scriptFirst = !window.pageRan' }] }
    ]))
    .then(() => reply('registered'), (error) => reply(error.message))
  return true
})
if (chrome.runtime.onUserScriptMessage && chrome.userScripts) chrome.runtime.onUserScriptMessage.addListener((m, sender, reply) => reply(m + ':' + (sender.tab ? 'tab' : 'no tab')))
`

const PAGE = '<!doctype html><title>userscripts</title><script>window.pageRan = true</script><body>page</body>'

export async function smokeUserScripts(ctx: SmokeContext, check: CheckFn): Promise<void> {
  const { store, engine, browser } = ctx
  const profile = activeProfileId(store.get())
  const folder = mkdtempSync(join(tmpdir(), 'lucium-userscripts-'))
  writeFileSync(join(folder, 'manifest.json'), JSON.stringify(MANIFEST))
  writeFileSync(join(folder, 'worker.js'), WORKER)
  const server = createServer((_req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.end(PAGE)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const startTabs = new Set(store.get().tabs.map((t) => t.id))
  try {
    const probe = await engine.loadExtension(profile, folder)
    const wcOf = (tabId: string): WebContents | undefined => {
      const number = engine.tabNumberOf(tabId)
      return number === undefined ? undefined : (allWebContents.fromId(number) ?? undefined)
    }
    const open = async (path: string): Promise<WebContents | undefined> => {
      browser.dispatch({ type: 'tab/open', url: `${base}${path}` })
      const tab = store.get().tabs.at(-1)!
      await waitFor(() => store.get().tabs.find((t) => t.id === tab.id)?.title === 'userscripts')
      return wcOf(tab.id)
    }
    const driver = await open('/driver')
    check('userscripts: the page that drives the probe loads', driver !== undefined)
    if (!driver) return
    const ask = (message: string): Promise<unknown> => driver.executeJavaScript(`new Promise((done) => chrome.runtime.sendMessage(${JSON.stringify(probe.id)}, ${JSON.stringify(message)}, done))`)
    // Only what the scripts of this probe write: the other probes of a run have content scripts of their own.
    const seen = (wc: WebContents): Promise<string> => wc.executeJavaScript(`JSON.stringify({ iso: document.documentElement.dataset.iso, reply: document.documentElement.dataset.reply, first: window.scriptFirst })`) as Promise<string>
    const allow = (allowed: boolean): void => browser.dispatch({ type: 'extension/set-user-scripts', profileId: profile, extensionId: probe.id, allowed })

    const off = await ask('state')
    check('userscripts: off by default, the extension has no chrome.userScripts', off === 'undefined', String(off))

    allow(true)
    let on: unknown
    await waitFor(async () => (on = await ask('state')) === 'object')
    check('userscripts: switched on, the extension is started again and has it', on === 'object', String(on))
    const registered = await ask('register')
    check('userscripts: it registers its scripts', registered === 'registered', String(registered))
    const tab = await open('/page')
    let result = ''
    await waitFor(async () => tab !== undefined && (result = await seen(tab)).includes('"reply"'))
    check('userscripts: the scripts run before the page’s own, one of them in a world of its own', result.includes('"iso":"true"') && result.includes('"first":true'), result)
    check('userscripts: the worker answers the message of the script, with its tab', result.includes('"reply":"hi:tab"'), result)

    allow(false)
    await waitFor(async () => (await ask('state')) === 'undefined')
    const after = await open('/after')
    const nothing = after ? await seen(after) : 'no tab'
    check('userscripts: switched off, a new page runs nothing', nothing === '{}', nothing)
  } finally {
    for (const tab of store.get().tabs.filter((t) => !startTabs.has(t.id))) browser.dispatch({ type: 'tab/close', id: tab.id })
    engine.extensionTools.removeFolderAt(folder)
    server.close()
    rmSync(folder, { recursive: true, force: true })
  }
}

export async function runUserScriptsSmoke(ctx: SmokeContext): Promise<number> {
  const checks: CheckRecord[] = []
  try {
    await smokeUserScripts(ctx, recorderOf(checks))
  } catch (error) {
    noteCheck(checks, 'smokeUserScripts ran to the end', false, String((error as Error)?.stack ?? error))
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`LUCIUM_SMOKE_USERSCRIPTS ${JSON.stringify({ checks, failed: failed.length }, null, 2)}`)
  return failed.length === 0 ? 0 : 1
}
