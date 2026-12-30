// Engine checks for a service worker that was installed and never activated (engine/stuck-worker.ts), run inside a real Electron against a local site
// whose worker has a scope of its own (`/sw/`), as the sites that make their files in the browser do. Another Electron (scripts/stuck-worker-seed.cjs)
// leaves the folder of a session with an update that waits, and ends; then the same folder is opened twice:
//  - as a plain session of Electron, a copy of it: the site registers its worker again and nothing comes of it. This is the defect, and the proof that
//    what follows is Lucium's doing. If this check fails after an upgrade, Chromium mends the state by itself and stuck-worker.ts can go;
//  - as a profile of Lucium: the worker is active soon after the page has registered it, answers, and nothing was erased.
// `LUCIUM_SMOKE_ONLY=stuck-worker`: only these checks, with their own report.

import { spawn } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app, BrowserWindow, session } from 'electron'
import type { SmokeContext } from './smoke'
import { noteCheck, recorderOf, removeScratchDir, waiterOf } from './smoke-kit'

type Check = (name: string, ok: boolean, detail?: string) => void

const waitFor = waiterOf(15_000, 100)
const PROFILE = 'smoke-worker'
const SEED_MAX_MS = 90_000

/** The states of the three workers of a registration, as the page reads them. */
interface Workers {
  installing: string | null
  waiting: string | null
  active: string | null
}
const LEFT_WAITING: Workers = { installing: null, waiting: 'installed', active: null }

const WORKER = (version: number): string => `
  addEventListener('message', (event) => {
    if (event.data === 'hold') event.waitUntil(new Promise(() => {}))
    if (event.data === 'version') event.ports[0].postMessage(${version})
  })
  addEventListener('fetch', () => {})`

/** The page of the site: it notes what it finds, then registers its worker, as at every visit. */
const PAGE = `<!doctype html><title>worker</title><body><script>
  const workers = async () => { const r = await navigator.serviceWorker.getRegistration('/sw/'); return r ? { installing: r.installing?.state ?? null, waiting: r.waiting?.state ?? null, active: r.active?.state ?? null } : null }
  const visit = (async () => { const found = await workers(); await navigator.serviceWorker.register('/sw/worker.js', { scope: '/sw/' }); return found })()
</script></body>`
const FOUND = 'visit'
const NOW = 'workers()'
/** The version of the active worker, by its own answer: null when there is none, or when it says nothing. */
const VERSION = `(async () => {
  const active = (await navigator.serviceWorker.getRegistration('/sw/'))?.active
  if (!active) return null
  const { port1, port2 } = new MessageChannel()
  return new Promise((resolve) => { port1.onmessage = (event) => resolve(event.data); setTimeout(() => resolve(null), 5000); active.postMessage('version', [port2]) })
})()`

/** Runs the seed to its end, and gives what it said. */
function seed(url: string, folder: string, dataDir: string): Promise<{ code: number | null; said: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(app.getAppPath(), 'scripts', 'stuck-worker-seed.cjs'), `--user-data-dir=${dataDir}`, '--use-mock-keychain', folder, url], { stdio: ['ignore', 'pipe', 'pipe'] })
    let said = ''
    const timer = setTimeout(() => child.kill('SIGKILL'), SEED_MAX_MS)
    const ended = (code: number | null): void => {
      clearTimeout(timer)
      resolve({ code, said: said.trim() })
    }
    child.stdout.on('data', (chunk) => (said += String(chunk)))
    child.stderr.on('data', (chunk) => (said += String(chunk)))
    child.once('error', (error) => {
      said += String(error)
      ended(null)
    })
    child.once('close', ended)
  })
}

