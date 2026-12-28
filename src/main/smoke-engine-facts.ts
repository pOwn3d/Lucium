// Engine checks that measure eight things the list of missing functions called « à confirmer », run inside a real Electron. What each run found is
// written by hand in docs/limites-web.md, with its date.
//  - 19  the media keys: does a page's media session take a title and the four handlers, and are the features of the keys and of the Control
//        Center left on? That a key acts and that the Control Center shows the page is for a person (recorded as skipped).
//  - 96  Gamepad, Web Share, Contact Picker, File System Access: does a page see them?
//  - 94  WebGPU: is there a `navigator.gpu`, an adapter (hardware or software), a device?
//  - 78  the device mode: does `enableDeviceEmulation` make a page read a phone's size and density, and what does it say of touch and pointer?
//  - 68  PDF annotations: does the toolbar of the viewer of Chromium offer to draw, to write text, and what does a saved copy hold of a pen and a
//        highlighter stroke? With it, what the viewer says of a broken file.
//  - 69  a PDF form: fill a text field, a checkbox and a list in the viewer of Chromium, save, and look for the values in the saved file.
//  - 39  Encrypted Client Hello: one page of a third party (crypto.cloudflare.com) says whether the server name left encrypted. Off unless
//        LUCIUM_SMOKE_ECH=1: it is the only check that leaves this Mac.
//  - 73  parallel downloads: does Chromium fetch a file in parts when the resumption of downloads (which switches that feature off) is not on,
//        and is the saved file the one served? The server is slow on purpose: Chromium only splits a download with more than 2 s left.
// A check is green when the measure could be made, whatever it found; the finding is its detail, and the line LUCIUM_SMOKE_ENGINE_FACTS printed
// at the end (also kept in the report of the run as `engineFacts`). The tab, the temporary folder of downloads and the server are the only outside
// world, and all are put back. The pure part is in smoke-engine-facts-kit.ts. `LUCIUM_SMOKE_ONLY=engine-facts` runs this file alone.

import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app, webContents as allWebContents, type WebContents } from 'electron'
import { singleStreamActive } from './engine/single-stream'
import type { SmokeContext } from './smoke'
import { noteCheck, recorderOf, reportFact, skippedBecause, waiterOf, type CheckFn, type CheckRecord } from './smoke-kit'
import {
  BROKEN_PDF,
  ECH_PAGE,
  ENGINE_FACTS_PAGE,
  capabilityScript,
  capabilityVerdict,
  FORM_PATH,
  FIELDS,
  FORM_VALUE,
  PHONE,
  brokenTextScript,
  catchSaveScript,
  deviceReadScript,
  deviceVerdict,
  echVerdict,
  featuresOf,
  formPdf,
  mediaScript,
  mediaVerdict,
  onPage,
  pageRectScript,
  parallelVerdict,
  pdfAnnotateScript,
  pdfAnnotateVerdict,
  pdfFormVerdict,
  isDrawOffered,
  viewerScript,
  webGpuScript,
  webGpuVerdict,
  type FactVerdict,
  type PageRect
} from './smoke-engine-facts-kit'

const waitFor = waiterOf(15_000, 100)

const PDF_VIEWER = 'chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/'
const MIB = 1024 * 1024
// Patterned, so that a hole or a part written at the wrong place shows when the saved file is compared.
const BIG = Buffer.from(Uint32Array.from({ length: 6 * MIB }, (_, index) => index).buffer)
const LAST_MODIFIED = 'Wed, 01 Jan 2025 00:00:00 GMT'

/** Everything the suite found, by measure: kept in the report of the run and printed in one line. */
export type EngineFacts = Record<string, { state: string; detail: string }>

