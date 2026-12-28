import { lstatSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, clipboard, ClipboardItem, dialog, Notification, shell, type BrowserWindow } from 'electron'
import { captureFileName, captureTitle, parseAnnotateDone, type AnnotateActionName, type AnnotateReply, type CaptureThen, type PictureSize } from '@shared/annotate'
import type { OverlayRequest } from '@shared/ipc'
import type { Browser } from './browser'
import type { HeldCapture } from './capture-shelf'
import { noteFailure } from './failure-notice'
import { noteCapture } from './file-library'
import { renderPortrait } from './portrait'
import { getLanguage, t } from '@shared/i18n'

/**
 * What the capture flow needs of the browser: with "Annoter les captures" on, a capture waits in the browser for the sheet instead of being
 * saved. A test gives its own.
 */
export interface CaptureHost {
  holdCapture(png: Buffer, suffix: string, isPrivate: boolean, asked?: boolean): ({ id: string } & PictureSize) | null
  openOverlay(request: OverlayRequest): void
  currentOverlay(): OverlayRequest | null
  dropCapture(id?: string): void
  showToast?: Browser['showToast']
}

/** A capture nobody was asked about: saved and copied; of a private page, copied only (a private window writes nothing the person did not name a place for). */
async function keepCapture(host: CaptureHost, png: Buffer, suffix: string, isPrivate: boolean): Promise<string | null> {
  if (!isPrivate) return saveCapture(png, suffix, { private: false })
  await copyCapture(png)
  host.showToast?.(t('capture.capture-copiee-dans-le-presse-papiers'), undefined, undefined, { done: true })
  return null
}

/**
 * Where a fresh capture goes. Without the annotation sheet (the setting is off, or the picture is not one it can take) it is saved and copied
 * at once, as every capture always was: returns the path. With it, the capture is held and the sheet opens: returns null, and nothing is
 * written until the user chooses (see `finishAnnotation`). `isPrivate` is read by the caller before the picture is taken: the tab on screen can
 * change while it is made, or under the sheet.
 */
export async function deliverCapture(host: CaptureHost, png: Buffer, suffix: string, isPrivate: boolean, asked = false): Promise<string | null> {
  const held = host.holdCapture(png, suffix, isPrivate, asked)
  if (!held) return keepCapture(host, png, suffix, isPrivate)
  host.openOverlay({ panel: 'annotate', id: held.id, width: held.width, height: held.height, ...(isPrivate ? { private: true as const } : {}) })
  const open = host.currentOverlay()
  if (open?.panel === 'annotate' && open.id === held.id) return null
  // Another panel kept the place (a page's box is waiting for an answer): the capture is saved as it always was, not lost with the sheet.
  host.dropCapture(held.id)
  console.warn('[capture] the annotation sheet could not open; the capture is kept as it is')
  return keepCapture(host, png, suffix, isPrivate)
}

/**
 * The picture of the page with its drawings, for the sheet « Partager la fenêtre annotée » (the bar of the page annotation). Returns what opens the sheet:
 * the caller ends the annotation first, so that the sheet does not open under the bar. Nothing is written before the user chooses.
 */
export async function takeAnnotatedPage(browser: Pick<Browser, 'capture' | 'capturingPrivately' | 'holdCapture' | 'openOverlay' | 'currentOverlay' | 'dropCapture' | 'showToast'>): Promise<() => void> {
  const isPrivate = browser.capturingPrivately()
  const png = await browser.capture(false)
  if (!png) throw new Error('no picture of the page')
  return () => {
    // Asked for by the person: held whatever the setting of the annotation sheet says.
    const held = browser.holdCapture(png, '', isPrivate, true)
    if (held) browser.openOverlay({ panel: 'annotate', id: held.id, width: held.width, height: held.height, drawn: true, ...(isPrivate ? { private: true as const } : {}) })
    const open = browser.currentOverlay()
    if (held && open?.panel === 'annotate' && open.id === held.id) return
    // Another panel kept the place, or the picture cannot be held: the drawings are gone from the page, the person is told.
    if (held) browser.dropCapture(held.id)
    browser.showToast(t('capture.la-capture-de-la-page-n-a-pas-pu-etre-faite'))
  }
}

/** Saves a capture of the active page in Pictures/Lucium, copies it to the clipboard and tells the user. In a split view: the pane the user is in. */
export async function captureActivePage(browser: Browser, full: boolean): Promise<string | null> {
  browser.followPaneFocus()
  const isPrivate = browser.capturingPrivately()
  const png = await browser.capture(full)
  return png ? deliverCapture(browser, png, full ? '-page-entiere' : '', isPrivate) : null
}

/**
 * Same, for a rectangle the user drew over the page. `then` is the button pressed under it (board B01): copy it (a capture of a normal window is saved
 * too, so that it is in the library), draw on it, or choose where it is saved. A private window writes nothing the person did not name a place for.
 */