export async function smokeStuckWorker({ browser, store }: SmokeContext, check: Check): Promise<void> {
  let version = 1
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname
    res.setHeader('cache-control', 'no-store')
    if (path === '/next') version++
    res.setHeader('content-type', path === '/sw/worker.js' ? 'text/javascript' : 'text/html; charset=utf-8')
    res.end(path === '/sw/worker.js' ? WORKER(version) : path === '/site' ? PAGE : '<!doctype html><title>page</title><body>page</body>')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const root = mkdtempSync(join(tmpdir(), 'stuck-worker-'))
  const partitions = join(app.getPath('userData'), 'Partitions')
  const folder = join(partitions, `profile-${PROFILE}`)
  const plainFolder = join(root, 'plain')
  mkdirSync(partitions, { recursive: true })

  const spaceBefore = store.get().activeSpaceId
  const profilesBefore = store.get().settings.profiles
  let space: string | null = null
  let tab: string | null = null
  let plain: BrowserWindow | null = null
  const warnings: string[] = []
  const realWarn = console.warn
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(' '))
    realWarn(...args)
  }
  const said = (): string[] => warnings.filter((line) => line.startsWith('[workers]'))

  try {
    const left = await seed(`${base}/`, folder, join(root, 'seed'))
    const seeded = left.code === 0 && left.said.includes('{"active":"activated","waiting":"installed"}')
    check('stuck worker: another browser ends while the update of a worker waits behind the active one', seeded, `code ${left.code}: ${left.said.slice(-600)}`)
    if (!seeded) return
    cpSync(folder, plainFolder, { recursive: true })

    // ---- without Lucium ----
    plain = new BrowserWindow({ show: false, webPreferences: { session: session.fromPath(plainFolder), backgroundThrottling: false } })
    await plain.loadURL(`${base}/site`)
    const inPlain = <T>(js: string): Promise<T> => plain!.webContents.executeJavaScript(js) as Promise<T>
    const foundPlain = await inPlain<Workers | null>(FOUND)
    check('stuck worker: read back from the disk, only the waiting version is left', JSON.stringify(foundPlain) === JSON.stringify(LEFT_WAITING), JSON.stringify(foundPlain))
    const mendedAlone = await waitFor(async () => (await inPlain<Workers | null>(NOW))?.active != null, 6000)
    check('stuck worker: in a plain Electron the site registers it again and it stays waiting', !mendedAlone, JSON.stringify(await inPlain(NOW)))

    // ---- in a profile of Lucium ----
    browser.dispatch({ type: 'space/create', name: 'Fumée worker', emoji: '🧪', hue: 30, profileId: PROFILE })
    space = store.get().activeSpaceId
    browser.dispatch({ type: 'tab/open', url: `${base}/site?key=not-in-the-log` })
    tab = store.get().tabs.at(-1)!.id
    const inTab = async <T>(js: string): Promise<T | undefined> => (await browser.pageFor(tab!)?.evaluate(js)) as T | undefined
    await waitFor(() => browser.snapshot().runtime.tabs[tab!]?.loading === false && browser.pageFor(tab!) !== undefined)
    const found = await inTab<Workers | null>(FOUND)
    check('stuck worker: a profile of Lucium finds the same state', JSON.stringify(found) === JSON.stringify(LEFT_WAITING), JSON.stringify(found))
    const active = await waitFor(async () => (await inTab<Workers | null>(NOW))?.active === 'activated')
    check('stuck worker: …and the worker is active once the page has registered it, with nothing erased', active, JSON.stringify({ workers: await inTab(NOW), log: said() }))
    const answered = await inTab<number | null>(VERSION)
    check('stuck worker: …it is the update that waited, and it answers the page', answered === 2, JSON.stringify(answered))
    check('stuck worker: …said once in the log, with the site and never the address of the page', (await waitFor(() => said().length > 0, 3000)) && said().length === 1 && said()[0]!.endsWith('it is now') && !said()[0]!.includes('not-in-the-log'), JSON.stringify(said()))
  } finally {
    console.warn = realWarn
    plain?.destroy()
    if (tab !== null) browser.dispatch({ type: 'tab/close', id: tab })
    if (space !== null && store.get().spaces.length > 1) browser.dispatch({ type: 'space/delete', id: space })
    if (store.get().spaces.some((s) => s.id === spaceBefore)) browser.dispatch({ type: 'space/select', id: spaceBefore })
    browser.dispatch({ type: 'settings/update', patch: { profiles: profilesBefore } })
    server.close()
    server.closeAllConnections()
    await removeScratchDir(root)
  }
}

/** `LUCIUM_SMOKE_ONLY=stuck-worker`: only these checks, with their own report. */
export async function runStuckWorkerSmoke(ctx: SmokeContext): Promise<number> {
  const checks: Array<{ name: string; ok: boolean; detail?: string }> = []
  try {
    await smokeStuckWorker(ctx, recorderOf(checks))
  } catch (error) {
    noteCheck(checks, 'smokeStuckWorker ran to the end', false, String((error as Error)?.stack ?? error))
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`LUCIUM_SMOKE_STUCK_WORKER ${JSON.stringify({ checks, failed: failed.length }, null, 2)}`)
  return failed.length === 0 ? 0 : 1
}
