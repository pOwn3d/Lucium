// A probe, not a guard: can the engine give a page UTC and en-US through the protocol session of the page (card LUC-588, study docs/etude-mode-strict-fuseau-langue.md)?
// It sends `Emulation.setTimezoneOverride` (UTC), `Emulation.setLocaleOverride` (en-US) and `Emulation.setUserAgentOverride` (`acceptLanguage`, the user agent left
// as it is) on the DevTools session of a window of its own, and reads the same function (smoke-tz-locale-kit.ts) on every surface a page has:
//  - the page, a frame of its site, a `srcdoc` frame, a frame of another site (the other host of this machine), a dedicated worker started after the commands and one
//    kept from before them; in two ways: the commands on the session of the page only, and the commands also given to each frame and worker handed over by
//    `Target.setAutoAttach` (what src/main/engine/inner-guard.ts does for the guard);
//  - a service worker: started while the page holds the commands, started again by a navigation, started with no page of its site holding them, and with the
//    commands given to it when the protocol hands it over;
//  - a window opened by the page (same process): what it reads once the window that holds the commands is closed or detached, and whether it can take them over;
//  - the first script of a document after a navigation from a protected site to an excluded one and back, with and without the commands sent at `did-start-navigation`.
// A local server on 127.0.0.1 (the protected site) and `localhost` (the other one) keeps the `Accept-Language` of every request, by phase.
// The windows are the probe's own (hidden, the default session of the temporary profile): this opens no tab of Lucium and touches no setting. A check is green when the
// measure could be made, whatever it found; what it found is in the report file and the line LUCIUM_SMOKE_TZ_LOCALE. The pure part is in smoke-tz-locale-kit.ts.
// `LUCIUM_SMOKE_ONLY=tz-locale electron . --smoke --user-data-dir=<a temporary folder>` runs it alone.

import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app, BrowserWindow, session as electronSession, type WebContents, type WebFrameMain } from 'electron'
import type { SmokeContext } from './smoke'
import { answerWithin, noteCheck, recorderOf, reportFact, sleep, waiterOf, type CheckFn, type CheckRecord } from './smoke-kit'
import {
  FRAME_PAGE,
  NAV_PAGE,
  SW_PAGE,
  SW_SOURCE,
  WANTED,
  WORKER_SOURCE,
  classify,
  headerRows,
  pagePage,
  short,
  swRows,
  type Reading,
  type SeenRequest,
  type Verdict
} from './smoke-tz-locale-kit'

const waitFor = waiterOf(15_000, 100)

/** A reading in a few words, or the error the surface gave instead of one. */
const say = (value: unknown): string => {
  const given = value as { error?: unknown } | null
  return given !== null && typeof given === 'object' && 'error' in given ? `error: ${String(given.error)}` : short(value as Partial<Reading> | null)
}

type Read = Partial<Reading> | { error: string } | null
type Snapshot = Record<string, Read | string | number | null>

/** The commands of the protocol, as they went: who they were sent for, and the answer. */
interface Sent {
  rig: string
  who: string
  method: string
  ok: boolean
  detail: string
}

const AUTO_ATTACH = (serviceWorkers: boolean): object => ({
  autoAttach: true,
  waitForDebuggerOnStart: true,
  flatten: true,
  filter: [...(serviceWorkers ? [] : [{ type: 'service_worker', exclude: true }]), { type: 'browser', exclude: true }, { type: 'tab', exclude: true }, {}]
})

/** The DevTools session of one window, as Lucium would hold it, with the commands the strict mode would send. */
class Rig {
  readonly attached: string[] = []
  private readonly types = new Map<string, string>()

  constructor(
    readonly wc: WebContents,
    readonly name: string,
    private readonly sent: Sent[],
    private readonly options: { children: boolean; serviceWorkers?: boolean }
  ) {}

  private readonly onMessage = (_event: unknown, method: string, params: unknown, sessionId: string): void => {
    if (method === 'Target.attachedToTarget') this.handed(params, sessionId)
    else if (method === 'Target.detachedFromTarget') this.types.delete(String((params as { sessionId?: unknown } | null)?.sessionId ?? ''))
  }

