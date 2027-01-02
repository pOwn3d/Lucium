import { BrowserWindow, screen } from 'electron'
import { TOOLTIP, type TooltipRequest } from '@shared/ipc'
import { MEDIA_BUBBLE } from '@shared/media-player'

/** What the second line of a capsule adds to its height. */
const DETAIL_HEIGHT = 16
/** The widest a capsule is: a longer text goes on under itself. */
const WIDTH_MAX = 340
const heightOf = (request: TooltipRequest): number => TOOLTIP.height + (request.detail ? DETAIL_HEIGHT : 0)

/**
 * The tooltip (mock-up W01): one style, the surface of the notices (dark in the light scheme, raised with a rim in the dark one), 12 px label, the shortcut
 * written in the quiet ink after it. It lives in a window of its own because it drops below the toolbar onto the page, which is a native view above
 * everything the UI can draw.
 * Its policy lets its own style and its one script run and nothing be loaded, like the other pages the main process writes itself.
 * The colours are those of `--avis*` in tokens.css, written out: this page loads no stylesheet (a test keeps them in step).
 * Exported for the tests: the one of its policy, and the one that measures its colours.
 */
export const TOOLTIP_PAGE = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"><meta name="color-scheme" content="light dark"><style>
:root { color-scheme: light dark; }
html, body { margin: 0; background: transparent; overflow: hidden; user-select: none; font: 400 12px/16px -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif; }
#tip { position: absolute; left: ${TOOLTIP.shadow}px; top: ${TOOLTIP.shadow}px; min-height: ${TOOLTIP.height}px; width: max-content; max-width: ${WIDTH_MAX}px; box-sizing: border-box; display: flex; flex-wrap: wrap; align-content: center; align-items: center; column-gap: 10px; padding: 3px 8px; overflow-wrap: anywhere;
  border-radius: 6px; background: light-dark(#1f1e27, #3a3a46); border: 1px solid light-dark(transparent, rgb(255 255 255 / 0.12)); color: #f2f2f6; box-shadow: 0 2px 8px rgb(0 0 0 / 0.24); }
#keys { display: flex; white-space: nowrap; color: #b5b3c3; }
#keys:empty { display: none; }
#tip.two { min-height: ${TOOLTIP.height + DETAIL_HEIGHT}px; }
#detail { flex-basis: 100%; color: #b5b3c3; }
#detail:empty { display: none; }
/* Away from macOS the modifiers are words: they are joined as they are written there. */
#keys.words .key + .key::before { content: '+'; }
</style><div id="tip"><span id="text"></span><span id="keys"></span><span id="detail"></span></div><script>
window.setTip = (text, keys, scheme, detail = '') => {
  document.getElementById('tip').className = detail ? 'two' : ''
  document.getElementById('detail').textContent = detail
  document.documentElement.style.colorScheme = scheme
  document.getElementById('text').textContent = text
  const holder = document.getElementById('keys')
  holder.className = keys.some((k) => k.length > 1) ? 'words' : ''
  holder.replaceChildren(...keys.map((k) => { const el = document.createElement('span'); el.className = 'key'; el.textContent = k; return el }))
  const box = document.getElementById('tip').getBoundingClientRect()
  return { width: Math.ceil(box.width), height: Math.ceil(box.height) }
}
</script>`

/**
 * How long the capsule's window is kept after it was last hidden. Its page is a process of its own (a few tens of MB): a window kept for ever kept
 * it for the life of the window it belongs to. A tooltip waits half a second of hovering before it shows (`TOOLTIP.delayMs`), which leaves the time
 * to make the window again.
 */
export const TOOLTIP_IDLE_CLOSE_MS = 60_000

type Box = { x: number; y: number; width: number; height: number }

/** The top left corner of the window of the capsule, on the screen: `width` and `height` are the capsule's, `content` the window of the interface, `area` the screen. */
export function placeTooltip(request: TooltipRequest, width: number, content: Box, area: Box, height: number = heightOf(request)): { x: number; y: number } {
  const total = width + TOOLTIP.shadow * 2
  const right = area.x + area.width
  const point = { x: content.x + Math.round(request.x), y: content.y + Math.round(request.y) }
  if (request.side === 'left' || request.side === 'right') {
    const x = request.side === 'right' ? point.x + TOOLTIP.offsetY : point.x - TOOLTIP.offsetY - width
    return { x: Math.max(area.x, x - TOOLTIP.shadow), y: point.y - Math.round(height / 2) - TOOLTIP.shadow }
  }
  if (request.side === 'under' || request.side === 'above') {
    const x = Math.min(Math.max(area.x, point.x - Math.round(width / 2) - TOOLTIP.shadow), right - total)
    if (request.side === 'above') return { x, y: point.y - TOOLTIP.offsetY - height - TOOLTIP.shadow }
    let y = point.y + TOOLTIP.offsetY
    // Under a control at the foot of the window it would fall off the window: it opens above the control instead.
    if (request.top !== undefined && y + height > content.y + content.height) y = content.y + Math.round(request.top) - TOOLTIP.offsetY - height
    return { x, y: y - TOOLTIP.shadow }
  }
  // Right and below the pointer; against the right edge of the screen it opens to the left of the pointer instead.
  const offsetX = request.variant === 'media' ? MEDIA_BUBBLE.offsetX : TOOLTIP.offsetX
  let x = point.x + offsetX - TOOLTIP.shadow
  if (x + total > right) x = point.x - offsetX - width - TOOLTIP.shadow
  return { x: Math.max(area.x, x), y: point.y + TOOLTIP.offsetY - TOOLTIP.shadow }
}

export class TooltipWindow {
  private window: BrowserWindow | null = null
  private loaded: Promise<void> | null = null
  /** Each show or hide takes a number: a show that finishes after a later hide must not put the capsule back. */
  private turn = 0
  /** Closes the capsule's window once it has not been shown for TOOLTIP_IDLE_CLOSE_MS. */
  private idleTimer: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly parent: BrowserWindow) {}

  /** The capsule's window, once it has been made (for the engine test). */
  current(): BrowserWindow | null {
    return this.window && !this.window.isDestroyed() ? this.window : null
  }

  private ensure(): BrowserWindow {
    if (this.window && !this.window.isDestroyed()) return this.window
    const window = new BrowserWindow({
      parent: this.parent,
      type: 'panel',
      width: 300,
      height: TOOLTIP.height + TOOLTIP.shadow * 2,
      show: false,
      frame: false,
      transparent: true,
      hasShadow: false,
      backgroundColor: '#00000000',
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      focusable: false,
      skipTaskbar: true,
      // Not throttled: the window is hidden between two tooltips, and on a loaded machine its page then took seconds to draw the next one.
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: false, webviewTag: false, backgroundThrottling: false }
    })
    // Nothing of a tooltip is ever clicked: the pointer goes through it to whatever is under.
    window.setIgnoreMouseEvents(true)
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', (event) => event.preventDefault())
    this.window = window
    this.loaded = window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(TOOLTIP_PAGE)}`)
    return window
  }

  async show(request: TooltipRequest, scheme?: 'light' | 'dark'): Promise<void> {
    if (this.parent.isDestroyed() || this.parent.isMinimized() || !this.parent.isVisible()) return
    const turn = ++this.turn
    this.stopIdleTimer()
    const window = this.ensure()
    await this.loaded
    if (turn !== this.turn || window.isDestroyed()) return
    const drawn = (await window.webContents.executeJavaScript(`window.setTip(${JSON.stringify(request.text)}, ${JSON.stringify(request.keys ?? [])}, ${JSON.stringify(scheme ?? '')}${request.detail ? `, ${JSON.stringify(request.detail)}` : ''})`)) as { width: number; height: number }
    if (turn !== this.turn || window.isDestroyed() || !Number.isFinite(drawn?.width) || !Number.isFinite(drawn.height)) return
    const { width, height } = drawn
    const content = this.parent.getContentBounds()
    const total = width + TOOLTIP.shadow * 2
    const area = screen.getDisplayMatching(content).workArea
    const spot = placeTooltip(request, width, content, area, height)
    window.setBounds({ x: spot.x, y: spot.y, width: total, height: height + TOOLTIP.shadow * 2 })
    window.showInactive()
  }

  hide(): void {
    this.turn++
    if (!this.window || this.window.isDestroyed()) return
    if (this.window.isVisible()) this.window.hide()
    // The count starts again at each hide: a minute without a tooltip, and the window and its process go (the next show makes them again).
    this.stopIdleTimer()
    this.idleTimer = setTimeout(() => this.closeIdle(), TOOLTIP_IDLE_CLOSE_MS)
    this.idleTimer.unref?.()
  }

  private stopIdleTimer(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = null
  }

  /** A show stops the count (`show`): the window that goes here is hidden. One its parent took with it is only forgotten. */
  private closeIdle(): void {
    this.idleTimer = null
    const window = this.window
    this.window = null
    this.loaded = null
    if (window && !window.isDestroyed()) window.destroy()
  }
}
