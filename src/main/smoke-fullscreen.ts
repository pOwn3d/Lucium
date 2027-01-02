// Engine checks for the notice over a page in HTML full screen (shell/fullscreen-notice.ts), run inside a real Electron: a local page takes the
// window with `requestFullscreen()`, and the notice must be above it, at the top of the window, name the site and Escape, leave the keyboard to the
// page, go after its time, come again when the page takes the window again, and go at once when the page leaves full screen. Escape itself must
// leave full screen (the lock of the keyboard is refused to pages): the notice says so.
// `LUCIUM_SMOKE_ONLY=fullscreen`: only these checks, with their own report.

import type { EventEmitter } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { dialog, type WebContents } from 'electron'
import { FULLSCREEN_NOTICE_MS, fullscreenNoticeLines } from '@shared/fullscreen-notice'
import { t } from '@shared/i18n'
import { hasSheet } from './engine/window-sheets'
import type { SmokeContext } from './smoke'
import { answerWithin, noteCheck, recorderOf, waiterOf } from './smoke-kit'

type Check = (name: string, ok: boolean, detail?: string) => void

const waitFor = waiterOf(10_000, 80)
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** The longest the page is given to leave full screen: `exitFullscreen()` settles in well under a second where the window follows. */
const LEAVE_WITHIN_MS = 8000
/**
 * The longest the notice is waited for. Its page has a process of its own to start, and its time runs from the moment it is drawn
 * (shell/fullscreen-notice.ts): a loaded machine draws it late, never not at all.
 */
