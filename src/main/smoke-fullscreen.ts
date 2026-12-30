// Engine checks for the notice over a page in HTML full screen (shell/fullscreen-notice.ts), run inside a real Electron: a local page takes the
// window with `requestFullscreen()`, and the notice must be above it, at the top of the window, name the site and Escape, leave the keyboard to the
// page, go after its time, come again when the page takes the window again, and go at once when the page leaves full screen. Escape itself must
// leave full screen (the lock of the keyboard is refused to pages): the notice says so.
// `LUCIUM_SMOKE_ONLY=fullscreen`: only these checks, with their own report.

import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { dialog, Menu, type WebContents } from 'electron'
import { FULLSCREEN_NOTICE_MS, fullscreenNoticeLines } from '@shared/fullscreen-notice'
import { t } from '@shared/i18n'
import type { SmokeContext } from './smoke'
import { answerWithin, noteCheck, recorderOf, sleep, waiterOf } from './smoke-kit'

type Check = (name: string, ok: boolean, detail?: string) => void

const waitFor = waiterOf(10_000, 80)

/** The longest the page is given to leave full screen: `exitFullscreen()` settles in well under a second where the window follows. */
const LEAVE_WITHIN_MS = 8000
/**
 * The longest the notice is waited for. Its page has a process of its own to start, and its time runs from the moment it is drawn
 * (shell/fullscreen-notice.ts): a loaded machine draws it late, never not at all.
 */
const NOTICE_WITHIN_MS = 10_000
/** What `leave` answers when the page did not settle in time (the checks that follow say what was seen). */
const NO_ANSWER = 'exitFullscreen() did not settle in time'

const PAGE = `<!doctype html><title>fullscreen</title><body style="margin:0;background:#123"><div id="stage" style="width:100%;height:100vh">stage</div></body>`

