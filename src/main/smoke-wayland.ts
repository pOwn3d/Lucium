// What Lucium does differently on Linux under Wayland, looked at inside a real Electron that draws on a Wayland compositor: the caution under a
// system-wide shortcut (Settings window), the mini window of a call that cannot stay above the others, and the picker of a screen share. Run by
// .github/workflows/linux-wayland.yml, under a headless weston: `LUCIUM_SMOKE_ONLY=wayland`. Anywhere else it fails, it never passes by skipping.
//
// The picker is the one decision read from its rule with the environment of this process: opening the menu would ask the portal of the desktop,
// which a headless compositor does not have.

import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { app, BrowserWindow, webContents as allWebContents } from 'electron'
import { sharePickerKind } from '@shared/display-media'
import { t } from '@shared/i18n'
import type { SmokeContext } from './smoke'
import type { CallWindow } from './shell/call-window'
import { noteCheck, waiterOf, type CheckRecord } from './smoke-kit'

type Check = (name: string, ok: boolean, detail?: string) => void

const waitFor = waiterOf(8000, 60)

async function smokeWayland({ browser, store, engine, win }: SmokeContext, check: Check): Promise<void> {
  const session = process.env['XDG_SESSION_TYPE']
  const ozone = app.commandLine.getSwitchValue('ozone-platform')
  // With no X server to fall back on, a window that draws is drawn through Wayland.
  const wayland = process.platform === 'linux' && session === 'wayland' && !!process.env['WAYLAND_DISPLAY'] && !process.env['DISPLAY'] && ozone === 'wayland'
  check('the application runs in a Wayland session, on Wayland, with no X server', wayland, `platform=${process.platform} XDG_SESSION_TYPE=${session} WAYLAND_DISPLAY=${process.env['WAYLAND_DISPLAY']} DISPLAY=${process.env['DISPLAY']} ozone=${ozone}`)
  if (!wayland) return

  const picker = sharePickerKind(process.platform, session)
  check('screen share: the picker is the menu of the system', picker === 'menu', `picker=${picker}`)
  check('system-wide shortcuts: the interface is told they may have no effect', browser.snapshot().globalShortcutUncertain === true, String(browser.snapshot().globalShortcutUncertain))

  win.showInactive()
  browser.openOverlay({ panel: 'settings', pane: 'keyboard' })
  const settings = () => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Réglages')
  const label = t('settings.raccourci-de-la-mini-fenetre-dans-toutes-les-applications')
  const caution = t('settings.shortcut-wayland')
  const row = `[...document.querySelectorAll('.pref-row')].find((r) => r.textContent.includes(${JSON.stringify(label)}))`
  const ask = async (script: string): Promise<boolean> => (await settings()?.webContents.executeJavaScript(script).catch(() => false)) === true
  check('the Settings window shows the row of the shortcut of the mini window', await waitFor(() => ask(`!!(${row})`)))
  // The help of the row is folded behind its « i », in a hidden block that textContent reads too: only what the popover draws counts.
  await ask(`(${row})?.querySelector('.pref-learn')?.click(); true`)
  check('system-wide shortcuts: the caution is read in the help of the row', await waitFor(() => ask(`!!document.querySelector('.pref-learn-body')?.innerText.includes(${JSON.stringify(caution)})`)), `littleShortcutTaken=${browser.snapshot().littleShortcutTaken}`)
  settings()?.close()

  const server = createServer((_req, res) => {
    res.setHeader('content-type', 'text/html')
    res.end('<!doctype html><meta charset="utf-8"><title>Call</title><p>Call</p>')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const inside = browser as unknown as { callWindow: CallWindow | null; pages: Map<string, { noteCapture(): void }> }
  try {
    const url = `http://localhost:${(server.address() as AddressInfo).port}/call`
    browser.dispatch({ type: 'tab/open', url })
    const id = store.get().tabs.at(-1)!.id
    const contents = () => {
      const number = engine.tabNumberOf(id)
      return number === undefined ? undefined : allWebContents.fromId(number)
    }
    // Loaded before the capture is noted: the navigation that ends the load forgets the capture and gives the page back from the mini window.
    check('the page of the call is loaded', await waitFor(() => inside.pages.has(id) && contents()?.isLoading() === false && contents()?.getURL() === url), `${contents()?.getURL()}`)
    inside.pages.get(id)!.noteCapture()
    check('the mini window of the call opens', browser.openCall(id))
    const onTop = () => browser.snapshot().runtime.tabs[id]?.callOut?.onTop
    check('mini window: it is not said to stay above the others', await waitFor(() => onTop() === false), `onTop=${onTop()}`)
    const behind = t('call-window.derriere')
    check('...and the tab says it can go behind other windows', await waitFor(async () => (await win.webContents.executeJavaScript(`document.body.textContent.includes(${JSON.stringify(behind)})`)) === true))
    check('...and the mini window is still open at the end', browser.snapshot().runtime.tabs[id]?.callOut !== undefined)
  } finally {
    inside.callWindow?.release()
    server.close()
  }
}

export async function runWaylandSmoke(ctx: SmokeContext): Promise<number> {
  const checks: CheckRecord[] = []
  try {
    await smokeWayland(ctx, (name, ok, detail) => noteCheck(checks, name, ok, detail))
  } catch (error) {
    noteCheck(checks, 'smokeWayland ran to the end', false, String((error as Error).stack ?? error))
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`LUCIUM_SMOKE_WAYLAND ${JSON.stringify({ checks, failed: failed.length }, null, 2)}`)
  return failed.length === 0 ? 0 : 1
}