export async function smokeEngineFacts(ctx: SmokeContext, check: CheckFn, facts: EngineFacts): Promise<void> {
  const { browser, store, engine } = ctx

  // ---- the server: a page, a form PDF, a big file that honours Range (one stream per request, throttled so that parts overlap) ----
  const ranges: Array<string | undefined> = []
  let open = 0
  let mostOpen = 0
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x')
    if (url.pathname === '/form.pdf') {
      res.setHeader('content-type', 'application/pdf')
      return void res.end(formPdf())
    }
    if (url.pathname === '/broken.pdf') {
      res.setHeader('content-type', 'application/pdf')
      return void res.end(BROKEN_PDF)
    }
    if (url.pathname === '/big.bin') {
      const range = req.headers.range
      ranges.push(range)
      const match = /^bytes=(\d+)-(\d*)$/.exec(range ?? '')
      const from = match ? Number(match[1]) : 0
      const to = match?.[2] ? Math.min(Number(match[2]), BIG.length - 1) : BIG.length - 1
      res.writeHead(match ? 206 : 200, {
        'content-type': 'application/octet-stream',
        'content-disposition': 'attachment; filename="big.bin"',
        etag: '"engine-facts-1"',
        'last-modified': LAST_MODIFIED,
        'accept-ranges': 'bytes',
        'content-length': to - from + 1,
        ...(match ? { 'content-range': `bytes ${from}-${to}/${BIG.length}` } : {})
      })
      if (to - from + 1 <= 8) return void res.end(BIG.subarray(from, to + 1))
      let position = from
      open++
      mostOpen = Math.max(mostOpen, open)
      let closed = false
      const close = (): void => {
        if (closed) return
        closed = true
        clearInterval(timer)
        open--
      }
      const timer = setInterval(() => {
        if (res.destroyed) return close()
        const next = Math.min(position + 128 * 1024, to + 1)
        res.write(BIG.subarray(position, next))
        position = next
        if (position > to) {
          close()
          res.end()
        }
      }, 50)
      res.on('close', close)
      return
    }
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.end(ENGINE_FACTS_PAGE)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  // ---- the places: a folder of downloads of its own (the person's is never written to), and the tabs this opens ----
  const folder = mkdtempSync(join(tmpdir(), 'engine-facts-'))
  const profilesBefore = store.get().settings.profiles
  browser.dispatch({ type: 'settings/update', patch: { profiles: { ...profilesBefore, default: { ...profilesBefore['default'], downloadDir: folder } } } })
  const opened: string[] = []
  const pageOf = (tabId: string): WebContents | undefined => {
    const number = engine.tabNumberOf(tabId)
    return number === undefined ? undefined : allWebContents.fromId(number)
  }
  const openTab = async (url: string): Promise<{ id: string; wc: WebContents }> => {
    browser.dispatch({ type: 'tab/open', url })
    const tab = store.get().tabs.at(-1)!
    opened.push(tab.id)
    await waitFor(() => pageOf(tab.id) !== undefined)
    await waitFor(() => browser.snapshot().runtime.tabs[tab.id]?.loading === false)
    return { id: tab.id, wc: pageOf(tab.id)! }
  }
  /** One measure: a throw is a failed check with its stack, never a silent gap. */
  const measure = async (key: string, name: string, run: () => Promise<FactVerdict>): Promise<void> => {
    try {
      const verdict = await run()
      facts[key] = { state: verdict.state, detail: verdict.detail }
      check(`${name}: ${verdict.state}`, verdict.ok, verdict.detail)
    } catch (error) {
      facts[key] = { state: 'threw', detail: String((error as Error)?.message ?? error) }
      check(`${name} could be measured`, false, String((error as Error)?.stack ?? error))
    }
  }

  try {
    const page = await openTab(`${base}/page`)

    // 19. the media keys
    await measure('mediaKeys', 'the media session of a page and the features of the media keys', async () => mediaVerdict(await page.wc.executeJavaScript(mediaScript(), true), featuresOf(app.commandLine.getSwitchValue('disable-features'))))
    check('a media key acts on the page, and the Control Center shows « Lecture en cours »', true, skippedBecause('a person presses play/pause on the keyboard with the page playing, then opens the Control Center; no test can press a hardware key'))

    // 94. WebGPU
    await measure('webgpu', 'WebGPU in a page', async () => webGpuVerdict(await page.wc.executeJavaScript(webGpuScript(), true)))

    // 96. the capability APIs
    await measure('capabilities', 'the capability APIs a page sees', async () => capabilityVerdict(await page.wc.executeJavaScript(capabilityScript(), true)))

    // 78. the device mode
    await measure('deviceMode', 'the emulation of a phone', async () => {
      const read = (): Promise<{ width?: number }> => page.wc.executeJavaScript(deviceReadScript())
      const before = await read()
      page.wc.enableDeviceEmulation({ screenPosition: 'mobile', screenSize: { width: PHONE.width, height: PHONE.height }, viewPosition: { x: 0, y: 0 }, viewSize: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: PHONE.scaleFactor, scale: 1 })
      try {
        // The page is asked until it reads the phone's width; if it never does, the verdict says the size was not followed.
        await waitFor(async () => (await read()).width === PHONE.width, 5000)
        const during = await read()
        page.wc.disableDeviceEmulation()
        await waitFor(async () => (await read()).width === before.width, 5000)
        return deviceVerdict(before, during, await read())
      } finally {
        page.wc.disableDeviceEmulation()
      }
    })

    // 69 and 68. a PDF form, then strokes on it: one tab, two saved copies
    let formSaved: Buffer | null = null
    let drawnSaved: Buffer | null = null
    let buttons: unknown = 'no viewer'
    await measure('pdfForm', `a PDF form filled in (text « ${FORM_VALUE} », checkbox, list)`, async () => {
      const tab = await openTab(`${base}${FORM_PATH}`)
      const viewer = () => tab.wc.mainFrame.framesInSubtree.find((f) => f.url.startsWith(PDF_VIEWER))
      const loaded = await waitFor(() => viewer() !== undefined, 20_000)
      if (!loaded) return pdfFormVerdict({ viewer: false, saved: null })
      const run = <T>(script: string): Promise<T> => viewer()!.executeJavaScript(script, true) as Promise<T>
      // Asserted, not annotated: the value is set inside the closure below.
      let page = null as PageRect | null
      await waitFor(async () => {
        const frame = viewer()
        // A frame that cannot answer yet is asked again.
        page = frame ? await (frame.executeJavaScript(pageRectScript()) as Promise<PageRect | null>).catch(() => null) : null
        return page !== null && page.w > 0
      })
      if (!page) return pdfFormVerdict({ viewer: true, saved: null, noEmbed: 'no page on screen' })
      const pause = (ms = 400): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
      // `sendInputEvent` stops at the frame of the page: the viewer is a frame of another process, which the input of the debugger reaches.
      tab.wc.debugger.attach()
      const input = (method: string, params: object): Promise<unknown> => tab.wc.debugger.sendCommand(method, params)
      const mouse = (type: 'mouseMoved' | 'mousePressed' | 'mouseReleased', at: { x: number; y: number }, held = false): Promise<unknown> => input('Input.dispatchMouseEvent', { type, ...at, button: held || type !== 'mouseMoved' ? 'left' : 'none', buttons: held || type === 'mousePressed' ? 1 : 0, clickCount: 1 })
      const click = async (at: { x: number; y: number }): Promise<void> => {
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'] as const) await mouse(type, at)
        await pause()
      }
      const key = async (name: string, code: number, text?: string): Promise<void> => {
        await input('Input.dispatchKeyEvent', { type: 'keyDown', key: name, windowsVirtualKeyCode: code, ...(text === undefined ? {} : { text }) })
        await input('Input.dispatchKeyEvent', { type: 'keyUp', key: name, windowsVirtualKeyCode: code })
        await pause(150)
      }
      const middle = (rect: readonly number[]): { x: number; y: number } => onPage(page!, (rect[0]! + rect[2]!) / 2, (rect[1]! + rect[3]!) / 2)
      const save = async (): Promise<Buffer | null> => {
        await run(catchSaveScript())
        await run(viewerScript(`find('viewer-download-controls').shadowRoot.querySelector('#save').click(); return true`))
        await pause()
        await run(viewerScript(`find('viewer-download-controls').shadowRoot.querySelector('#save-edited')?.click(); return true`))
        let base64 = null as string | null
        await waitFor(async () => (base64 = await run<string | null>('window.__saved')) !== null, 8000)
        return base64 === null ? null : Buffer.from(base64, 'base64')
      }

      await click(middle(FIELDS.text))
      for (const character of FORM_VALUE) await input('Input.dispatchKeyEvent', { type: 'char', text: character })
      await pause()
      await click(middle(FIELDS.check))
      await click(middle(FIELDS.choice))
      // Nothing is chosen in the served list: the first press takes its first entry, the second the one looked for.
      await key('ArrowDown', 40)
      await key('ArrowDown', 40)
      await key('Enter', 13, '\r')
      // Out of every field, so that the last value is committed.
      await click(onPage(page, 260, 105))
      formSaved = await save()

      buttons = await run(pdfAnnotateScript())
      if (isDrawOffered(buttons)) {
        await run(viewerScript(`find('viewer-toolbar').shadowRoot.querySelector('#annotate').click(); return true`))
        await pause(1500)
        // The panel of the tools narrows the page: where it is now.
        page = (await run<PageRect | null>(pageRectScript())) ?? page
        const stroke = async (y: number): Promise<void> => {
          await mouse('mouseMoved', onPage(page!, 60, y))
          await mouse('mousePressed', onPage(page!, 60, y))
          for (let x = 80; x <= 240; x += 20) await mouse('mouseMoved', onPage(page!, x, y), true)
          await mouse('mouseReleased', onPage(page!, 240, y))
          await pause(800)
        }
        await stroke(30)
        const highlighter = await run<boolean>(viewerScript(`const tool = find('ink-brush-selector')?.shadowRoot.querySelector('#highlighter'); tool?.click(); return !!tool`))
        await pause()
        await stroke(15)
        drawnSaved = await save()
        if (!highlighter) console.warn('[smoke] pdf: no highlighter button found, the second stroke was drawn with the pen')
      }
      return pdfFormVerdict({ viewer: true, saved: formSaved })
    })

    await measure('pdfAnnotate', 'drawing and highlighting in the PDF viewer', async () => {
      // With it, a broken file: the viewer says so in its own words.
      const tab = await openTab(`${base}/broken.pdf`)
      let said = null as string | null
      await waitFor(async () => {
        const frame = tab.wc.mainFrame.framesInSubtree.find((f) => f.url.startsWith(PDF_VIEWER))
        // A frame that cannot answer yet is asked again; silence after 15 s is told in the detail.
        said = frame ? await (frame.executeJavaScript(brokenTextScript()) as Promise<string | null>).catch(() => null) : null
        return said !== null
      })
      return pdfAnnotateVerdict(buttons, drawnSaved, said)
    })

    // 39. Encrypted Client Hello
    if (process.env['LUCIUM_SMOKE_ECH'] === '1') {
      await measure('ech', 'the server name of a TLS connection', async () => echVerdict(await (await openTab(ECH_PAGE)).wc.executeJavaScript('document.body ? document.body.innerText : null')))
    } else {
      facts['ech'] = { state: 'not-run', detail: 'LUCIUM_SMOKE_ECH is not 1' }
      check('the server name of a TLS connection leaves encrypted (Encrypted Client Hello)', true, skippedBecause(`set LUCIUM_SMOKE_ECH=1 to open ${ECH_PAGE}, a page of a third party: the only check of this suite that leaves this Mac`))
    }

    // 73. parallel downloads
    if (singleStreamActive()) {
      const verdict = parallelVerdict({ ranges: [], mostOpen: 0 }, true)
      facts['parallelDownloads'] = { state: verdict.state, detail: verdict.detail }
      check('Chromium fetches a file in parts', true, skippedBecause(verdict.detail))
    } else
      await measure('parallelDownloads', 'a big file fetched by Chromium', async () => {
      const before = browser.snapshot().downloads.length
      page.wc.downloadURL(`${base}/big.bin`)
      const done = await waitFor(() => browser.snapshot().downloads.length > before && ['completed', 'interrupted', 'cancelled'].includes(browser.snapshot().downloads[0]?.state ?? ''), 60_000)
      if (!done) return { ok: false, state: 'unreadable', detail: 'the download did not end in 60 s' }
      const saved = browser.snapshot().downloads[0]!
      return parallelVerdict({ ranges, mostOpen, intact: saved.state === 'completed' && readFileSync(saved.path).equals(BIG) }, false)
    })
  } finally {
    for (const id of opened.splice(0)) browser.dispatch({ type: 'tab/close', id })
    browser.dispatch({ type: 'settings/update', patch: { profiles: profilesBefore } })
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    rmSync(folder, { recursive: true, force: true })
  }
}

/** `LUCIUM_SMOKE_ONLY=engine-facts`: these checks, and one line with everything they found. */
export async function runEngineFactsSmoke(ctx: SmokeContext): Promise<number> {
  const checks: CheckRecord[] = []
  const facts: EngineFacts = {}
  try {
    await smokeEngineFacts(ctx, recorderOf(checks), facts)
  } catch (error) {
    noteCheck(checks, 'smokeEngineFacts ran to the end', false, String((error as Error)?.stack ?? error))
  }
  reportFact('engineFacts', facts)
  console.log(`LUCIUM_SMOKE_ENGINE_FACTS ${JSON.stringify(facts)}`)
  return checks.some((c) => !c.ok) ? 1 : 0
}
