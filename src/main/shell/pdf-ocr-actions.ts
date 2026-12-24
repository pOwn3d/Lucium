// The wiring of the scanned PDFs (main/ocr/pdf-ocr.ts) to Electron, and the door of its buttons (channels `pdfOcrAction` and `pdfOcrText`).
// The interface says which tab and which button; neither is trusted: an action runs only for the tab on screen.

import { existsSync } from 'node:fs'
import { stat, writeFile } from 'node:fs/promises'
import { basename, extname, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, clipboard, dialog, Menu, type MenuItemConstructorOptions } from 'electron'
import { getLanguage, t } from '@shared/i18n'
import { activeTab, splitFor } from '@shared/sidebar'
import type { RuntimeState, SidebarState, TabItem } from '@shared/model'
import { PLATFORM_FACTS, platformOf } from '@shared/platform'
import { isPdfOcrAction, isPdfOcrLanguage, joinedPages, type PdfOcrState, type PdfOcrText } from '@shared/pdf-ocr'
import { isBuiltApp } from '../runtime'
import type { CachedPdf } from '../engine/cached-pdf'
import { linuxOcrEngine, ocrHelperPath, tesseractPath, type SpawnOcr } from '../ocr/engines'
import { linuxPdfEngine, macPdfEngine, PDF_PAGE_TIMEOUT_MS, windowsPdfEngine, type PdfEngine } from '../ocr/pdf-engine'
import { readLocalPdf, readWebPdf } from '../ocr/pdf-file'
import { PdfOcr } from '../ocr/pdf-ocr'

/** How the programs of Linux are found and started (the engines' own when left out): Poppler draws a page, Tesseract reads it. */
export interface LinuxPdfTools {
  find?: (name: string) => string | null
  exists?: (path: string) => boolean
  spawnEngine?: SpawnOcr
}

function engineOf(platform: ReturnType<typeof platformOf>, linux: LinuxPdfTools): PdfEngine {
  if (platform === 'win32') return windowsPdfEngine()
  if (platform === 'linux') {
    const { find, exists = existsSync, spawnEngine } = linux
    // A drawn page is large: it gets the time of a page, not the time of an image.
    const text = linuxOcrEngine(spawnEngine, exists, PDF_PAGE_TIMEOUT_MS)
    // Looked for at each document: a Tesseract installed since the window opened is used, a missing one is said.
    return linuxPdfEngine(text, find, spawnEngine, () => tesseractPath(exists) !== undefined)
  }
  return macPdfEngine(ocrHelperPath({ built: isBuiltApp(), resourcesPath: process.resourcesPath, appPath: app.getAppPath() }))
}

export interface PdfOcrTab {
  showsPdf?(): Promise<boolean>
  cachedPdf?(maxBytes: number): Promise<CachedPdf | null>
}

/** Null where the system cannot do it. `pageOf`: the page of a tab, which holds the document a site sent. */
export function createPdfOcr(
  changed: (tabId: string, state: PdfOcrState | undefined) => void,
  pageOf: (tabId: string) => PdfOcrTab | undefined,
  ephemeral?: (tabId: string) => boolean,
  linux: LinuxPdfTools = {}
): PdfOcr | null {
  const platform = platformOf(process.platform)
  if (!PLATFORM_FACTS[platform].pdfText) return null
  const read = (url: string, tabId: string): Promise<Buffer | null> => (url.startsWith('file:') ? readLocalPdf(url) : readWebPdf(pageOf(tabId)))
  const shows = async (_url: string, tabId: string): Promise<boolean> => (await pageOf(tabId)?.showsPdf?.()) ?? false
  return new PdfOcr({ engine: engineOf(platform, linux), read, shows, changed, ephemeral })
}

export interface PdfOcrHost {
  snapshot(): { state: SidebarState; runtime: RuntimeState }
  isTabLocked(tab: Pick<TabItem, 'spaceId'>): boolean
  scannedPdfs(): PdfOcr | null
  showToast(message: string): void
}

/** The named tab when it is on screen, alone or in a pane of the split view, and not locked. */
function shown(browser: PdfOcrHost, tabId: unknown): TabItem | null {
  const { state } = browser.snapshot()
  const active = activeTab(state)
  if (!active || typeof tabId !== 'string') return null
  const onScreen = splitFor(state, active.id)?.tabIds ?? [active.id]
  const tab = onScreen.includes(tabId) ? state.tabs.find((known) => known.id === tabId) : undefined
  return tab && !browser.isTabLocked(tab) ? tab : null
}

export function pdfOcrText(browser: PdfOcrHost, tabId: unknown): PdfOcrText | null {
  const tab = shown(browser, tabId)
  return tab ? browser.scannedPdfs()?.text(tab.id) ?? null : null
}

/** The last part of a site's address as a file name: never a path. */
function nameOfAddress(url: string): string {
  const last = URL.canParse(url) ? new URL(url).pathname.split('/').pop() ?? '' : ''
  try {
    return basename(decodeURIComponent(last).replaceAll('\\', '/')).replace(/^\.+/, '')
  } catch (error) {
    console.warn('[pdf-ocr] the name of a PDF could not be read from its address:', error instanceof Error ? error.name : typeof error)
    return ''
  }
}

