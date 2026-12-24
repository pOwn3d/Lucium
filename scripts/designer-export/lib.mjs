// Drives Lucium from the sources (Playwright's Electron launcher) in the demonstration mode and takes composite pictures of its
// windows with the tools of the system. Made for a throw-away CI runner: it opens windows, sends keys and changes nothing else.

import { execFileSync, spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, realpathSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from '@playwright/test'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const OS = process.platform === 'darwin' ? 'macos' : process.platform === 'win32' ? 'windows' : 'linux'
export const OUT = resolve(process.env.EXPORT_OUT ?? join(ROOT, 'out-designer', OS))
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
export const log = (message) => console.log(`${new Date().toISOString().slice(11, 19)} ${message}`)

/** Rejects when `promise` has not settled after `ms`: a modal box of the system blocks the main process, and nothing answers then. */
export function within(promise, ms, what) {
  let timer
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`timeout ${ms} ms: ${what}`)), ms) })
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer))
}

// ---------- the system: screen pictures and keys ----------

let powershell = null
const WINDOWS_SERVER = `
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type 'using System.Runtime.InteropServices; public class Dpi { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); }'
[void][Dpi]::SetProcessDPIAware()
Add-Type 'using System; using System.Runtime.InteropServices; public class Win { [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t); [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint id); }'
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $p = $line -split '\\|'
    if ($p[0] -eq 'key') { [System.Windows.Forms.SendKeys]::SendWait($p[1]) }
    elseif ($p[0] -eq 'minimize') { (New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep -Milliseconds 800 }
    else {
      # A runner sometimes opens its system settings over everything (a paging file it made): the process that owns them is stopped.
      foreach ($title in 'System Properties', 'Virtual Memory', 'Performance Options') {
        $box = [Win]::FindWindow([NullString]::Value, $title)
        if ($box -eq [IntPtr]::Zero) { continue }
        $owner = [uint32]0; [void][Win]::GetWindowThreadProcessId($box, [ref]$owner)
        $process = Get-Process -Id $owner -ErrorAction SilentlyContinue
        [Console]::Error.WriteLine("system window '$title' of $($process.ProcessName) put away")
        if ($process -and $process.ProcessName -ne 'explorer') { Stop-Process -Id $owner -Force } else { [void][Win]::PostMessage($box, 0x10, [IntPtr]::Zero, [IntPtr]::Zero) }
        Start-Sleep -Milliseconds 800
      }
      $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
      if ([int]$p[3] -gt 0) { $x = [int]$p[1]; $y = [int]$p[2]; $w = [int]$p[3]; $h = [int]$p[4] } else { $x = $b.X; $y = $b.Y; $w = $b.Width; $h = $b.Height }
      $bmp = New-Object System.Drawing.Bitmap $w, $h
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      $g.CopyFromScreen($x, $y, 0, 0, $bmp.Size)
      $bmp.Save($p[5], [System.Drawing.Imaging.ImageFormat]::Png)
      $g.Dispose(); $bmp.Dispose()
    }
    [Console]::Out.WriteLine('ok')
  } catch { [Console]::Out.WriteLine('error ' + $_.Exception.Message) }
}
`

function windowsRequest(line) {
  if (!powershell) {
    const child = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', WINDOWS_SERVER], { stdio: ['pipe', 'pipe', 'inherit'] })
    powershell = { child, waiting: [], buffer: '' }
    child.stdout.on('data', (chunk) => {
      powershell.buffer += chunk
      let end
      while ((end = powershell.buffer.indexOf('\n')) !== -1) {
        const answer = powershell.buffer.slice(0, end).trim()
        powershell.buffer = powershell.buffer.slice(end + 1)
        powershell.waiting.shift()?.(answer)
      }
    })
  }
  return within(new Promise((done, fail) => {
    powershell.waiting.push((answer) => (answer === 'ok' ? done() : fail(new Error(answer))))
    powershell.child.stdin.write(line + '\n')
  }), 30_000, 'powershell')
}

export function stopSystem() {
  powershell?.child.kill()
  powershell = null
}

/** One key on the focused window of the system: the only way out of a modal box or a menu of the system. */
export async function systemEscape() {
  try {
    if (OS === 'macos') execFileSync('osascript', ['-e', 'tell application "System Events" to key code 53'], { timeout: 10_000 })
    else if (OS === 'linux') execFileSync('xdotool', ['key', 'Escape'], { timeout: 10_000 })
    else await windowsRequest('key|{ESC}')
  } catch (error) {
    log(`escape could not be sent: ${error.message.split('\n')[0]}`)
  }
}

