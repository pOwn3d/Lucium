// Engine checks for the sheet of recent files on a file field, in a real Electron over HTTP: the unit tests play the preload's world and the
// protocol, so only this suite sees that the preload holds the click, that the main process reaches its world with a gesture, that Electron's
// debugger gives the field a file the page reads, and that the system's chooser is reached again afterwards. The chooser is intercepted:
// none is shown. Run alone with `LUCIUM_SMOKE_ONLY=file-offer`.

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webContents as allWebContents, type WebContents } from 'electron'
import { OFFER_ARM_MS } from '@shared/file-offer'
import { forgetRecentFiles, rememberCapture } from './shell/recent-files'
import type { SmokeContext } from './smoke'
import { noteCheck, recorderOf, waiterOf } from './smoke-kit'

type Check = (name: string, ok: boolean, detail?: string) => void

const waitFor = waiterOf(10_000, 60)

const PAGE = `<!doctype html><meta charset="utf-8"><title>Upload</title><body style="margin:0">
<input id="f" type="file" style="width:400px;height:200px">
<script>window.seen=[];const f=document.getElementById('f');
f.onchange=async(e)=>seen.push({trusted:e.isTrusted,name:f.files[0].name,value:f.value,text:await f.files[0].text()})</script>`

export async function smokeFileOffer(ctx: SmokeContext, check: Check): Promise<void> {
  const { browser, store, win } = ctx
  const server = createServer((_req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.end(PAGE)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
  const folder = mkdtempSync(join(tmpdir(), 'lucium-smoke-offer-'))
  const file = join(folder, 'offered.txt')
  writeFileSync(file, 'the chosen file')

  const previousSpace = store.get().activeSpaceId
  const offerBefore = store.get().settings.offerRecentFiles
  const realFocused = win.isFocused
  // A runner's window is not always the one in front.
  win.isFocused = () => true
  let wc: WebContents | undefined
  try {
    browser.dispatch({ type: 'settings/update', patch: { offerRecentFiles: true } })
    rememberCapture(file)
    browser.dispatch({ type: 'space/create', name: 'Upload', emoji: '📎', hue: 40 })
    browser.dispatch({ type: 'tab/open', url, spaceId: store.get().activeSpaceId })
    const wcOf = () => allWebContents.getAllWebContents().find((w) => w.getURL() === url && !w.isDestroyed())
    await waitFor(() => wcOf() !== undefined && !wcOf()!.isLoading())
    wc = wcOf()!
    // A real click: the sheet answers only one the person made.
    const click = () => {
      wc!.sendInputEvent({ type: 'mouseDown', x: 20, y: 20, button: 'left', clickCount: 1 })
      wc!.sendInputEvent({ type: 'mouseUp', x: 20, y: 20, button: 'left', clickCount: 1 })
    }
    const sheet = () => {
      const shown = browser.currentOverlay()
      return shown?.panel === 'fileoffer' ? shown : null
    }

    click()
    await waitFor(() => sheet() !== null)
    check('file-offer: a click on a file field opens the sheet with the recent file', sheet()?.rows[0]?.name === 'offered.txt', JSON.stringify(sheet()?.rows))
    await new Promise((resolve) => setTimeout(resolve, OFFER_ARM_MS))
    browser.fileOffers().answer({ id: sheet()!.id, action: 'attach', keys: [0] })
    await waitFor(async () => ((await wc!.executeJavaScript('seen.length')) as number) > 0)
    const [got] = (await wc.executeJavaScript('seen')) as Array<{ trusted: boolean; name: string; value: string; text: string }>
    check('file-offer: the page gets the chosen file and its content, by a trusted event', got?.name === 'offered.txt' && got.text === 'the chosen file' && got.trusted, JSON.stringify(got))
    check('file-offer: the page sees no path of the disk', got?.value === 'C:\\fakepath\\offered.txt', got?.value)
    check('file-offer: no debugger session is left on the page', !wc.debugger.isAttached())

    click()
    await waitFor(() => sheet() !== null)
    // Intercepted here so that the system's chooser is not shown: it is enough to see that it would open.
    let opened = 0
    wc.debugger.on('message', (_event, method) => void (method === 'Page.fileChooserOpened' && opened++))
    wc.debugger.attach('1.3')
    await wc.debugger.sendCommand('Page.enable')
    await wc.debugger.sendCommand('Page.setInterceptFileChooserDialog', { enabled: true })
    await new Promise((resolve) => setTimeout(resolve, OFFER_ARM_MS))
    browser.fileOffers().answer({ id: sheet()!.id, action: 'browse' })
    check('file-offer: « Choisir un autre fichier… » opens the chooser of the field', await waitFor(() => opened === 1, 3000), `${opened} chooser(s)`)
    wc.debugger.detach()
  } finally {
    win.isFocused = realFocused
    if (wc && !wc.isDestroyed() && wc.debugger.isAttached()) wc.debugger.detach()
    forgetRecentFiles()
    browser.dispatch({ type: 'settings/update', patch: { offerRecentFiles: offerBefore } })
    browser.dispatch({ type: 'space/select', id: previousSpace })
    server.close()
    rmSync(folder, { recursive: true, force: true })
  }
}

export async function runFileOfferSmoke(ctx: SmokeContext): Promise<number> {
  const checks: Array<{ name: string; ok: boolean; detail?: string }> = []
  try {
    await smokeFileOffer(ctx, recorderOf(checks))
  } catch (error) {
    noteCheck(checks, 'smokeFileOffer ran to the end', false, String((error as Error)?.stack ?? error))
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`LUCIUM_SMOKE_FILE_OFFER ${JSON.stringify({ checks, failed: failed.length }, null, 2)}`)
  return failed.length === 0 ? 0 : 1
}
