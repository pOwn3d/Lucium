// The bubble that shows the address of a hovered link (docs/refonte/SPEC.md § 6.2; what it says and where it goes: shared/link-bubble.ts). The page is a native
// view above everything the interface draws, so the bubble is a small view of its own, laid above the page at its bottom left while the pointer is on a
// link, and taken off as soon as it leaves it. It never takes the focus. Its page is made once per window, at the first hovered link, and kept: a pointer
// that runs over a list of links changes its text, not its view.

import { WebContentsView, type BrowserWindow } from 'electron'
import { LINK_BUBBLE, linkBubbleBounds, linkBubbleMaxWidth, type BubbleRect } from '@shared/link-bubble'
import { getLanguage } from '@shared/i18n'
import uiTokensCss from '../../renderer/ui/ui-tokens.css?raw'
import { coverUrl } from '../engine/page-cover'
import { tokenDeclaration } from './annotate-bar-ghost'

/** The roles of the new interface the bubble is drawn with (ui/ui-tokens.css; `--surface` is the one of its components, `.lu`), copied into its page. */
const BUBBLE_TOKENS = ['--surface', '--texte', '--ligne', '--ombre', '--police', '--t-texte'] as const

/** The page of the bubble: one line of text, empty until a link is hovered. No script of its own and nothing to load: its policy lets only its own style in. */
export function linkBubblePage(css: string = uiTokensCss): string {
  const tokens = BUBBLE_TOKENS.map((name) => tokenDeclaration(css, name)).join(' ')
  const { shadow, height } = LINK_BUBBLE
  return `<!doctype html><html lang="${getLanguage()}"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>
:root { color-scheme: light dark; ${tokens} }
html, body { margin: 0; background: transparent; overflow: hidden; user-select: none; cursor: default; }
#bubble { position: absolute; left: ${shadow}px; top: ${shadow}px; height: ${height}px; width: max-content; max-width: 0; box-sizing: border-box; padding: 0 12px;
  border-radius: 10px; background: var(--surface); box-shadow: var(--ombre); color: var(--texte); font: 400 var(--t-texte)/${height}px var(--police);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style><div id="bubble"></div>`
}

/** The script the main process runs in the page of the bubble: puts the text and the widest the bubble may be, and answers the width it takes. */
export function linkBubbleScript(text: string, maxWidth: number, scheme?: 'light' | 'dark'): string {
  return `(() => { document.documentElement.style.colorScheme = ${JSON.stringify(scheme ?? '')}; const b = document.getElementById('bubble'); b.textContent = ${JSON.stringify(text)}; b.style.maxWidth = '${Math.max(0, Math.floor(maxWidth))}px'; return Math.ceil(b.getBoundingClientRect().width) })()`
}

export class LinkBubble {
  private view: WebContentsView | null = null
  private loaded: Promise<void> | null = null
  /** Each request to show is numbered: the answer of an older one (a link the pointer already left) puts nothing on screen. */
  private turn = 0

  constructor(private readonly win: BrowserWindow) {
    win.once('closed', () => this.close())
  }

  /** Shows `text` at the foot of the page at `page` (coordinates of the window), out of the way of the pointer at `pointer` (the same). */
  async show(text: string, page: BubbleRect, pointer?: { x: number; y: number }, scheme?: 'light' | 'dark'): Promise<void> {
    const turn = ++this.turn
    const view = this.ensure()
    try {
      await this.loaded
      if (turn !== this.turn || this.view !== view) return
      const width: unknown = await view.webContents.executeJavaScript(linkBubbleScript(text, linkBubbleMaxWidth(page.width), scheme))
      if (turn !== this.turn || this.view !== view || this.win.isDestroyed()) return
      if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0) throw new Error(`its page measured ${JSON.stringify(width)}`)
      view.setBounds(linkBubbleBounds(page, width, pointer))
      // Above the page and what is over it; added again, it goes on top.
      this.win.contentView.addChildView(view)
    } catch (error) {
      // Without the bubble the link still works: said in the log, with why. The view is made again at the next link, unless a newer link already uses it.
      console.warn(`[link bubble] the address of a hovered link could not be shown: ${error instanceof Error ? error.message : String(error)}`)
      if (turn === this.turn) this.close()
    }
  }

  /** Takes the bubble off the window (the pointer left the link, the tab left the screen); its page stays for the next link. */
  hide(): void {
    this.turn++
    const view = this.view
    if (view && !this.win.isDestroyed() && this.win.contentView.children.includes(view)) this.win.contentView.removeChildView(view)
  }

  /** The view on screen, if any (the tests read it). */
  current(): WebContentsView | null {
    return this.view && !this.win.isDestroyed() && this.win.contentView.children.includes(this.view) ? this.view : null
  }

  private ensure(): WebContentsView {
    if (this.view) return this.view
    const view = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: false, webviewTag: false } })
    view.setBackgroundColor('#00000000')
    // A page of ours that goes nowhere: no window, no navigation.
    view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    view.webContents.on('will-navigate', (event) => event.preventDefault())
    this.view = view
    this.loaded = view.webContents.loadURL(coverUrl(linkBubblePage()))
    return view
  }

  /** Closes the page of the bubble (its process goes with it). */
  close(): void {
    this.hide()
    const view = this.view
    this.view = null
    this.loaded = null
    if (view && !view.webContents.isDestroyed()) view.webContents.close()
  }
}