export async function smokeFullscreen({ browser, store, win }: SmokeContext, check: Check): Promise<void> {
  const server = createServer((_req, res) => {
    res.setHeader('content-type', 'text/html')
    res.setHeader('cache-control', 'no-store')
    res.setHeader('connection', 'close')
    res.end(PAGE)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const host = `127.0.0.1:${(server.address() as AddressInfo).port}`
  const wcOf = (id: string) => (browser.pageFor(id) as unknown as { webContents: WebContents } | undefined)?.webContents
  let tabId: string | null = null

  const pageInFullScreen = async (wc: WebContents): Promise<boolean> => (await wc.executeJavaScript('document.fullscreenElement !== null')) === true
  const enter = async (wc: WebContents): Promise<unknown> => wc.executeJavaScript(`document.documentElement.requestFullscreen().then(() => true, (error) => String(error))`, true)
  // The wait has a limit: on a window that does not leave full screen, the promise of exitFullscreen() is never settled, and a suite that waits for it
  // holds the run until its own time limit (ten minutes on a GitHub runner) with the checks after it never made.
  const leave = async (wc: WebContents): Promise<unknown> => {
    const answer = await answerWithin(wc.executeJavaScript(`document.fullscreenElement ? document.exitFullscreen().then(() => true, (error) => String(error)) : true`), LEAVE_WITHIN_MS)
    return answer.answered ? answer.value : NO_ANSWER
  }
  const noticeText = async (): Promise<string> => {
    const view = browser.fullscreenNoticeForTest()
    return view ? String(await view.webContents.executeJavaScript('document.body.innerText')) : ''
  }

  /**
   * macOS takes no window that carries a sheet into full screen, and says nothing. Run 52606644079: the question of the second download of a site had stayed on the
   * window since an earlier suite; the page was told it was in full screen, the window was not, and neither Escape nor `exitFullscreen()` brought the page back.
   */
  const boxOnWindow = async (page: WebContents): Promise<void> => {
    const from = Date.now()
    const seen: string[] = []
    const note = (what: string): void => void seen.push(`${Date.now() - from} ms ${what}`)
    const state = async (what: string): Promise<void> => note(`${what}: window ${win.isFullScreen()}, page ${await pageInFullScreen(page)}`)
    const listeners = { 'sheet-begin': () => note('sheet-begin'), 'sheet-end': () => note('sheet-end'), 'enter-full-screen': () => note('enter-full-screen'), 'leave-full-screen': () => note('leave-full-screen') }
    for (const [name, listener] of Object.entries(listeners)) win.on(name as 'sheet-begin', listener)
    const openBox = (): (() => Promise<unknown>) => {
      const closing = new AbortController()
      const closed = dialog.showMessageBox(win, { message: 'fullscreen', buttons: ['OK'], signal: closing.signal })
      return () => (closing.abort(), closed)
    }
    try {
      const closeBox = openBox()
      await sleep(1000)
      const asked = answerWithin(enter(page), 12_000)
      await sleep(1500)
      const early = (await pageInFullScreen(page)) && !win.isFullScreen()
      await state('asked under a box')
      await closeBox()
      const both = await waitFor(async () => win.isFullScreen() && (await pageInFullScreen(page)), 5000)
      await state('box closed')
      check('fullscreen: under a box of the system the page is not told it has the window while the window stays as it is', !early, seen.join(' | '))
      check('fullscreen: once the box is closed, the page and the window are in full screen together', both, `${JSON.stringify(await asked)} ${seen.join(' | ')}`)
      if (!both) {
        // The command of the system, which does not go through the request that was lost.
        Menu.sendActionToFirstResponder('toggleFullScreen:')
        await sleep(4000)
        await state('after the command of the system')
      }
      if (win.isFullScreen() && (await pageInFullScreen(page))) {
        const closeSecond = openBox()
        await sleep(1000)
        note(`leaving under a box: ${String(await leave(page))}`)
        await state('left under a box')
        await closeSecond()
        await sleep(3000)
        await state('second box closed')
        if (win.isFullScreen()) Menu.sendActionToFirstResponder('toggleFullScreen:')
        await sleep(3000)
        await state('at the end')
      }
      console.log(`[smoke fullscreen] a box on the window: ${seen.join(' | ')}`)
    } finally {
      for (const [name, listener] of Object.entries(listeners)) win.removeListener(name as 'sheet-begin', listener)
    }
  }

  try {
    browser.dispatch({ type: 'tab/open', url: `http://${host}/` })
    const tab = store.get().tabs.at(-1)!
    tabId = tab.id
    await waitFor(() => browser.snapshot().runtime.tabs[tab.id]?.loading === false && wcOf(tab.id)?.getURL().startsWith(`http://${host}`) === true)
    const wc = wcOf(tab.id)
    if (!wc) return check('fullscreen: the page of the test opened', false, JSON.stringify(store.get().tabs.map((item) => item.url)))

    // ---- a page takes the window: the notice is over it ----
    const entered = await enter(wc)
    check('fullscreen: the page takes the window in full screen after a gesture', entered === true && (await waitFor(() => pageInFullScreen(wc))), String(entered))
    check('fullscreen: a notice is drawn when a page takes the window', await waitFor(() => browser.fullscreenNoticeForTest() !== null, NOTICE_WITHIN_MS))
    const drawnAt = Date.now()
    const view = browser.fullscreenNoticeForTest()
    if (view) {
      // The page of the notice, kept: once it is closed the view no longer gives it (`view.webContents` is undefined), and its end is read on it.
      const noticePage = view.webContents
      const children = win.contentView.children
      check('fullscreen: the notice is above every view of the window, the page in full screen included', children.at(-1) === view, `${children.indexOf(view)} of ${children.length}`)
      // Read first: the notice lasts a few seconds, and the animation of macOS into full screen takes about one of them.
      const text = await noticeText()
      const lines = fullscreenNoticeLines(`http://${host}/`)
      check('fullscreen: the notice names the site that took the window', text.includes(t('fullscreen-notice.site-en-plein-ecran', { host })), text)
      check('fullscreen: the notice says that Escape leaves full screen', text.includes(lines.exit) && lines.exit.includes(t('peek.touche-echap')), text)
      check('fullscreen: the notice leaves the keyboard to the page', !view.webContents.isFocused(), `page focused: ${wc.isFocused()}`)
      // The window grows to the screen while macOS animates it into full screen: the layout follows each resize, and the place is judged on the window
      // as it is when it is looked at.
      const placed = (): boolean => {
        const content = win.getContentBounds()
        const bounds = view.getBounds()
        return Math.abs(bounds.x + bounds.width / 2 - content.width / 2) <= 2 && bounds.y >= 0 && bounds.y < 40 && bounds.width <= content.width && bounds.height < 160
      }
      const inFullScreen = await waitFor(() => win.isFullScreen() && placed(), 3000)
      check('fullscreen: the notice sits centred at the top of the window, inside it, once the window is in full screen', inFullScreen, JSON.stringify({ bounds: view.getBounds(), content: win.getContentBounds(), fullScreen: win.isFullScreen() }))
      // ---- it goes by itself ----
      const left = Math.max(0, drawnAt + FULLSCREEN_NOTICE_MS - Date.now())
      check('fullscreen: the notice is still there before its time is over', left < 300 || browser.fullscreenNoticeForTest() === view, `${left} ms left`)
      // The page of the notice is closed after its view is taken away, not in the same turn: both are waited for, as for the second notice below.
      const gone = await waitFor(() => browser.fullscreenNoticeForTest() === null && !win.contentView.children.includes(view) && noticePage.isDestroyed(), left + 3000)
      check('fullscreen: the notice goes by itself after its time, its page closed with it', gone, JSON.stringify({ shown: browser.fullscreenNoticeForTest() !== null, onWindow: win.contentView.children.includes(view), pageClosed: noticePage.isDestroyed() }))
      check('fullscreen: the page stays in full screen when the notice goes', await pageInFullScreen(wc))
    }

    // ---- Escape leaves full screen ----
    wc.focus()
    wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' })
    check('fullscreen: Escape leaves full screen, as the notice says', await waitFor(async () => !(await pageInFullScreen(wc)), 5000))
    if (await pageInFullScreen(wc)) await leave(wc)
    await waitFor(() => !win.isFullScreen(), 5000)

    // ---- taken again: announced again, and gone at once when the page leaves ----
    const again = await enter(wc)
    check('fullscreen: a page that takes the window again is announced again', again === true && (await waitFor(() => browser.fullscreenNoticeForTest() !== null, NOTICE_WITHIN_MS)), String(again))
    const secondPage = browser.fullscreenNoticeForTest()?.webContents
    // The window is still moving into full screen (macOS animates it for about a second, longer on a slow machine). A page that asks to leave in the middle of that
    // gets no answer from exitFullscreen(): measured on a runner, 437 ms after the page took the window, the window came into full screen a second later and left
    // again, and the promise never settled. A person looks at the page first: leave once the window is there.
    const there = await waitFor(() => win.isFullScreen(), 5000)
    const noticeStill = browser.fullscreenNoticeForTest() !== null
    const leaving = await leave(wc)
    check('fullscreen: the notice goes at once with the full screen, before its time', await waitFor(() => browser.fullscreenNoticeForTest() === null && (secondPage === undefined || secondPage.isDestroyed()), 3000), `window in full screen: ${there}, notice still there when leaving: ${noticeStill}, leaving: ${String(leaving)}`)

    // ---- a box of the system on the window (a question, a save box: a sheet on macOS) ----
    await waitFor(() => !win.isFullScreen(), 5000)
    if (process.platform === 'darwin') await boxOnWindow(wc)
  } finally {
    // The next suites start from a window that is not in full screen.
    const wc = tabId !== null ? wcOf(tabId) : undefined
    if (wc && !wc.isDestroyed()) await leave(wc).catch((error: unknown) => console.warn('[smoke fullscreen] the page could not be asked to leave full screen:', error))
    if (!(await waitFor(() => !win.isFullScreen(), 5000))) {
      // The page did not bring the window back (see `leave`): the window is put back by hand, so that the suites after this one find it as they expect.
      console.warn('[smoke fullscreen] the window is still in full screen: leaving it by hand')
      win.setFullScreen(false)
      await waitFor(() => !win.isFullScreen(), 5000)
    }
    if (tabId !== null) browser.dispatch({ type: 'tab/close', id: tabId })
    server.close()
    server.closeAllConnections()
  }
}

/** `LUCIUM_SMOKE_ONLY=fullscreen`: only these checks, with their own report. */
export async function runFullscreenSmoke(ctx: SmokeContext): Promise<number> {
  const checks: Array<{ name: string; ok: boolean; detail?: string }> = []
  try {
    await smokeFullscreen(ctx, recorderOf(checks))
  } catch (error) {
    noteCheck(checks, 'smokeFullscreen ran to the end', false, String((error as Error)?.stack ?? error))
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`LUCIUM_SMOKE_FULLSCREEN ${JSON.stringify({ checks, failed: failed.length }, null, 2)}`)
  return failed.length === 0 ? 0 : 1
}
