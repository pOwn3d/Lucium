// The wiring of the scanned PDFs (main/ocr/pdf-ocr.ts) to Electron, and the door of its buttons (channels `pdfOcrAction` and `pdfOcrText`).
// The interface says which tab and which button; neither is trusted: an action runs only for the tab on screen.

import { stat, writeFile } from 'node:fs/promises'
import { basename, extname, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, clipboard, dialog } from 'electron'
import { getLanguage, t } from '@shared/i18n'
import { activeTab } from '@shared/sidebar'
import type { RuntimeState, SidebarState, TabItem } from '@shared/model'
import { PLATFORM_FACTS, platformOf } from '@shared/platform'
import { isPdfOcrAction, isPdfOcrLanguage, joinedPages, type PdfOcrState, type PdfOcrText } from '@shared/pdf-ocr'
import { isBuiltApp } from '../runtime'
import { ocrHelperPath } from '../ocr/engines'
import { macPdfEngine } from '../ocr/pdf-engine'
import { readLocalPdf } from '../ocr/pdf-file'
import { PdfOcr } from '../ocr/pdf-ocr'

/** Null where the system cannot do it (only macOS for now). */
export function createPdfOcr(changed: (tabId: string, state: PdfOcrState | undefined) => void): PdfOcr | null {
  if (!PLATFORM_FACTS[platformOf(process.platform)].pdfText) return null
  const executable = ocrHelperPath({ built: isBuiltApp(), resourcesPath: process.resourcesPath, appPath: app.getAppPath() })
  return new PdfOcr({ engine: macPdfEngine(executable), read: readLocalPdf, changed })
}

export interface PdfOcrHost {
  snapshot(): { state: SidebarState; runtime: RuntimeState }
  isTabLocked(tab: Pick<TabItem, 'spaceId'>): boolean
  scannedPdfs(): PdfOcr | null
  showToast(message: string): void
}

/** The tab on screen, when it is the one named and it is not locked. */
function shown(browser: PdfOcrHost, tabId: unknown): TabItem | null {
  const tab = activeTab(browser.snapshot().state)
  return tab && tab.id === tabId && !browser.isTabLocked(tab) ? tab : null
}

export function pdfOcrText(browser: PdfOcrHost, tabId: unknown): PdfOcrText | null {
  const tab = shown(browser, tabId)
  return tab ? browser.scannedPdfs()?.text(tab.id) ?? null : null
}

/** The name proposed for the copy: the file's, with a word that tells it from the original. */
export function searchableCopyName(url: string): string {
  const path = fileURLToPath(url.split(/[?#]/)[0]!)
  return join(dirname(path), t('pdf-ocr.nom-de-la-copie', { name: basename(path, extname(path)) }) + '.pdf')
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
  const { canceled, filePath } = await dialog.showSaveDialog({ defaultPath: searchableCopyName(tab.url), filters: [{ name: 'PDF', extensions: ['pdf'] }] })
  if (canceled || !filePath) return
  // The original is never written over, whatever the box answered.
  if (await sameFile(filePath, fileURLToPath(tab.url.split(/[?#]/)[0]!))) return browser.showToast(t('pdf-ocr.pas-sur-l-original'))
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

export function runPdfOcrAction(browser: PdfOcrHost, tabId: unknown, action: unknown, argument: unknown): void {
  if (!isPdfOcrAction(action)) return
  const tab = shown(browser, tabId)
  const ocr = browser.scannedPdfs()
  if (!tab || !ocr) return
  if (action === 'start') void ocr.start(tab.id, isPdfOcrLanguage(argument) ? argument : getLanguage())
  else if (action === 'stop') ocr.stop(tab.id)
  else if (action === 'dismiss') ocr.dismiss(tab.id)
  else if (action === 'save')
    void save(browser, ocr, tab).catch((error: unknown) => {
      console.error('[pdf-ocr] the copy with text was not saved:', error instanceof Error ? error.message : typeof error)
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