export async function captureSelection(browser: Browser, rect: { x: number; y: number; width: number; height: number }, then?: CaptureThen, window?: BrowserWindow): Promise<string | null> {
  const isPrivate = browser.capturingPrivately()
  const png = await browser.captureRegion(rect)
  if (!png) return null
  // The dialog is that of the window the zone was drawn in; with none to hang it on, the capture is saved where captures go.
  if (then === 'save') return window ? saveCaptureAs(window, png, new Date(), isPrivate) : saveCapture(png, '-zone', { copy: false, private: isPrivate })
  if (then !== 'copy') return deliverCapture(browser, png, '-zone', isPrivate, then === 'annotate')
  if (!isPrivate) return saveCapture(png, '-zone', { private: false })
  await copyCapture(png)
  browser.showToast(t('capture.capture-copiee-dans-le-presse-papiers'), undefined, undefined, { done: true })
  return null
}

/** « Enregistrer… »: the person chooses the place and the name, proposed from the title of the capture; null when the dialog is closed without saving. */
export async function saveCaptureAs(window: BrowserWindow, png: Buffer, taken: Date, isPrivate: boolean): Promise<string | null> {
  const dir = capturesFolder()
  mkdirSync(dir, { recursive: true })
  const name = captureFileName(captureTitle(taken, getLanguage()))
  const { canceled, filePath } = await dialog.showSaveDialog(window, { defaultPath: join(dir, `${name}.png`), filters: [{ name: 'PNG', extensions: ['png'] }] })
  if (canceled || !filePath) return null
  writeFileSync(filePath, png)
  noteCapture(filePath, { private: isPrivate, chosen: true })
  return filePath
}

/**
 * The rectangle the user drew, taken; a capture that fails is told to the user (a toast) and not only written in the journal, like the captures of the menu: the
 * selection layer is already gone, so nothing else would say that the picture was not made.
 */
export async function captureSelectionOrTell(browser: Browser, rect: { x: number; y: number; width: number; height: number }, toast: (message: string) => void, then?: CaptureThen, window?: BrowserWindow): Promise<void> {
  try {
    await captureSelection(browser, rect, then, window)
  } catch (error) {
    noteFailure('[capture] region capture failed:', error, toast, t('capture.la-capture-de-la-zone-n-a-pas-pu-etre-faite'))
  }
}

/**
 * The capture asked from the bar of the selection layer (« Page entière », « Fenêtre visible »). The layer goes first, so that the picture is the page and
 * not the layer over it. A capture that fails is told with a toast, like the selection's: the layer is gone, so nothing else would say that no picture was made.
 */
export function captureFromLayer(browser: Browser, full: boolean): Promise<void> {
  browser.closeOverlay()
  return captureActivePage(browser, full).then(
    () => undefined,
    (error: unknown) => noteFailure(`[capture] ${full ? 'full-page' : 'visible-page'} capture failed:`, error, (message) => browser.showToast(message), t('capture.la-capture-de-la-page-n-a-pas-pu-etre-faite'))
  )
}

/** "Capture in Portrait Mode": the visible part of the page on a tall canvas in the colour of the site. */
export async function captureActivePagePortrait(browser: Browser): Promise<string | null> {
  browser.followPaneFocus()
  const isPrivate = browser.capturingPrivately()
  const png = await browser.capture(false)
  if (!png) return null
  const portrait = await renderPortrait(png, await browser.siteColor())
  return portrait ? deliverCapture(browser, portrait, '-portrait', isPrivate) : null
}

/** `copy: false` writes the file only (the annotation sheet has a button for each); `notify: false` stays silent (the share menu follows). */
export interface SaveOptions {
  copy?: boolean
  notify?: boolean
  private?: boolean
}

/** The folder of Pictures the captures are saved in. */
export const CAPTURE_FOLDER = 'Lucium'
export const capturesFolder = (): string => join(app.getPath('pictures'), CAPTURE_FOLDER)

export async function saveCapture(png: Buffer, suffix: string, { copy = true, notify = true, private: isPrivate = false }: SaveOptions = {}): Promise<string> {
  const dir = capturesFolder()
  mkdirSync(dir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const path = writeNewPicture(join(dir, `capture-${stamp}${suffix}`), png)
  noteCapture(path, { private: isPrivate })
  if (copy) await copyCapture(png)
  if (notify) {
    const notification = new Notification({ title: t('capture.capture-enregistree'), body: copy ? `${path}\n${t('capture.copiee-dans-le-presse-papiers')}` : path, silent: true })
    notification.on('click', () => shell.showItemInFolder(path))
    notification.show()
  }
  return path
}

/**
 * Writes the picture under `base.png`, or the first of `base-1.png`, `base-2.png`… that is free, and says which. Two captures of the same kind
 * in the same second would otherwise have the same name, and the second would replace the first. A link already there, even one that leads
 * nowhere, is a taken name and is never followed: it is looked at as itself (`lstat`) first, because the exclusive creation of Windows goes
 * through such a link, and `wx` still refuses a file made in between.
 */
function writeNewPicture(base: string, png: Buffer): string {
  for (let n = 0; ; n++) {
    const path = n === 0 ? `${base}.png` : `${base}-${n}.png`
    if (lstatSync(path, { throwIfNoEntry: false })) continue
    try {
      writeFileSync(path, png, { flag: 'wx' })
      return path
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
  }
}

export async function copyCapture(png: Buffer): Promise<void> {
  // Electron 45's clipboard is asynchronous and follows the W3C ClipboardItem model.
  await clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(png)], { type: 'image/png' }) })])
}

