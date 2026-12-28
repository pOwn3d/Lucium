// What the page of the engine (electron-page.ts and its layers) runs in a document, with the worlds its scripts live in, its bounds of
// time and of size, and the small helpers its layers share. Moved out of electron-page.ts as it was.

import { t } from '@shared/i18n'
import { FLOAT_MARK } from './media-scripts'
import { videoPillScripts } from '@shared/video-pill'
import { clipboard, nativeImage } from 'electron'
import { isInternalPageUrl } from '@shared/internal-page'
import { isViewSourceUrl } from '@shared/url'
import { AUTOSCROLL_SCRIPTS } from '@shared/autoscroll'
import { COPY_UNBLOCK_SCRIPTS } from '@shared/copy-unblock'
import { SELECTOR_FOR } from '@shared/element-selector'
import { GESTURE_SCRIPTS } from '@shared/gestures'
import type { PageToolName, ToolScripts } from '@shared/page-tools'
import { SCROLL_SYNC_SCRIPTS } from '@shared/scroll-sync'
import { SCROLL_MEMORY_SCRIPTS } from '@shared/scroll-memory'
import { VIM_KEY_SCRIPTS } from '@shared/vim-keys'
import { scrollWalkSource } from './page-scroll-walk'
import type { DecodedStrip } from './png-stitch'

/** A frame that does not answer a media question within this long is left out of it (a hung or frozen page must not hold the player). */
export const MEDIA_SCRIPT_TIMEOUT_MS = 3000
// The zoom of the PDF viewer is driven through its own toolbar: the browser-level zoom does not move it. If a Chromium update changes
// the toolbar, the script answers false and the engine test says so.
export function pdfZoomScript(step: -1 | 0 | 1): string {
  return `(() => {
    const toolbar = document.querySelector('pdf-viewer')?.shadowRoot?.querySelector('viewer-toolbar')?.shadowRoot
    const controls = toolbar?.querySelector('#zoom-controls')
    const input = controls?.querySelector('input')
    if (!controls || !input || controls.children.length < 3) return false
    if (${step} === 1) controls.lastElementChild.click()
    else if (${step} === -1) controls.firstElementChild.click()
    else { input.value = '100'; input.dispatchEvent(new Event('change', { bubbles: true })) }
    return true
  })()`
}
const NAVIGABLE_PROTOCOLS = new Set(['http:', 'https:', 'file:', 'about:', 'chrome-extension:', 'devtools:'])

export const SELECTION_PREVIEW_CHARS = 28
/** A held page menu (mouse gestures) opens by itself after this long if the button is never released as far as we can tell. */
export const HELD_MENU_MAX_MS = 15_000
/** …and this long after the release if the script of the page has said nothing. */
export const HELD_MENU_FALLBACK_MS = 350
/** The script's answer to a release counts for the menu that follows it for this long (systems that ask for the menu at the release). */
export const VERDICT_FRESH_MS = 400
/** The scripts of each in-page tool. */
export const TOOL_SCRIPTS: Record<PageToolName, ToolScripts> = { autoScroll: AUTOSCROLL_SCRIPTS, mouseGestures: GESTURE_SCRIPTS, scrollSync: SCROLL_SYNC_SCRIPTS, vimKeys: VIM_KEY_SCRIPTS, scrollMemory: SCROLL_MEMORY_SCRIPTS, copyUnblock: COPY_UNBLOCK_SCRIPTS, videoPill: videoPillScripts(() => ({
  label: t('video-pill.label'),
  help: t(process.platform === 'win32' ? 'video-pill.help-windows' : 'video-pill.help'),
  hideSite: t('video-pill.hide-site'),
  hide: t('video-pill.hide'),
  mark: FLOAT_MARK
})) }

/** Electron 45's clipboard writes are asynchronous: a failure must be reported, not left as an unhandled rejection. */
export function copyText(text: string): void {
  clipboard.writeText(text).catch((error: unknown) => console.error('[engine] cannot write to the clipboard:', error))
}

/** Where a page of the web may send its tab (a link, a script, a restored history): the web, a file, the pages of extensions. Never the Extensions page (`lucium-ui:`). */
export function isNavigable(url: string): boolean {
  return URL.canParse(url) && NAVIGABLE_PROTOCOLS.has(new URL(url).protocol)
}

/**
 * A document of the web sends its tab neither to a local file nor to DevTools. Chromium refuses it as well; this does not rest on it. Extension
 * pages are left to Chromium, which knows the ones an extension opens to the web (a sign-in that comes back to the extension).
 */
