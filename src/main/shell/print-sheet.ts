// The print sheet of one window: it makes the preview of the page on screen with the settings of the sheet, places the preview over the sheet, then
// prints, saves a PDF or hands over to the box of the system. The interface is not trusted: every answer is checked against the sheet that is open.

import type { OverlayRequest } from '@shared/ipc'
import { t } from '@shared/i18n'
import { cleanPrintSettings, pdfPageCount, printJobOptions, printPdfOptions, printProblem, type PrinterChoice, type PrintPreviewReply, type PrintRect, type PrintSheetRequest } from '@shared/print-preview'
import type { PdfMargins } from '@shared/pdf-source'
import { logPage } from '@shared/url'
import type { Bounds, Page } from '../engine/types'
import type { PdfPreview } from './pdf-preview'

export interface PrintTarget {
  tabId: string
  url: string
  title: string
  private: boolean
  page: Page
}

export interface PrintSheetDeps {
  /** The page on screen, or null. */
  target(): PrintTarget | null
  settings(): { pdfBackground: boolean; pdfMargins: PdfMargins }
  mac: boolean
  open(request: OverlayRequest): void
  /** The panel open in this window. */
  shown(): OverlayRequest | null
  close(): void
  createPreview(): PdfPreview
  /** Where the layer of panels is in the window, and its zoom: the sheet gives rectangles in its own CSS pixels. */
  layer(): { x: number; y: number; zoom: number }
  layout(): void
  remove(view: PdfPreview['view']): void
  savePdf(target: PrintTarget, pdf: () => Promise<Uint8Array>): Promise<void>
  toast(message: string): void
}

interface Job {
  request: PrintSheetRequest
  target: PrintTarget
  preview: PdfPreview | null
  rect: PrintRect | null
  /** The last preview asked for: an older one that ends later is not shown. */
  asked: number
  ready: boolean
}

export class PrintSheet {
  private job: Job | null = null
  private opening = false
  private count = 0

  constructor(private readonly deps: PrintSheetDeps) {}

  /** Opens the sheet on the page on screen. False when it cannot be shown here: the caller then opens the box of the system. */
  async open(): Promise<boolean> {
    if (this.opening || this.job) return true
    const target = this.deps.target()
    if (!target) return false
    this.opening = true
    try {
      const printers = await this.printersOf(target.page)
      // The person moved to another page while the system listed its printers: nothing opens over it.
      if (this.deps.target()?.tabId !== target.tabId) return true
      const { pdfBackground, pdfMargins } = this.deps.settings()
      const request: PrintSheetRequest = { id: `print-${++this.count}`, printers, backgrounds: pdfBackground, margins: pdfMargins, mac: this.deps.mac }
      this.job = { request, target, preview: null, rect: null, asked: 0, ready: false }
      this.deps.open({ panel: 'print', request })
      const open = this.deps.shown()
      if (open?.panel === 'print' && open.request.id === request.id) return true
      this.job = null
      return false
    } finally {
      this.opening = false
    }
  }

  private async printersOf(page: Page): Promise<PrinterChoice[]> {
    try {
      return await page.printers()
    } catch (error) {
      // No list of printers: the sheet says none was found, and saving a PDF still works.
      console.warn('[print] the printers could not be listed:', error)
      return []
    }
  }

  /** Makes the preview for these settings. */
  async preview(id: unknown, raw: unknown): Promise<PrintPreviewReply> {
    const job = this.jobOf(id)
    const settings = job && cleanPrintSettings(raw, job.request.printers)
    // The preview shows the pages of the range even when a printer would refuse two of them.
    if (!job || !settings || printProblem(settings, false) !== null) return { ok: false }
    const asked = ++job.asked
    job.ready = false
    this.deps.layout()
    try {
      const pdf = await job.target.page.printToPdf(printPdfOptions(settings, job.target, new Date()))
      if (this.job !== job || asked !== job.asked) return { ok: false }
      if (!job.preview) {
        job.preview = this.deps.createPreview()
        job.preview.onEscape(() => this.deps.close())
      }
      await job.preview.show(pdf, { grayscale: settings.destination !== '' && !settings.color })
      if (this.job !== job || asked !== job.asked) return { ok: false }
      job.ready = true
      this.deps.layout()
      return { ok: true, pages: pdfPageCount(pdf) }
    } catch (error) {
      console.error(`[print] no preview of a page of ${logPage(job.target.url, job.target.private)}:`, error)
      return { ok: false }
    }
  }

  /** Where the sheet draws the preview, or null while it shows a message of its own there. */
  place(id: unknown, rect: unknown): void {
    const job = this.jobOf(id)
    if (!job) return
    job.rect = cleanRect(rect)
    this.deps.layout()
  }

  /** The view of the preview and its place in the window, for the layout to stack above the sheet; null when there is nothing to show. */
  view(): { view: PdfPreview['view']; bounds: Bounds } | null {
    const job = this.job
    if (!job?.preview) return null
    if (!job.ready || !job.rect) {
      this.deps.remove(job.preview.view)
      return null
    }
    const { x, y, zoom } = this.deps.layer()
    const r = job.rect
    return { view: job.preview.view, bounds: { x: Math.round(x + r.x * zoom), y: Math.round(y + r.y * zoom), width: Math.round(r.width * zoom), height: Math.round(r.height * zoom) } }
  }

  /** The answer of the sheet. */
  async act(id: unknown, action: unknown, raw: unknown): Promise<void> {
    const job = this.jobOf(id)
    if (!job) return
    if (action === 'cancel') return this.deps.close()
    if (action !== 'print' && action !== 'system') return
    const { target } = job
    const current = this.deps.target()
    // Another page is on screen, or the tab moved to another address: what was previewed is not what would be printed.
    if (current?.tabId !== target.tabId || current.url !== target.url) return this.deps.close()
    if (action === 'system') {
      this.deps.close()
      return target.page.print()
    }
    const settings = cleanPrintSettings(raw, job.request.printers)
    if (!settings || printProblem(settings, job.request.mac) !== null) return
    this.deps.close()
    if (settings.destination === '') return this.deps.savePdf(target, () => target.page.printToPdf(printPdfOptions(settings, target, new Date())))
    const failure = await target.page.printTo(printJobOptions(settings, target))
    if (failure === null) return
    console.error(`[print] printing a page of ${logPage(target.url, target.private)} failed: ${failure}`)
    this.deps.toast(t('print-sheet.echec'))
  }

  /** The sheet is gone, however it was closed: the preview goes with it. */
  end(): void {
    const job = this.job
    this.job = null
    if (!job?.preview) return
    this.deps.remove(job.preview.view)
    job.preview.destroy()
  }

  private jobOf(id: unknown): Job | null {
    return this.job && this.job.request.id === id ? this.job : null
  }
}

/** A rectangle the sheet sent, when it is one: finite numbers, inside any screen. */
function cleanRect(raw: unknown): PrintRect | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { x, y, width, height } = raw as Record<string, unknown>
  const fits = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 20_000
  return fits(x) && fits(y) && fits(width) && fits(height) && width >= 1 && height >= 1 ? { x, y, width, height } : null
}