/** The name proposed for the copy: the file's, with a word that tells it from the original; in the downloads for a PDF of a site. */
export function searchableCopyName(url: string): string {
  const local = url.startsWith('file:')
  const path = local ? fileURLToPath(url.split(/[?#]/)[0]!) : nameOfAddress(url) || 'document'
  return join(local ? dirname(path) : app.getPath('downloads'), t('pdf-ocr.nom-de-la-copie', { name: basename(path, extname(path)) }) + '.pdf')
}

/** Whether two paths lead to one file: another case on a disk that ignores it, a link. */
async function sameFile(a: string, b: string): Promise<boolean> {
  if (a === b) return true
  try {
    const [one, other] = await Promise.all([stat(a, { bigint: true }), stat(b, { bigint: true })])
    return one.dev === other.dev && one.ino === other.ino
  } catch (error) {
    // A name not taken yet is no file, so not the original; anything else stops the save.
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

async function save(browser: PdfOcrHost, ocr: PdfOcr, tab: TabItem): Promise<void> {
  if (!ocr.canCopy) return browser.showToast(t('pdf-ocr.copie-absente'))
  const { canceled, filePath } = await dialog.showSaveDialog({ defaultPath: searchableCopyName(tab.url), filters: [{ name: 'PDF', extensions: ['pdf'] }] })
  if (canceled || !filePath) return
  // The original is never written over, whatever the box answered.
  if (tab.url.startsWith('file:') && (await sameFile(filePath, fileURLToPath(tab.url.split(/[?#]/)[0]!)))) return browser.showToast(t('pdf-ocr.pas-sur-l-original'))
  browser.showToast(t('pdf-ocr.copie-en-cours'))
  const copy = await ocr.copy(tab.id)
  // The tab was closed, left or read again while the box was open.
  if (!copy) {
    console.warn('[pdf-ocr] no text left to make the copy with')
    return browser.showToast(t('browser.enregistrement-impossible'))
  }
  await writeFile(filePath, copy)
  browser.showToast(t('browser.enregistre-name', { name: basename(filePath) }))
}

/** The « ⋯ » of the banner: a menu of the system, which is drawn over the page (a list of the interface would be under it). */
function showMenu(browser: PdfOcrHost, ocr: PdfOcr, tab: TabItem, narrow: boolean): void {
  const items: MenuItemConstructorOptions[] = []
  if (ocr.step(tab.id) === 'done') {
    // A narrow pane has no panel to hold the button.
    if (narrow && ocr.canCopy) items.push({ label: t('pdf-ocr.enregistrer'), click: () => runPdfOcrAction(browser, tab.id, 'save', undefined) })
  } else {
    if (/^https?:/.test(tab.url)) items.push({ label: t('pdf-ocr.ne-plus-proposer-site'), click: () => ocr.dismissSite(tab.id) })
    items.push({ label: t('pdf-ocr.ne-plus-proposer'), click: () => ocr.dismiss(tab.id) })
  }
  if (items.length) Menu.buildFromTemplate(items).popup()
}

export function runPdfOcrAction(browser: PdfOcrHost, tabId: unknown, action: unknown, argument: unknown): void {
  if (!isPdfOcrAction(action)) return
  const tab = shown(browser, tabId)
  const ocr = browser.scannedPdfs()
  if (!tab || !ocr) return
  if (action === 'start') void ocr.start(tab.id, isPdfOcrLanguage(argument) ? argument : getLanguage())
  else if (action === 'stop') ocr.stop(tab.id)
  else if (action === 'dismiss') ocr.dismiss(tab.id)
  else if (action === 'room') {
    if (typeof argument === 'number') ocr.room(tab.id, argument)
  } else if (action === 'view') {
    if (argument === 'pdf' || argument === 'text') ocr.view(tab.id, argument)
  } else if (action === 'menu') showMenu(browser, ocr, tab, argument === 'narrow')
  else if (action === 'save')
    void save(browser, ocr, tab).catch((error: unknown) => {
      console.error('[pdf-ocr] the copy with text was not saved:', error instanceof Error ? (error as NodeJS.ErrnoException).code ?? error.name : typeof error)
      browser.showToast(t('browser.enregistrement-impossible'))
    })
  else {
    const text = ocr.text(tab.id)
    if (!text) return
    // `copy-page` names a page from 1; anything that is not one of the document's copies nothing.
    const copied = action === 'copy-all' ? joinedPages(text.pages) : typeof argument === 'number' ? text.pages[argument - 1] : undefined
    if (!copied) return
    void clipboard
      .writeText(copied)
      .then(() => browser.showToast(t('pdf-ocr.texte-copie')))
      .catch((error: unknown) => console.error('[pdf-ocr] the text was not copied:', error instanceof Error ? error.message : typeof error))
  }
}