  async send(method: string, params?: object, sessionId?: string, who = 'page'): Promise<unknown> {
    try {
      // A command that is never answered (a renderer that does not exist yet) is a finding, not a hang: the first pass of this probe stopped on one.
      const asked = await answerWithin(this.wc.debugger.sendCommand(method, params, sessionId), 8000)
      if (!asked.answered) {
        this.sent.push({ rig: this.name, who, method, ok: false, detail: 'no answer in 8000 ms' })
        return undefined
      }
      const answer = asked.value
      this.sent.push({ rig: this.name, who, method, ok: true, detail: JSON.stringify(answer ?? null).slice(0, 120) })
      return answer
    } catch (error) {
      this.sent.push({ rig: this.name, who, method, ok: false, detail: String((error as Error)?.message ?? error) })
      return undefined
    }
  }

  /** The three commands of the strict mode, or what takes them away (`clear`). */
  overrides(sessionId: string | undefined, who: string, clear = false): Promise<unknown[]> {
    return Promise.all([
      this.send('Emulation.setTimezoneOverride', { timezoneId: clear ? '' : WANTED.tz }, sessionId, who),
      this.send('Emulation.setLocaleOverride', clear ? {} : { locale: WANTED.locale }, sessionId, who),
      this.send('Emulation.setUserAgentOverride', { userAgent: '', acceptLanguage: clear ? '' : WANTED.acceptLanguage }, sessionId, who)
    ])
  }

  /** Attaches the session, hands the frames and workers over if asked, and sends the commands. */
  async arm(): Promise<void> {
    this.wc.debugger.attach('1.3')
    this.wc.debugger.on('message', this.onMessage)
    if (this.options.children) await this.send('Target.setAutoAttach', AUTO_ATTACH(this.options.serviceWorkers === true))
    await this.overrides(undefined, 'page')
  }

  /** A frame, a worker or a service worker waits at its start: it gets the commands (if asked), then is let go. */
  private handed(params: unknown, parent: string): void {
    const p = (params ?? {}) as { sessionId?: unknown; targetInfo?: { type?: unknown; url?: unknown } }
    if (typeof p.sessionId !== 'string') return
    const child = p.sessionId
    const type = String(p.targetInfo?.type ?? '?')
    this.attached.push(`${type} ${String(p.targetInfo?.url ?? '').slice(0, 60)}`)
    this.types.set(child, type)
    const keep = this.options.children && (type === 'iframe' || type === 'worker' || (type === 'service_worker' && this.options.serviceWorkers === true))
    if (keep) {
      void this.overrides(child, type)
      if (type !== 'service_worker') void this.send('Target.setAutoAttach', AUTO_ATTACH(this.options.serviceWorkers === true), child, type)
    }
    // Electron hands this event over from inside the call that attaches the target: the resume is sent once the event is over (inner-guard.ts).
    setImmediate(() => {
      void this.send('Runtime.runIfWaitingForDebugger', undefined, child, type)
      if (!keep) void this.send('Target.detachFromTarget', { sessionId: child }, parent === '' ? undefined : parent, type)
    })
  }

  detach(): void {
    // A window that was closed took its session with it: nothing is left to detach.
    if (this.wc.isDestroyed()) return
    try {
      this.wc.debugger.removeListener('message', this.onMessage)
      if (this.wc.debugger.isAttached()) this.wc.debugger.detach()
    } catch (error) {
      this.sent.push({ rig: this.name, who: 'page', method: 'detach', ok: false, detail: String((error as Error)?.message ?? error) })
    }
  }
}

