// Engine checks of the call mini window (shell/call-window.ts, shared/call-window.ts), run inside a real Electron: the whole page of a tab goes to the
// small window without loading again, its own buttons answer a real click, ⌘W on it closes the window and not the tab, « Revenir à l'onglet » brings it
// back, a navigation ends it. A server of its own on localhost. No camera and no screen is asked for: the page is marked as the permission handler and
// the share picker mark it (`noteCapture`, `noteScreenShare`). `LUCIUM_SMOKE_ONLY=callwindow` runs it; `LUCIUM_CALLWINDOW_SHOTS=<folder>` also writes
// pictures of the band and of the page there.

import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { webContents as allWebContents, type WebContents } from 'electron'
import { PROMPT_CANCELLED } from '@shared/page-dialog'
import type { SmokeContext } from './smoke'
import type { CallWindow } from './shell/call-window'
import { noteCheck, waiterOf, type CheckRecord, primaryModifier } from './smoke-kit'

type Check = (name: string, ok: boolean, detail?: string) => void

const waitFor = waiterOf(8000, 60)

const CALL_PAGE = `<!doctype html><meta charset="utf-8"><title>Weekly sync</title>
<style>body{margin:0;font:14px sans-serif;background:#222;color:#eee;display:flex;flex-direction:column;height:100vh}
.tiles{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px}.tiles div{background:#456;display:grid;place-items:center}
.ctl{display:flex;gap:8px;justify-content:center;padding:6px}button{height:32px;min-width:90px}</style>
<div class="tiles"><div>Alice</div><div>Bob</div><div>Carol</div><div>You</div></div>
<div class="ctl"><button id="mic">Mic</button><button>Camera</button><button>Leave</button><button id="full">Full</button></div>
<script>window.__call = { born: Math.random(), clicks: 0, full: [], keys: [] }
document.getElementById('mic').addEventListener('click', () => { window.__call.clicks++ })
document.getElementById('full').addEventListener('click', () => document.documentElement.requestFullscreen())
// The state read when each change is told: one told after the page already left says false, as the one of the leaving does.
document.addEventListener('fullscreenchange', () => window.__call.full.push(!!document.fullscreenElement))
document.addEventListener('keydown', (event) => window.__call.keys.push(event.key.toLowerCase()))</script>`