/** A picture of the screen (`rect` in pixels, or all of it), or on macOS of one window by its number. */
async function takePicture(file, { rect, windowNumber } = {}) {
  mkdirSync(dirname(file), { recursive: true })
  if (OS === 'macos') {
    // macOS asks « find devices on local networks? » over everything, and the question stays in every picture after: it is put away.
    try {
      execFileSync('killall', ['UserNotificationCenter'], { stdio: 'ignore', timeout: 10_000 })
      await sleep(400)
    } catch (error) {
      // Status 1: no such process, so no question on screen.
      if (error.status !== 1) log(`system question not put away: ${error.message}`)
    }
    const args = windowNumber ? ['-x', '-o', `-l${windowNumber}`, file] : ['-x', ...(rect ? ['-R', `${rect.x},${rect.y},${rect.width},${rect.height}`] : []), file]
    execFileSync('screencapture', args, { timeout: 30_000 })
  } else if (OS === 'linux') {
    execFileSync('import', ['-window', 'root', ...(rect ? ['-crop', `${rect.width}x${rect.height}+${rect.x}+${rect.y}`, '+repage'] : []), file], { timeout: 30_000 })
  } else {
    await windowsRequest(['shot', rect?.x ?? 0, rect?.y ?? 0, rect?.width ?? 0, rect?.height ?? 0, file].join('|'))
  }
  if (!existsSync(file) || statSync(file).size < 1500) throw new Error(`empty picture ${file}`)
}

// ---------- the application ----------

export class Lucium {
  /**
   * The language is written by a first launch and read by the second: changed while it runs, the menu bar Linux draws in the window kept
   * the words of both languages one over the other. French is the language of origin; a runner speaks English.
   */
  static async start({ demo, profile, args, env, language = 'fr' } = {}) {
    const first = await Lucium.launch({ profile, args, env })
    await first.set({ interfaceTranslated: language !== 'fr', language }, 1500)
    await first.stop()
    return Lucium.launch({ demo, profile: first.profile, args, env })
  }