export const leavesWebForMachine = (from: string, to: string, initiatorOrigin?: string): boolean =>
  // The initiator too: a tab on `about:blank` written by a page of the web is still that page's.
  (/^https?:/i.test(from) || /^https?:/i.test(initiatorOrigin ?? '')) && /^(file|devtools):/i.test(to)

/**
 * What the shell may load in a tab: what a page may (`isNavigable`), the source view of a web page, and the Extensions page. The last is the one address
 * only the shell sends a tab to (`Page.loadURL`, from the state of the tab); the guards of the page, which read `isNavigable`, never let a page of the web go there.
 */
export function isShellNavigable(url: string): boolean {
  return isNavigable(url) || isViewSourceUrl(url) || isInternalPageUrl(url)
}

// How tall and wide a full-page capture may be, and how it is cut into strips: src/shared/capture-bands.ts.
export { CAPTURE_MAX_HEIGHT, CAPTURE_MAX_WIDTH } from '@shared/capture-bands'

/** One strip of a full-page capture, decoded for `stitchPngs`: null when the bytes are not an image. */
export function decodeStrip(png: Buffer): DecodedStrip {
  const image = nativeImage.createFromBuffer(png)
  if (image.isEmpty()) return null
  const { width, height } = image.getSize()
  return { width, height, bgra: image.toBitmap() }
}

/** Steps of the walk before a capture: the page is taken whole, so an endless page ends at the height bound rather than at 80 windows. */
export const CAPTURE_WALK_MAX_STEPS = 400

/**
 * Run in the page before a full-page capture. A page often scrolls in a container of its own (the document is as tall as the window): the
 * size of the document says nothing then. This finds the main scroller (the document, or the widest and tallest element that scrolls
 * and is bigger than the window), walks it from top to bottom one window at a time so that lazy images load and endless pages show how far
 * they go (never past `maxHeight`), and answers how tall the window must be for the whole of it to show. A block of its own is left at its top,
 * for the picture, with what puts it back kept until `RELEASE_CAPTURE_SCRIPT`; a document is put back at once, as its picture does not depend
 * on where it is.
 */
export function prepareFullCaptureScript(maxHeight: number): string {
  return `(async () => {
    globalThis.luciumCaptureStop = false
    const walk = await ${scrollWalkSource(maxHeight, CAPTURE_WALK_MAX_STEPS)}
    const height = walk.view.height + walk.extra()
    if (walk.inner) {
      walk.jump(0)
      globalThis.luciumCapture = walk
    } else walk.restore()
    return { width: walk.view.width, height, inner: walk.inner }
  })()`
}

/** The isolated world of the three capture scripts: what they keep between two calls is out of the page's reach. */
export const CAPTURE_WORLD = 4_200_041
/**
 * The window, what the block of the prepared capture holds, what it hides across and its size, as they now are; the block is put back at its top. It first lets the
 * page draw two frames: what is drawn on demand (`content-visibility: auto`) is blank in a picture taken before them. A page that draws nothing
 * is not waited for longer than half a second.
 */
export const CAPTURE_MEASURE_SCRIPT = `(async () => {
  await new Promise((done) => {
    setTimeout(done, 500)
    requestAnimationFrame(() => requestAnimationFrame(done))
  })
  const walk = globalThis.luciumCapture
  if (!walk) return null
  walk.jump(0)
  return { window: innerHeight, ...walk.size() }
})()`
/** Ends the walk under way at its next step (a cancelled capture). Run in `CAPTURE_WORLD`, the only world where the walk reads it. */
export const STOP_CAPTURE_SCRIPT = 'globalThis.luciumCaptureStop = true'
/** Gives the reader their place back, once the picture is made. */
export const RELEASE_CAPTURE_SCRIPT = `(() => {
  globalThis.luciumCapture?.restore()
  delete globalThis.luciumCapture
})()`

/** What the preparation script answered, read field by field: a page can run scripts of its own, so nothing is taken as the type it should have. */
export function readCaptureSize(raw: unknown): { width: number; height: number; inner: boolean } | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { width, height, inner } = raw as { width?: unknown; height?: unknown; inner?: unknown }
  return typeof width === 'number' && typeof height === 'number' && Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 ? { width, height, inner: inner === true } : null
}

// Eraser picker: highlights what is under the pointer; a click returns a CSS selector, Escape cancels.
export const PICK_ELEMENT = `new Promise((resolve) => {
  const box = document.createElement('div')
  box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #ff3b7a;background:rgba(255,59,122,.18);border-radius:3px'
  document.documentElement.appendChild(box)
  let target = null
  ${SELECTOR_FOR}
  const move = (e) => {
    target = e.target
    const r = target.getBoundingClientRect()
    Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
  }
  const finish = (value) => {
    removeEventListener('mousemove', move, true); removeEventListener('click', click, true); removeEventListener('keydown', key, true)
    box.remove(); resolve(value)
  }
  const click = (e) => { e.preventDefault(); e.stopPropagation(); finish(target ? selectorFor(target) : null) }
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); finish(null) } }
  addEventListener('mousemove', move, true); addEventListener('click', click, true); addEventListener('keydown', key, true)
})`