async function smokeCallWindow({ browser, store, engine, win }: SmokeContext, check: Check): Promise<void> {
  const server = createServer((_req, res) => {
    res.setHeader('content-type', 'text/html')
    res.end(CALL_PAGE)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://localhost:${(server.address() as AddressInfo).port}`
  const inside = browser as unknown as { callWindow: CallWindow | null; pages: Map<string, { noteCapture(): void; noteScreenShare(): void }> }
  const callWindow = inside.callWindow!
  const contentsOf = (tabId: string): WebContents | undefined => {
    const number = engine.tabNumberOf(tabId)
    return number === undefined ? undefined : (allWebContents.fromId(number) ?? undefined)
  }
  const runtime = (tabId: string) => browser.snapshot().runtime.tabs[tabId]
  const shots = process.env['LUCIUM_CALLWINDOW_SHOTS']
  const shoot = async (name: string, wc: WebContents): Promise<void> => {
    if (!shots) return
    mkdirSync(shots, { recursive: true })
    // Two frames drawn since the last change, and a picture that is not empty.
    await wc.executeJavaScript('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(0))))')
    await waitFor(async () => !(await wc.capturePage()).isEmpty())
    writeFileSync(join(shots, `${name}.png`), (await wc.capturePage()).toPNG())
  }
  const says = (wc: WebContents, selector: string) => wc.executeJavaScript(`!!document.querySelector(${JSON.stringify(selector)})`) as Promise<boolean>
  win.showInactive()
  try {
    browser.dispatch({ type: 'tab/open', url: `${base}/call` })
    const id = store.get().tabs.at(-1)!.id
    await waitFor(() => contentsOf(id) !== undefined && !contentsOf(id)!.isLoading() && contentsOf(id)!.getURL() === `${base}/call`)
    const page = contentsOf(id)!
    const call = () => page.executeJavaScript('window.__call') as Promise<{ born: number; clicks: number; full: boolean[]; keys: string[] }>
    const height = () => page.executeJavaScript('innerHeight') as Promise<number>
    const born = (await call()).born

    check('a tab that was given nothing has no call: its menu offers to move the page only', browser.callChoices().length === 0 && browser.callEntry(id) === 'move-page', String(browser.callEntry(id)))
    inside.pages.get(id)!.noteCapture()
    check('a tab given the camera is offered, in File too', browser.callChoices().map((c) => c.tabId).join() === id && browser.menuFacts().calls?.length === 1, JSON.stringify(browser.callChoices()))

    check('the mini window opens', browser.openCall(id))
    const out = callWindow.window()!
    const band = out.webContents
    check('...visible, above the other windows, at 480 × 360', (await waitFor(() => out.isVisible())) && out.isAlwaysOnTop() && out.getContentBounds().width === 480 && out.getContentBounds().height === 360, JSON.stringify(out.getContentBounds()))
    check('...with the page under the 36 px band', await waitFor(async () => (await height()) === 324), String(await height()))
    check('...the same document, not loaded again', (await call()).born === born)
    check('...and the tab is marked as out', runtime(id)?.callOut !== undefined)
    const bandText = () => band.executeJavaScript(`document.body.innerText + '|' + document.querySelectorAll('button').length`) as Promise<string>
    check('the band is drawn, with its two buttons', await waitFor(async () => (await bandText().catch(() => '')).includes('localhost') && (await bandText()).endsWith('|2')), await bandText())

    const click = async (element: string): Promise<void> => {
      const at = (await page.executeJavaScript(`(() => { const r = document.getElementById('${element}').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)) as { x: number; y: number }
      for (const type of ['mouseMove', 'mouseDown', 'mouseUp'] as const) page.sendInputEvent({ type, ...at, button: 'left', clickCount: 1 })
    }
    await click('mic')
    check('a real click on a button of the site answers in the mini window', await waitFor(async () => (await call()).clicks === 1), JSON.stringify(await call()))
    await shoot('call-window-band', band)
    await shoot('call-window-page', page)

    await click('full')
    check('the full screen button of the site: the page goes in, then is asked out at once', await waitFor(async () => (await call()).full.length === 2 && (await call()).full[1] === false), JSON.stringify((await call()).full))
    check('...and neither window is left in full screen', await waitFor(async () => !win.isFullScreen() && !out.isFullScreen() && (await height()) === 324), `${win.isFullScreen()} ${out.isFullScreen()} ${await height()}`)

    const modifiers: Array<'meta' | 'control'> = [primaryModifier()]
    page.sendInputEvent({ type: 'keyDown', keyCode: 'R', modifiers })
    // The witness: a key sent after it reaches the page.
    page.sendInputEvent({ type: 'keyDown', keyCode: 'A' })
    check('⌘R pressed on the page is kept by the window', (await waitFor(async () => (await call()).keys.includes('a'))) && !(await call()).keys.includes('r') && callWindow.tab() === id, JSON.stringify((await call()).keys))

    inside.pages.get(id)!.noteScreenShare()
    callWindow.shareChanged()
    check('a screen share granted: the band warns', await waitFor(async () => (await bandText()).endsWith('|3')), await bandText())
    check('...and the page moves down, not covered', await waitFor(async () => (await height()) === 280), String(await height()))
    await shoot('call-window-band-warning', band)

    page.sendInputEvent({ type: 'keyDown', keyCode: 'W', modifiers })
    check('⌘W on the page closes the mini window', await waitFor(() => callWindow.tab() === null), String(callWindow.tab()))
    check('...back in its window', await waitFor(async () => (await height()) > 400), String(await height()))
    check('...and leaves the tab, its page and its call as they were', store.get().tabs.some((t) => t.id === id) && contentsOf(id) === page && (await call()).born === born && runtime(id)?.callOut === undefined)
    await shoot('window-after-close', win.webContents)

    browser.openCall(id)
    const again = callWindow.window()!.webContents
    await waitFor(async () => ((await again.executeJavaScript(`document.querySelectorAll('button').length`).catch(() => 0)) as number) >= 2)
    browser.dispatch({ type: 'tab/open', url: `${base}/other` })
    await shoot('window-while-out', win.webContents)
    // The page of the call asks something while its tab is behind another one and its window is out of sight.
    win.hide()
    await page.executeJavaScript(`setTimeout(() => confirm('Still there?'), 0); 0`)
    const panel = () => (browser as unknown as { overlayRequest: { panel: string; request: { id: string } } | null }).overlayRequest
    check('a question of the page shows its tab and its window, then the panel', await waitFor(() => win.isVisible() && browser.isShown(id) && panel()?.panel === 'dialog' && callWindow.tab() === id), `${win.isVisible()} ${browser.isShown(id)} ${panel()?.panel}`)
    if (panel()?.panel === 'dialog') browser.answerDialog(panel()!.request.id, PROMPT_CANCELLED)
    check('chosen in its window, the tab says where its call is', await waitFor(() => says(win.webContents, '.floating-away .call-away-fine')))
    await shoot('window-place-of-the-page', win.webContents)
    // Clicked after the script has answered: the click closes the window that runs it, and a result still on its way is then lost ("Render frame was disposed").
    await again.executeJavaScript(`setTimeout(() => document.querySelector('.cw-back').click(), 0); 0`, true)
    check('« Revenir à l’onglet » closes the mini window and selects the tab', (await waitFor(() => callWindow.tab() === null)) && browser.snapshot().state.tabs.some((t) => t.id === id) && (await call()).born === born)

    browser.openCall(id)
    await waitFor(() => callWindow.tab() === id)
    await page.loadURL(`${base}/left`)
    check('a page that goes to another document is given back', await waitFor(() => callWindow.tab() === null))
    check('...and is no longer offered', browser.callChoices().length === 0)
  } finally {
    callWindow.release()
    server.close()
  }
}

export async function runCallWindowSmoke(ctx: SmokeContext): Promise<number> {
  const checks: CheckRecord[] = []
  try {
    await smokeCallWindow(ctx, (name, ok, detail) => noteCheck(checks, name, ok, detail))
  } catch (error) {
    noteCheck(checks, 'smokeCallWindow ran to the end', false, String((error as Error).stack ?? error))
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`LUCIUM_SMOKE_CALLWINDOW ${JSON.stringify({ checks, failed: failed.length }, null, 2)}`)
  return failed.length === 0 ? 0 : 1
}