const NOTICE_WITHIN_MS = 10_000
/** How long the box stays after the page left: closed at once, macOS still took the exit, with or without the shell (run 53262976274). */
const BOX_STAYS_MS = 4000
/** When the page leaves, counted from its entry, while the window is still on its way: asked at once, it was often told it left without the shell. */
const LEAVE_WHILE_ENTERING_MS = 400
/** The longest the page is given to take the window. */
const ENTER_WITHIN_MS = 15_000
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
  // Bounded too: the page is not answered while a box of the system hangs on the window, and one that an earlier suite left there would hold this one.
  const enter = async (wc: WebContents): Promise<unknown> => {
    const answer = await answerWithin(wc.executeJavaScript(`document.documentElement.requestFullscreen().then(() => true, (error) => String(error))`, true), ENTER_WITHIN_MS)
    return answer.answered ? answer.value : `requestFullscreen() did not settle in time${hasSheet(win) ? ': a box of the system hangs on the window' : ''}`
  }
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
   * macOS takes no window that carries a sheet into full screen, and says nothing (engine/window-sheets.ts). Run 52606644079: the question of the second download of
   * a site had stayed on the window since an earlier suite; the page was told it was in full screen, the window was not, and nothing brought the page back.
   */
  const askedUnderBox = async (page: WebContents): Promise<void> => {
    const closing = new AbortController()
    const closed = dialog.showMessageBox(win, { message: 'fullscreen', buttons: ['OK'], signal: closing.signal })
    const state = async (): Promise<{ window: boolean; page: boolean; box: boolean }> => ({ window: win.isFullScreen(), page: await pageInFullScreen(page), box: hasSheet(win) })
    try {
      const there = await waitFor(() => hasSheet(win), 5000)
      const asked = enter(page)
      // A request that does not wait is answered well within this time: the page then says it is in full screen, under the box.
      const early = await waitFor(async () => win.isFullScreen() || (await pageInFullScreen(page)), 1500)
      check('fullscreen: a page that asks while a box of the system hangs on the window waits for it', there && hasSheet(win) && !early, JSON.stringify(await state()))
      closing.abort()
      await closed
      const together = await waitFor(async () => win.isFullScreen() && (await pageInFullScreen(page)))
      check('fullscreen: once the box is closed, the page and the window are in full screen together', together, `${JSON.stringify(await state())}, the page was answered: ${String(await asked)}`)
    } finally {
      closing.abort()
    }
  }

  const out = async (page: WebContents): Promise<boolean> => !win.isFullScreen() && !(await pageInFullScreen(page))

  /** Resolves when the window next says `event`: the end of an animation of macOS, which `isFullScreen()` does not wait for. */
  const windowSays = (event: 'enter-full-screen' | 'leave-full-screen'): Promise<void> => new Promise((resolve) => (win as unknown as EventEmitter).once(event, () => resolve()))

  /**
   * Brings the window back for the next scenario, and waits for the end of the exit: the window says it is out of full screen as soon as macOS starts it,
   * and a page that asks during it can be lost, with the window left stuck for the scenarios after (run 53259764098).
   */
  const windowBack = async (page: WebContents): Promise<void> => {
    const gone = win.isFullScreen() ? windowSays('leave-full-screen') : Promise.resolve()
    await leave(page)
    const back = (await answerWithin(gone, 10_000)).answered
    if (!back) check('fullscreen: the window is back before the next page asks', false, JSON.stringify({ window: win.isFullScreen() }))
  }

  /** A page that leaves while macOS still animates the window into full screen: Electron tells it it is still in it, and the shell sizes it again once the window is out. */
  const leftWhileEntering = async (page: WebContents): Promise<void> => {
    const entered = await enter(page)
    await pause(LEAVE_WHILE_ENTERING_MS)
    const early = !win.isFullScreen()
    const left = await leave(page)
    check('fullscreen: a page that leaves while the window is still moving into full screen is told it left', entered === true && left === true && (await waitFor(() => out(page))), JSON.stringify({ entered, beforeTheWindowWasThere: early, left, window: win.isFullScreen() }))
  }

  /** A page that leaves while a box of the system hangs on the window: macOS drops the exit, and the shell sends the command of the system once the box is gone. */
  const leftUnderBox = async (page: WebContents): Promise<void> => {
    const arrived = windowSays('enter-full-screen')
    const entered = await enter(page)
    // The box is put on a window that is in full screen, not on one still on its way.
    const there = (await answerWithin(arrived, 10_000)).answered
    const closing = new AbortController()
    const closed = dialog.showMessageBox(win, { message: 'fullscreen', buttons: ['OK'], signal: closing.signal })
    try {
      await waitFor(() => hasSheet(win), 5000)
      const left = await leave(page)
      await pause(BOX_STAYS_MS)
      closing.abort()
      await closed
      check('fullscreen: a window whose page left under a box of the system leaves full screen once the box is closed', entered === true && there && (await waitFor(() => out(page))), JSON.stringify({ entered, there, left, window: win.isFullScreen() }))
    } finally {
      closing.abort()
    }
  }

  /**
   * A box that comes before macOS has started to move the window drops the entry: the page is told it is in full screen in a window that is not, and the
   * shell sends the command of the system once the box is gone. The box is asked for as the page is told, and does not always come first: the scenario is
   * played until it did, and says so.
   */
  const boxedAsItEnters = async (askOut: boolean): Promise<void> => {
    let hit = false
    for (let turn = 1; turn <= 5 && !hit; turn++) {
      const page = await openPage()
      if (!page) break
      const closing = new AbortController()
      let closed: Promise<unknown> = Promise.resolve()
      const sheet = (): void => void (hit = !win.isFullScreen())
      ;(win as unknown as EventEmitter).once('sheet-begin', sheet)
      page.once('enter-html-full-screen', () => (closed = dialog.showMessageBox(win, { message: 'fullscreen', buttons: ['OK'], signal: closing.signal })))
      try {
        const entered = await enter(page)
        await waitFor(() => hasSheet(win), 5000)
        await pause(BOX_STAYS_MS)
        // Asked under the box: on a dropped entry it is not answered before the window has moved.
        const left = askOut ? leave(page) : null
        closing.abort()
        await closed
        const agreed = await waitFor(async () => (askOut ? await out(page) : win.isFullScreen() && (await pageInFullScreen(page))))
        const answered = left ? await left : await leave(page)
        const back = await waitFor(() => out(page))
        const name = `fullscreen: a box that comes as the page enters, ${askOut ? 'left under it' : 'kept'}: the page and the window agree once it is closed, and the page can leave`
        if (hit || turn === 5 || !(entered === true && agreed && answered === true && back)) check(name, entered === true && agreed && answered === true && back, JSON.stringify({ turn, beforeTheWindowMoved: hit, entered, agreed, answered, window: win.isFullScreen() }))
        console.log(`[smoke fullscreen] box as the page enters (left under it: ${askOut}), turn ${turn}: the window had not moved yet: ${hit}`)
      } finally {
        closing.abort()
        ;(win as unknown as EventEmitter).removeListener('sheet-begin', sheet)
      }
      await windowBack(page)
    }
  }

  /** Opens the page of the test in a new tab, in place of the one before. */
  const openPage = async (): Promise<WebContents | undefined> => {
    if (tabId !== null) browser.dispatch({ type: 'tab/close', id: tabId })
    browser.dispatch({ type: 'tab/open', url: `http://${host}/` })
    const { id } = store.get().tabs.at(-1)!
    tabId = id
    await waitFor(() => browser.snapshot().runtime.tabs[id]?.loading === false && wcOf(id)?.getURL().startsWith(`http://${host}`) === true)
    return wcOf(id)
  }

  try {
    const wc = await openPage()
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
    if (process.platform === 'darwin') {
      // A page of its own for each: none starts from what the one before left.
      for (const scenario of [askedUnderBox, leftWhileEntering, leftUnderBox]) {
        const fresh = await openPage()
        if (!fresh) {
          check('fullscreen: the page of the box opened', false, JSON.stringify(store.get().tabs.map((item) => item.url)))
          continue
        }
        await scenario(fresh)
        await windowBack(fresh)
      }
      for (const askOut of [false, true]) await boxedAsItEnters(askOut)
    }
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