// Sleep checks run in an isolated world: it sees the page's DOM and events but not its scripts, and the page cannot see it.
// Any number outside the ones Chromium hands to extension content scripts would do.
export const SLEEP_WORLD = 4_200_017
/** The world that reads which search engines a document declares (see shared/opensearch.ts). */
export const SEARCH_DISCOVERY_WORLD = 4_200_072
export const SLEEP_PROBE_TIMEOUT_MS = 3000
/** How long a page closed for a sleep may take to say whether it lets itself go (its `beforeunload`; Chromium's own bound is shorter). */
export const RELEASE_ANSWER_MS = 5000
// Remembers the fields the user typed in (trusted input events only: autofill and scripts do not count) until their form is
// submitted or they are empty again. The page's own value tracking is not enough: React-style inputs keep it in sync. A box ticked, a
// button chosen or an option picked in a form counts the same while it differs from what the page gave and the form is not sent.
// Events do not cross frames: the document of a frame of the same site (an editor in a frame: TinyMCE, CKEditor, a mail composer) is
// watched from the moment the focus goes into it, which is before anything can be typed there. A frame of another site cannot be reached
// from here (its `beforeunload` still holds a sleep: `release`). Elements are told by their tag, not by `instanceof`: a frame's
// elements are of its own constructors.
// It is put in the page by the first key or click of the user (ElectronPageLifecycle.trackInput), not with every document.
export const TRACK_INPUT = `(() => {
  if (self.__luciumUnsent) return
  const typed = new Set()
  const hooked = new WeakSet()
  const TEXT_TYPES = /^(text|search|email|url|tel|password|number|date|datetime-local|month|time|week)$/i
  const CHOICE_TYPES = /^(checkbox|radio)$/i
  const tag = (el) => (el && el.nodeType === 1 ? String(el.tagName).toUpperCase() : '')
  const isText = (el) => tag(el) === 'TEXTAREA' || (tag(el) === 'INPUT' && TEXT_TYPES.test(el.type)) || (tag(el) !== '' && el.isContentEditable === true)
  const isChoice = (el) => !!el.form && ((tag(el) === 'INPUT' && CHOICE_TYPES.test(el.type)) || tag(el) === 'SELECT')
  const changed = (el) => (tag(el) === 'SELECT' ? [...el.options].some((o) => o.selected !== o.defaultSelected) : el.checked !== el.defaultChecked)
  const filled = (el) => el.isConnected && (isChoice(el) ? changed(el) : 'value' in el ? String(el.value) !== '' : (el.textContent || '').trim() !== '')
  const note = (e) => { if (e.isTrusted && (isText(e.target) || isChoice(e.target))) typed.add(e.target) }
  const sent = (e) => { for (const el of [...typed]) if (e.target.contains && e.target.contains(el)) typed.delete(el) }
  const reach = (doc) => {
    let el = doc.activeElement
    while (tag(el) === 'IFRAME' || tag(el) === 'FRAME') {
      let inner = null
      try { inner = el.contentDocument } catch { /* a frame of another site: out of reach from here; its beforeunload still holds a sleep */ }
      if (!inner) return
      hook(inner)
      el = inner.activeElement
    }
  }
  const hook = (doc) => {
    if (!doc || hooked.has(doc)) return
    hooked.add(doc)
    doc.addEventListener('input', note, true)
    doc.addEventListener('change', note, true)
    doc.addEventListener('submit', sent, true)
    const view = doc.defaultView
    if (view) view.addEventListener('blur', () => setTimeout(() => reach(doc), 0), true)
  }
  hook(document)
  reach(document)
  self.__luciumUnsent = () => { for (const el of [...typed]) { if (filled(el)) return true; typed.delete(el) } return false }
  // The key that put the watcher in went to the page before it could hear it: the field it went into counts if it holds something.
  self.__luciumNoteFocused = () => { const el = document.activeElement; if (isText(el) && filled(el)) typed.add(el) }
})()`

/** How long the page may take to answer the picture-in-picture request before the command gives up. */
export const PIP_TIMEOUT_MS = 4000

/** The promise, or 'timeout' when it has not settled in time. */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | 'timeout'> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<'timeout'>((resolve) => { timer = setTimeout(() => resolve('timeout'), ms) })
  return Promise.race([promise, late]).finally(() => clearTimeout(timer))
}