  static async launch({ demo = 'import:done', profile, args = [], env = {} } = {}) {
    const self = new Lucium()
    self.boxes = []
    self.lastWindows = []
    self.profile = profile ?? realpathSync(mkdtempSync(join(tmpdir(), 'lucium-export-')))
    const scale = process.env.EXPORT_SCALE
    // The console of the runner lies on the desktop: it must not show around the application.
    if (OS === 'windows') await windowsRequest('minimize')
    self.app = await within(electron.launch({
      args: ['.', `--user-data-dir=${self.profile}`, `--demo-state=${demo}`, '--mute-audio', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--ignore-certificate-errors-spki-list=none', '--use-fake-device-for-media-stream', ...(scale ? [`--force-device-scale-factor=${scale}`] : []), ...args],
      cwd: ROOT,
      chromiumSandbox: true,
      // Playwright forces the light scheme on the pages otherwise: the dark pictures would be light.
      colorScheme: null,
      env: { ...process.env, LUCIUM_E2E: '1', ...env }
    }), 90_000, 'launch')
    self.app.process().stderr?.on('data', (chunk) => appendFileSync(join(OUT, 'application.log'), chunk))
    self.app.process().stdout?.on('data', (chunk) => {
      appendFileSync(join(OUT, 'application.log'), chunk)
      for (const [, text] of String(chunk).matchAll(/^\[box\] (.*)$/gm)) self.boxes.push(JSON.parse(text))
    })
    let last = 'no window of the interface'
    for (let i = 0; i < 300; i++) {
      const ready = await self.main(({ webContents }) => webContents.getAllWebContents().some((c) => c.getURL().endsWith('/index.html') && !c.isLoading())).catch((error) => { last = error.message; return false })
      if (ready) {
        await sleep(2500)
        // Every box of the system says what it was asked with: a synchronous one holds the main process, so it is told by the output.
        await self.main(({ dialog }) => {
          for (const name of ['showMessageBox', 'showMessageBoxSync', 'showOpenDialog', 'showSaveDialog', 'showErrorBox']) {
            const real = dialog[name].bind(dialog)
            dialog[name] = (...args) => {
              const options = args.find((a) => a && typeof a === 'object' && !a.webContents) ?? {}
              process.stdout.write(`[box] ${JSON.stringify([name, ...args.filter((a) => typeof a === 'string'), options.title, options.message].filter(Boolean).join(' | '))}\n`)
              return real(...args)
            }
          }
        })
        return self
      }
      await sleep(200)
    }
    await self.stop()
    throw new Error(`the application did not come up: ${last}`)
  }

  main(fn, arg, ms = 20_000) {
    return within(this.app.evaluate(fn, arg), ms, 'main process')
  }

  /** Runs `js` in the first page of the interface whose address ends with `name`. */
  page(name, js) {
    return this.main(({ webContents }, { name, js }) => {
      const found = webContents.getAllWebContents().find((c) => !c.isDestroyed() && !/^https?:/.test(c.getURL()) && !c.getURL().endsWith('#float') && c.getURL().split('#')[0].split('?')[0].endsWith('/' + name))
      if (!found) throw new Error('no page ' + name)
      return found.executeJavaScript(js, true)
    }, { name, js })
  }

  ui(js) { return this.page('index.html', js) }
  async snapshot() { return (await this.ui('window.lucium.getSnapshot()')).state }
  async dispatch(action, wait = 250) { await this.ui(`window.lucium.dispatch(${JSON.stringify(action)})`); await sleep(wait) }
  async set(patch, wait = 250) { await this.dispatch({ type: 'settings/update', patch }, wait) }
  async open(request, wait = 1100) { await this.ui(`window.lucium.openOverlay(${JSON.stringify(request)})`); await sleep(wait) }

  /** Draws a panel only the main process may ask for, with made-up data, in the layer a real panel has just shown. */
  async force(request, wait = 1100) {
    await this.open({ panel: 'shortcuts' }, 900)
    await this.main(({ webContents }, request) => {
      const layer = webContents.getAllWebContents().find((c) => !c.isDestroyed() && c.getURL().split('#')[0].split('?')[0].endsWith('/overlay.html'))
      if (!layer) throw new Error('no layer of panels')
      layer.send('lucium:show-overlay', request)
    }, request)
    await sleep(wait)
  }

  /** Clicks an item of the menu bar by its labels. Deferred: a modal box it opens must not hold this call. */
  async menu(path, wait = 1200) {
    await this.main(({ Menu, BrowserWindow }, path) => {
      let items = Menu.getApplicationMenu().items
      let item
      for (const label of path) {
        item = items.find((i) => i.label === label) ?? items.find((i) => i.label.startsWith(label))
        if (!item) throw new Error(`no menu item ${label} among ${items.map((i) => i.label).join(' | ')}`)
        items = item.submenu ? item.submenu.items : []
      }
      if (!item.enabled) throw new Error(`menu item disabled: ${path.join(' › ')}`)
      const window = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/index.html'))
      setTimeout(() => item.click({}, window, window.webContents), 0)
    }, path)
    await sleep(wait)
  }

  /** The windows on screen. While a synchronous box holds the main process, those of the last answer. */
  async windows() {
    try {
      this.lastWindows = await this.listWindows()
    } catch (error) {
      if (this.lastWindows.length === 0) throw error
      log(`windows of the last answer: ${error.message.split('\n')[0]}`)
    }
    return this.lastWindows
  }

  listWindows() {
    return this.main(({ BrowserWindow, screen }) => BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && w.isVisible()).map((w) => ({ id: w.id, media: w.getMediaSourceId(), url: w.webContents.getURL().split('#')[0].split('?')[0].replace(/^.*\//, ''), bounds: w.getBounds(), scale: screen.getDisplayMatching(w.getBounds()).scaleFactor })), undefined, 5000)
  }

  /** Sends input events to the page of the interface or of a site. `match` is a part of its address. */
  input(match, events) {
    return this.main(async ({ webContents }, { match, events }) => {
      const found = webContents.getAllWebContents().find((c) => !c.isDestroyed() && !c.getURL().endsWith('#float') && (c.getURL().split('#')[0].split('?')[0].endsWith(match) || c.getURL().startsWith(match)))
      if (!found) throw new Error('no page ' + match)
      found.focus()
      for (const event of events) { found.sendInputEvent(event); await new Promise((r) => setTimeout(r, 60)) }
    }, { match, events })
  }

  /** The visible words of every page of ours on screen: what the pictures can be read against the catalogue of the texts. */
  texts() {
    const collect = `(() => { const out = []; const shown = (e) => { const r = e.getClientRects()[0]; if (!r || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.opacity !== '0' }; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = walk.nextNode())) { const e = n.parentElement; if (n.textContent.trim() && e && e.tagName !== 'OPTION' && shown(e)) { out.push(n.textContent); if (e.childNodes.length > 1 || e.parentElement?.childNodes.length > 1) out.push(e.textContent, e.parentElement?.textContent ?? '') } } for (const e of document.querySelectorAll('input, textarea')) if (shown(e)) out.push(e.value || e.placeholder); for (const e of document.querySelectorAll('select')) if (shown(e)) out.push(e.selectedOptions[0]?.textContent ?? ''); return out.filter(Boolean) })()`
    return this.main(async ({ BrowserWindow }, collect) => {
      const out = []
      for (const window of BrowserWindow.getAllWindows()) {
        if (window.isDestroyed() || !window.isVisible()) continue
        const views = [window.webContents, ...window.contentView.children.filter((v) => v.webContents && v.getVisible() && v.getBounds().width > 1).map((v) => v.webContents)]
        for (const contents of views) {
          if (contents.isDestroyed() || /^https?:/.test(contents.getURL())) continue
          const found = await Promise.race([contents.executeJavaScript(collect).catch((error) => { console.warn(`texts of ${contents.getURL()} not read: ${error.message}`); return [] }), new Promise((r) => setTimeout(() => r([]), 2000))])
          out.push(...found)
        }
      }
      return out
    }, collect)
  }

  /** A rectangle of the screen around windows, in the units the tool of the system takes. */
  region(windows) {
    const k = OS === 'windows' || (OS === 'linux' && process.env.EXPORT_SCALE) ? windows[0].scale : 1
    const left = Math.max(0, Math.min(...windows.map((w) => w.bounds.x)))
    const top = Math.max(0, Math.min(...windows.map((w) => w.bounds.y)))
    const right = Math.max(...windows.map((w) => w.bounds.x + w.bounds.width))
    const bottom = Math.max(...windows.map((w) => w.bounds.y + w.bounds.height))
    return { x: Math.round(left * k), y: Math.round(top * k), width: Math.round((right - left) * k), height: Math.round((bottom - top) * k) }
  }

  /**
   * `target`: 'main' (the main window), 'screen' (the part of the screen the windows of the application cover, so that menus and
   * boxes of the system are in it and the rest of the desktop is not), or a part of the address of another window ('settings.html').
   */
  async picture(file, target = 'main') {
    const all = await this.windows()
    if (target === 'screen') return takePicture(file, all.length ? { rect: this.region(all) } : {})
    const wanted = target === 'main' ? 'index.html' : target
    const found = all.filter((w) => w.url.split('#')[0].split('?')[0] === wanted || (target !== 'main' && w.url.includes(wanted))).sort((a, b) => a.id - b.id)[0]
    if (!found) throw new Error(`no window ${target} among ${all.map((w) => w.url).join(', ')}`)
    await this.main(({ BrowserWindow }, id) => BrowserWindow.fromId(id)?.moveTop(), found.id, 5000).catch((error) => log(`window not raised: ${error.message.split('\n')[0]}`))
    await sleep(150)
    if (OS === 'macos') return takePicture(file, { windowNumber: found.media.split(':')[1] })
    return takePicture(file, { rect: this.region([found]) })
  }

  /** Says where the pointer is, for what the application places or opens by it (the floating sidebar, a menu); null gives it back. */
  pointer(at) {
    return this.main(({ screen, BrowserWindow }, at) => {
      globalThis.realCursor ??= screen.getCursorScreenPoint.bind(screen)
      const window = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/index.html'))
      const bounds = window.getContentBounds()
      screen.getCursorScreenPoint = at ? () => ({ x: bounds.x + at.x, y: bounds.y + at.y }) : globalThis.realCursor
    }, at)
  }

  async stop() {
    const child = this.app.process()
    await within(this.app.evaluate(({ app }) => { setTimeout(() => app.exit(0), 50) }), 5000, 'exit').catch((error) => log(`the application did not take the order to leave: ${error.message.split('\n')[0]}`))
    await sleep(1500)
    if (child.exitCode === null) child.kill('SIGKILL')
    await sleep(500)
  }
}