// ---------- the annotation sheet's choice ----------

export interface AnnotateHost extends CaptureHost {
  heldCapture(id: unknown): HeldCapture | null
  closeOverlay(): void
  showToast(message: string, action?: undefined, durationMs?: undefined, more?: { done: true }): void
  /** Opens the system share menu for a file. */
  shareFile(path: string): void
  /** Opens a file with the application the system gives it (Aperçu for a picture). */
  openFile(path: string): void
  /** Starts the system's drag of a saved picture: onto a page, the desktop, a mail. */
  dragFile(path: string): void
  /** The system's « Enregistrer sous » for this picture; null when the person closed it. */
  saveAs(png: Buffer, taken: Date, isPrivate: boolean): Promise<string | null>
}

const FAILURE: Record<AnnotateActionName, string> = {
  get drag() { return t('capture.la-capture-n-a-pas-pu-etre-glissee') },
  get copy() { return t('capture.la-capture-n-a-pas-pu-etre-copiee') },
  get save() { return t('capture.la-capture-n-a-pas-pu-etre-enregistree') },
  get share() { return t('capture.la-capture-n-a-pas-pu-etre-partagee') },
  get open() { return t('capture.la-capture-n-a-pas-pu-etre-ouverte') },
  get library() { return t('capture.la-capture-n-a-pas-pu-etre-enregistree') }
}

/**
 * The user chose in the sheet: copy, save, share, open or drag out the picture drawn on. The request is checked against the capture the sheet is open for
 * (its id, the PNG and its size); the answer says how it went, and the sheet closes only on success, so that a failure does not lose the work.
 * Sharing needs a file, so the picture is saved first (in Pictures/Lucium, like any capture) and the share menu is opened on it.
 */
export async function finishAnnotation(host: AnnotateHost, raw: unknown): Promise<AnnotateReply> {
  const id = typeof raw === 'object' && raw !== null ? (raw as { id?: unknown }).id : undefined
  const held = host.heldCapture(id)
  if (!held) return { ok: false, message: t('annotate-sheet.cette-capture-n-est-plus-disponible') }
  const parsed = parseAnnotateDone(raw, held)
  if (!parsed.ok) {
    console.warn(`[capture] the annotation sheet sent a request that was refused (${parsed.reason})`)
    return { ok: false, message: t('capture.l-image-envoyee-par-la-feuille-n-est-pas-valide') }
  }
  const { action } = parsed.request
  const png = Buffer.from(parsed.request.png.buffer, parsed.request.png.byteOffset, parsed.request.png.byteLength)
  const suffix = `${held.suffix}-annote`
  // The library keeps nothing of a private window: there is nothing to open there.
  if (action === 'library' && held.private) return { ok: false, message: FAILURE.library }
  try {
    if (action === 'copy') {
      await copyCapture(png)
      host.showToast(t('capture.capture-copiee-dans-le-presse-papiers'), undefined, undefined, { done: true })
      // Every capture copied is in the library too (board B02), so it has a file; a private one is on the clipboard and nowhere else.
      // Not the picture of an annotated page: its sheet says the drawings are not kept.
      const sheet = host.currentOverlay()
      if (!held.private && !(sheet?.panel === 'annotate' && sheet.drawn)) {
        await saveCapture(png, suffix, { copy: false, notify: false }).catch((error: unknown) => {
          console.error('[capture] the copied capture could not be saved:', error)
          host.showToast(FAILURE.save)
        })
      }
    } else if (action === 'save') {
      // The dialog closed without a place: the sheet stays with its drawing.
      if ((await host.saveAs(png, held.taken, held.private)) === null) return { ok: true }
    } else if (action === 'library') {
      await saveCapture(png, suffix, { copy: false, notify: false, private: held.private })
      host.dropCapture(held.id)
      host.closeOverlay()
      host.openOverlay({ panel: 'filelibrary', kind: 'capture' })
      return { ok: true }
    } else if (action === 'open' || action === 'drag') {
      // Saved in Images/Lucium, then opened with the application the system gives pictures (Aperçu) or dragged out: the sheet goes first,
      // so that the page under it can take the drop.
      const path = await saveCapture(png, suffix, { copy: false, notify: false, private: held.private })
      host.dropCapture(held.id)
      host.closeOverlay()
      if (action === 'open') host.openFile(path)
      else host.dragFile(path)
      return { ok: true }
    } else {
      const path = await saveCapture(png, suffix, { copy: false, notify: false, private: held.private })
      // The sheet goes first: the menu opens over the page, not under the dimmed layer.
      host.dropCapture(held.id)
      host.closeOverlay()
      host.shareFile(path)
      return { ok: true }
    }
  } catch (error) {
    console.error(`[capture] annotated capture: ${action} failed:`, error)
    return { ok: false, message: `${FAILURE[action]} ${error instanceof Error ? error.message : ''}`.trim() }
  }
  host.dropCapture(held.id)
  host.closeOverlay()
  return { ok: true }
}