export async function smokeTzLocale(_ctx: SmokeContext, check: CheckFn, facts: Record<string, unknown>): Promise<void> {
  const seen: SeenRequest[] = []
  const sent: Sent[] = []
  const snapshots: Record<string, Snapshot> = {}
  const notes: string[] = []
  let phase = 'init'

  // ---- the server: every request is kept with the header it carried and the phase it came in ----
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x')
    const host = String(req.headers.host ?? '')
    const accept = req.headers['accept-language']
    const said = ((): Partial<Reading> | null => {
      const raw = url.searchParams.get('v')
      if (!raw) return null
      try {
        return JSON.parse(raw) as Partial<Reading>
      } catch {
        return null
      }
    })()
    seen.push({
      phase,
      path: url.pathname,
      src: url.searchParams.get('src') ?? url.searchParams.get('nav') ?? '',
      host,
      dest: String(req.headers['sec-fetch-dest'] ?? ''),
      acceptLanguage: typeof accept === 'string' ? accept : null,
      said
    })
    const html = (body: string): void => {
      res.setHeader('content-type', 'text/html; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(body)
    }
    const script = (body: string): void => {
      res.setHeader('content-type', 'text/javascript; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(body)
    }
    const port = host.split(':')[1] ?? ''
    const other = host.startsWith('localhost') ? `http://127.0.0.1:${port}` : `http://localhost:${port}`
    switch (url.pathname) {
      case '/page':
        return html(pagePage(other))
      case '/frame':
        return html(FRAME_PAGE)
      case '/nav':
        return html(NAV_PAGE)
      case '/sw/page':
        return html(SW_PAGE)
      case '/worker.js':
        return script(WORKER_SOURCE)
      case '/sw/sw.js':
        return script(SW_SOURCE)
      case '/probe':
        res.statusCode = 204
        return void res.end()
      default:
        res.statusCode = 404
        return void res.end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port
  const A = `http://127.0.0.1:${port}`
  const B = `http://localhost:${port}`
  const hostA = '127.0.0.1'
  const hostB = 'localhost'

  const windows = new Set<BrowserWindow>()
  const rigs: Rig[] = []
  const openWindow = (): BrowserWindow => {
    const win = new BrowserWindow({ show: false, width: 900, height: 700, webPreferences: { sandbox: true, backgroundThrottling: false } })
    windows.add(win)
    win.on('closed', () => windows.delete(win))
    return win
  }
  const rigOf = (wc: WebContents, name: string, options: { children: boolean; serviceWorkers?: boolean }): Rig => {
    const rig = new Rig(wc, name, sent, options)
    rigs.push(rig)
    return rig
  }
  const frameOf = (wc: WebContents, host: string, path: string): WebFrameMain | undefined =>
    wc.mainFrame.framesInSubtree.find((frame) => {
      try {
        const url = new URL(frame.url)
        return url.hostname === host && url.pathname === path
      } catch {
        return false
      }
    })
  const ready = (wc: WebContents): Promise<boolean> =>
    waitFor(async () => {
      const same = frameOf(wc, hostA, '/frame')
      const cross = frameOf(wc, hostB, '/frame')
      if (!same || !cross) return false
      try {
        const types = await Promise.all([same.executeJavaScript('typeof __first'), cross.executeJavaScript('typeof __first'), wc.executeJavaScript('typeof __early')])
        return types.every((type) => type === 'object')
      } catch {
        return false
      }
    }, 15_000)

  /** One read, with a limit of time: a surface that never answers is a finding, not a hang. */
  const grab = async (out: Snapshot, name: string, run: () => Promise<unknown>, ms = 10_000): Promise<void> => {
    try {
      const answer = await answerWithin(run(), ms)
      if (!answer.answered) {
        out[name] = { error: `no answer in ${ms} ms` }
        return
      }
      out[name] = (typeof answer.value === 'string' ? JSON.parse(answer.value) : answer.value) as Read
    } catch (error) {
      out[name] = { error: String((error as Error)?.message ?? error) }
    }
  }

  /** Every surface of the page of the scenario A, in the phase given. */
  const snapshot = async (wc: WebContents, tag: string): Promise<Snapshot> => {
    phase = tag
    const out: Snapshot = {}
    const same = frameOf(wc, hostA, '/frame')
    const cross = frameOf(wc, hostB, '/frame')
    out['pid.page'] = wc.getOSProcessId()
    out['pid.same'] = same?.osProcessId ?? null
    out['pid.cross'] = cross?.osProcessId ?? null
    await grab(out, 'page', () => wc.executeJavaScript('__json()'))
    await grab(out, 'first.page', () => wc.executeJavaScript('JSON.stringify(__first)'))
    await grab(out, 'same-frame', () => (same ? same.executeJavaScript('__json()') : Promise.reject(new Error('no such frame'))))
    await grab(out, 'first.same-frame', () => (same ? same.executeJavaScript('JSON.stringify(__first)') : Promise.reject(new Error('no such frame'))))
    await grab(out, 'srcdoc', () => wc.executeJavaScript('__srcdoc()'))
    await grab(out, 'cross-frame', () => (cross ? cross.executeJavaScript('__json()') : Promise.reject(new Error('no such frame'))))
    await grab(out, 'first.cross-frame', () => (cross ? cross.executeJavaScript('JSON.stringify(__first)') : Promise.reject(new Error('no such frame'))))
    await grab(out, 'worker-new', () => wc.executeJavaScript('__worker()'))
    await grab(out, 'worker-early', () => wc.executeJavaScript('__earlyRead()'))
    // The header of a request made from each surface (the worker's own request is made by the worker above).
    await grab(out, 'probe.page', () => wc.executeJavaScript(`__probe('page')`))
    await grab(out, 'probe.same-frame', () => (same ? same.executeJavaScript(`__probe('same')`) : Promise.reject(new Error('no such frame'))))
    await grab(out, 'probe.cross-frame', () => (cross ? cross.executeJavaScript(`__probe('cross')`) : Promise.reject(new Error('no such frame'))))
    snapshots[tag] = out
    return out
  }

  /** A navigation; `onStart` is run, not waited for, when the navigation of the main frame to this address starts. Answers the first reading of the new document. */
  const navigate = async (wc: WebContents, url: string, onStart?: () => void): Promise<Reading | { error: string }> => {
    const listener = (details: { url?: string; isMainFrame?: boolean }): void => {
      if (details.isMainFrame && details.url === url) onStart?.()
    }
    if (onStart) wc.on('did-start-navigation', listener as never)
    try {
      await wc.loadURL(url)
      return JSON.parse(String(await wc.executeJavaScript('JSON.stringify(__first)'))) as Reading
    } catch (error) {
      return { error: String((error as Error)?.message ?? error) }
    } finally {
      if (onStart) wc.off('did-start-navigation', listener as never)
    }
  }

  const stopWorkers = async (rig: Rig): Promise<void> => {
    await rig.send('ServiceWorker.enable')
    await rig.send('ServiceWorker.stopAllWorkers')
    await sleep(600)
  }

  const folder = mkdtempSync(join(tmpdir(), 'tz-locale-'))
  const file = join(folder, 'tz-locale.json')
  console.log(`[tz-locale] the report is written to ${file} after each scenario`)
  /** What was found, side by side with the real value of the same surface; written to the file each time, so that a run cut short leaves what it measured. */
  const flush = (): void => {
    const table: string[] = []
    // The real value is what the page read before any command (the first scenario, the first reading).
    const real = snapshots['page-only:base']?.['page'] as Partial<Reading> | undefined
    for (const [tag, snap] of Object.entries(snapshots)) {
      for (const [surface, value] of Object.entries(snap)) {
        if (surface.startsWith('pid.') || surface.startsWith('probe.') || typeof value === 'number' || typeof value === 'string' || value === null) continue
        const verdict: Verdict = classify(value as Partial<Reading>, real)
        table.push(`${tag} | ${surface} | ${verdict} | ${say(value)}`)
      }
      table.push(`${tag} | processes | page ${String(snap['pid.page'])} · same-site frame ${String(snap['pid.same'])} · other-site frame ${String(snap['pid.cross'])}`)
    }
    facts['table'] = table
    facts['accept-language'] = headerRows(seen)
    facts['service-worker-starts'] = swRows(seen)
    facts['commands'] = sent
    facts['notes'] = notes
    facts['attached'] = Object.fromEntries(rigs.filter((rig) => rig.attached.length > 0).map((rig) => [rig.name, rig.attached]))
    facts['file'] = file
    writeFileSync(file, JSON.stringify({ facts, snapshots, seen }, null, 2))
  }

  const scenario = async (name: string, run: () => Promise<void>, ms = 80_000): Promise<void> => {
    try {
      const done = await answerWithin(run(), ms)
      facts['scenario.' + name] = done.answered ? 'done' : `no end in ${ms} ms`
      check(`scenario « ${name} » could be measured`, done.answered, done.answered ? 'ran to the end' : `no end in ${ms} ms`)
    } catch (error) {
      facts['scenario.' + name] = `threw: ${String((error as Error)?.message ?? error)}`
      check(`scenario « ${name} » could be measured`, false, String((error as Error)?.stack ?? error))
    }
    flush()
  }

  const bySurface = async (mode: 'page-only' | 'with-children'): Promise<void> => {
    const win = openWindow()
    const wc = win.webContents
    const rig = rigOf(wc, `surfaces-${mode}`, { children: mode === 'with-children' })
    try {
      phase = `${mode}:base`
      await wc.loadURL(`${A}/page?nav=${mode}-base`)
      check(`the frames and the worker of the page are there (${mode})`, await ready(wc))
      await snapshot(wc, `${mode}:base`)
      await rig.arm()
      await sleep(400)
      await snapshot(wc, `${mode}:live`)
      phase = `${mode}:reload`
      await wc.loadURL(`${A}/page?nav=${mode}-reload`)
      await ready(wc)
      await snapshot(wc, `${mode}:reload`)
    } finally {
      rig.detach()
      win.destroy()
    }
  }

  /** The window that holds the commands leaves (detached, or closed): what does a window of the same process, which asked for them too, read? */
  const sharedProcess = async (how: 'detach' | 'close'): Promise<void> => {
    const holder = openWindow()
    const hw = holder.webContents
    let popup: BrowserWindow | undefined
    hw.setWindowOpenHandler(() => ({ action: 'allow', overrideBrowserWindowOptions: { show: false, width: 600, height: 500 } }))
    hw.on('did-create-window', (created) => {
      popup = created
    })
    const holderRig = rigOf(hw, `holder-${how}`, { children: false })
    const read = async (wc: WebContents, tag: string): Promise<void> => {
      const out: Snapshot = {}
      await grab(out, 'page', () => wc.executeJavaScript('__json()'))
      snapshots[`shared-${how}:${tag}`] = out
    }
    try {
      // A window with no page has no renderer yet: a command sent to it is never answered.
      await hw.loadURL('about:blank')
      await holderRig.arm()
      phase = `shared-${how}:setup`
      await hw.loadURL(`${A}/nav?nav=holder-${how}`)
      await hw.executeJavaScript(`window.open('${A}/nav?nav=popup-${how}', '_blank') !== null`, true)
      const opened = await waitFor(() => popup !== undefined && !popup.isDestroyed() && popup.webContents.getURL().startsWith(A) && !popup.webContents.isLoading(), 10_000)
      if (!opened || !popup) throw new Error('the page did not open a window')
      const pw = popup.webContents
      await sleep(300)
      const same = pw.getOSProcessId() === hw.getOSProcessId()
      notes.push(`shared-${how}: the popup is in the process ${pw.getOSProcessId()}, the holder in ${hw.getOSProcessId()} (${same ? 'the same' : 'NOT the same'})`)
      check(`the window opened by the page shares the process of its opener (${how})`, same, `process ${pw.getOSProcessId()} / ${hw.getOSProcessId()}`)
      phase = `shared-${how}:before`
      await read(pw, 'popup-while-held')
      // The popup asks for the commands too: the second demand.
      const popupRig = rigOf(pw, `popup-${how}`, { children: false })
      await popupRig.arm()
      phase = `shared-${how}:second`
      await sleep(200)
      await read(pw, 'popup-after-own-commands')
      // The holder leaves.
      phase = `shared-${how}:left`
      if (how === 'detach') holderRig.detach()
      else {
        // Closed with its session attached, as a tab is: nothing detaches it by hand.
        const closed = new Promise<void>((resolve) => holder.once('closed', () => resolve()))
        holder.close()
        await answerWithin(closed, 5000)
      }
      await sleep(600)
      await read(pw, 'popup-after-holder-left')
      // A coordinator would ask again.
      phase = `shared-${how}:again`
      await popupRig.overrides(undefined, 'page')
      await sleep(300)
      await read(pw, 'popup-after-asking-again')
      popupRig.detach()
      if (!pw.isDestroyed()) popup.destroy()
    } finally {
      holderRig.detach()
      if (!holder.isDestroyed()) holder.destroy()
    }
  }

  /** From a protected site to an excluded one and back: the first script of each document, with nothing done, and with the commands sent at the start of the navigation. */
  const navigation = async (): Promise<void> => {
    const win = openWindow()
    const wc = win.webContents
    const rig = rigOf(wc, 'navigation', { children: true })
    const results: Record<string, unknown[]> = { 'N1-nothing': [], 'N2-commands-at-did-start-navigation': [] }
    try {
      await wc.loadURL('about:blank')
      await rig.arm()
      for (let i = 1; i <= 4; i++) {
        phase = `N1-${i}`
        const toA = await navigate(wc, `${A}/nav?nav=N1-${i}-A`)
        const toB = await navigate(wc, `${B}/nav?nav=N1-${i}-B`)
        results['N1-nothing']!.push({ protectedSite: say(toA), excludedSite: say(toB) })
      }
      // Both sides start from the same state: the commands are on (the last page of N1 was excluded and left them on).
      await rig.overrides(undefined, 'page')
      for (let i = 1; i <= 4; i++) {
        phase = `N2-${i}`
        const toA = await navigate(wc, `${A}/nav?nav=N2-${i}-A`, () => void rig.overrides(undefined, 'page'))
        const toB = await navigate(wc, `${B}/nav?nav=N2-${i}-B`, () => void rig.overrides(undefined, 'page', true))
        results['N2-commands-at-did-start-navigation']!.push({ protectedSite: say(toA), excludedSite: say(toB) })
      }
      facts['navigation'] = results
    } finally {
      rig.detach()
      win.destroy()
    }
  }

  const serviceWorkers = async (): Promise<void> => {
    const ses = electronSession.defaultSession
    const reads: Record<string, unknown> = {}
    // A. the page holds the commands before the worker exists.
    let win = openWindow()
    let wc = win.webContents
    let rig = rigOf(wc, 'sw-A', { children: true })
    try {
      await wc.loadURL('about:blank')
      await rig.arm()
      phase = 'SW-A'
      reads['SW-A first.page'] = say(await navigate(wc, `${A}/sw/page?nav=SW-A`))
      const out: Snapshot = {}
      await grab(out, 'asked', () => wc.executeJavaScript('__sw()'), 15_000)
      reads['SW-A reply of the worker'] = say(out['asked'])
      // B. the worker is stopped and the page loads again: the navigation starts it before the document exists.
      await stopWorkers(rig)
      phase = 'SW-B'
      reads['SW-B first.page'] = say(await navigate(wc, `${A}/sw/page?nav=SW-B`))
      await waitFor(() => seen.some((r) => r.phase === 'SW-B' && r.src === 'sw-start'), 5000)
      const again: Snapshot = {}
      await grab(again, 'asked', () => wc.executeJavaScript('__sw()'), 15_000)
      reads['SW-B reply of the worker'] = say(again['asked'])
      await stopWorkers(rig)
    } finally {
      rig.detach()
      win.destroy()
    }
    // C. no page of the site holds the commands: the page that does is of the other site.
    win = openWindow()
    wc = win.webContents
    rig = rigOf(wc, 'sw-C', { children: false })
    try {
      await wc.loadURL('about:blank')
      await rig.arm()
      phase = 'SW-C'
      await wc.loadURL(`${B}/nav?nav=SW-C-holder`)
      const worker = await answerWithin(ses.serviceWorkers.startWorkerForScope(`${A}/sw/`), 10_000)
      reads['SW-C started with no page of its site'] = worker.answered ? 'started' : 'no answer in 10 s'
      await waitFor(() => seen.some((r) => r.phase === 'SW-C' && r.src === 'sw-start'), 5000)
    } finally {
      rig.detach()
      win.destroy()
    }
    // D. the commands are given to the worker when the protocol hands it over.
    win = openWindow()
    wc = win.webContents
    rig = rigOf(wc, 'sw-D', { children: true, serviceWorkers: true })
    try {
      await wc.loadURL('about:blank')
      await rig.arm()
      await stopWorkers(rig)
      phase = 'SW-D'
      reads['SW-D first.page'] = say(await navigate(wc, `${A}/sw/page?nav=SW-D`))
      await waitFor(() => seen.some((r) => r.phase === 'SW-D' && r.src === 'sw-start'), 5000)
      const last: Snapshot = {}
      await grab(last, 'asked', () => wc.executeJavaScript('__sw()'), 15_000)
      reads['SW-D reply of the worker'] = say(last['asked'])
      reads['SW-D targets handed over'] = rig.attached
      await stopWorkers(rig)
    } finally {
      rig.detach()
      win.destroy()
    }
    facts['serviceWorkers'] = reads
  }

  try {
    // The Mac itself: the zone and the language the commands must be told apart from.
    const own = Intl.DateTimeFormat().resolvedOptions()
    facts['machine'] = { zone: own.timeZone, locale: own.locale, appLocale: app.getLocale(), platform: process.platform, electron: process.versions.electron, chromium: process.versions.chrome, node: process.versions.node }
    check('the zone of this Mac is not UTC (or the probe could not tell the commands from the real value)', own.timeZone !== 'UTC' && new Date().getTimezoneOffset() !== 0, `${own.timeZone}, ${own.locale}`)

    await scenario('surfaces, commands on the session of the page only', () => bySurface('page-only'))
    await scenario('surfaces, commands also given to each frame and worker handed over', () => bySurface('with-children'))
    await scenario('a window of the same process after the holder is detached', () => sharedProcess('detach'))
    await scenario('a window of the same process after the holder is closed', () => sharedProcess('close'))
    await scenario('navigation from a protected site to an excluded one and back', navigation)
    await scenario('service workers', serviceWorkers, 150_000)
  } finally {
    for (const rig of rigs) rig.detach()
    for (const win of [...windows]) if (!win.isDestroyed()) win.destroy()
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }

  flush()
  check('the report was written', true, String(facts['file']))
  for (const line of facts['table'] as string[]) console.log(`[tz-locale] ${line}`)
  for (const line of headerRows(seen)) console.log(`[tz-locale] header: ${line}`)
  for (const line of swRows(seen)) console.log(`[tz-locale] sw: ${line}`)
  for (const line of notes) console.log(`[tz-locale] ${line}`)
  for (const line of sent) if (!line.ok) console.log(`[tz-locale] command failed: ${line.rig}/${line.who} ${line.method}: ${line.detail}`)
}

/** `LUCIUM_SMOKE_ONLY=tz-locale`: this probe alone, and one line with everything it found. */
export async function runTzLocaleSmoke(ctx: SmokeContext): Promise<number> {
  const checks: CheckRecord[] = []
  const facts: Record<string, unknown> = {}
  try {
    await smokeTzLocale(ctx, recorderOf(checks), facts)
  } catch (error) {
    noteCheck(checks, 'smokeTzLocale ran to the end', false, String((error as Error)?.stack ?? error))
  }
  reportFact('tzLocale', facts)
  console.log(`LUCIUM_SMOKE_TZ_LOCALE ${JSON.stringify(facts)}`)
  return checks.some((c) => !c.ok) ? 1 : 0
}
