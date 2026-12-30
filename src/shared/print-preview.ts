// The print sheet ("Aperçu avant impression"): what can be chosen, how it is checked, and how it becomes what the engine is given. The interface is
// not trusted: the main process reads every setting again with `cleanPrintSettings`. Pure: the sheet and the main process read the same rules.

import { escapeHtml } from './html-escape'
import { PDF_MARGINS, pdfDateText, pdfSourceAddress, type PdfMargins } from './pdf-source'

export const PRINT_PAPERS = ['A4', 'A5', 'A3', 'Letter', 'Legal'] as const
export const PRINT_SCALES = [100, 90, 75, 50, 125, 150] as const
export const PRINT_MARGINS = ['normal', 'narrow', 'wide'] as const
export const PRINT_COPIES_MAX = 99
/** The longest text read from the field of the pages. */
export const PRINT_RANGE_MAX = 200
const PRINT_PAGE_MAX = 10_000

export type PrintPaper = (typeof PRINT_PAPERS)[number]
export type PrintScale = (typeof PRINT_SCALES)[number]

export interface PrintSettings {
  /** The system name of a printer; '' saves a PDF. */
  destination: string
  copies: number
  pages: 'all' | 'some'
  /** As typed, "1-2, 4": read only when `pages` is 'some'. */
  range: string
  landscape: boolean
  color: boolean
  paper: PrintPaper
  margins: PdfMargins
  scale: PrintScale
  duplex: boolean
  backgrounds: boolean
  headers: boolean
}

export interface PrinterChoice {
  name: string
  label: string
}

/** What the sheet is opened with. `mac`: the system takes one range of pages only for a printer (webContents.print on macOS). */
export interface PrintSheetRequest {
  id: string
  printers: PrinterChoice[]
  backgrounds: boolean
  margins: PdfMargins
  mac: boolean
}

export type PrintAction = 'print' | 'system' | 'cancel'

export type PrintPreviewReply = { ok: true; pages: number } | { ok: false }

export interface PrintRect {
  x: number
  y: number
  width: number
  height: number
}

export function defaultPrintSettings(request: Pick<PrintSheetRequest, 'printers' | 'backgrounds' | 'margins'>): PrintSettings {
  return { destination: request.printers[0]?.name ?? '', copies: 1, pages: 'all', range: '', landscape: false, color: true, paper: 'A4', margins: request.margins, scale: 100, duplex: false, backgrounds: request.backgrounds, headers: true }
}

/** "1-2, 4" as ranges of pages counted from 1; null when it is not one (empty, a letter, a page 0, a range backwards). */
export function parsePageRange(text: string): Array<{ from: number; to: number }> | null {
  if (text.length > PRINT_RANGE_MAX) return null
  const ranges: Array<{ from: number; to: number }> = []
  for (const part of text.split(',')) {
    const found = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part)
    if (!found) return null
    const from = Number(found[1])
    const to = found[2] === undefined ? from : Number(found[2])
    if (from < 1 || to < from || to > PRINT_PAGE_MAX) return null
    ranges.push({ from, to })
  }
  return ranges
}

/** Why the settings cannot be printed as they are; null when they can. */
export function printProblem(settings: PrintSettings, mac: boolean): 'range' | 'one-range' | null {
  if (settings.pages !== 'some') return null
  const ranges = parsePageRange(settings.range)
  if (!ranges) return 'range'
  return mac && settings.destination !== '' && ranges.length > 1 ? 'one-range' : null
}

const oneOf = <T>(list: readonly T[], value: unknown): value is T => (list as readonly unknown[]).includes(value)

/** The settings the interface sent, when every one of them is one the sheet offers and the destination is a printer that was listed. Null otherwise. */
export function cleanPrintSettings(raw: unknown, printers: readonly PrinterChoice[]): PrintSettings | null {
  if (typeof raw !== 'object' || raw === null) return null
  const s = raw as Record<string, unknown>
  const { destination, copies, pages, range, paper, margins, scale } = s
  if (typeof destination !== 'string' || (destination !== '' && !printers.some((printer) => printer.name === destination))) return null
  if (typeof copies !== 'number' || !Number.isInteger(copies) || copies < 1 || copies > PRINT_COPIES_MAX) return null
  if ((pages !== 'all' && pages !== 'some') || typeof range !== 'string' || range.length > PRINT_RANGE_MAX) return null
  if (!oneOf(PRINT_PAPERS, paper) || !oneOf(PRINT_MARGINS, margins) || !oneOf(PRINT_SCALES, scale)) return null
  const flags = ['landscape', 'color', 'duplex', 'backgrounds', 'headers'] as const
  if (flags.some((flag) => typeof s[flag] !== 'boolean')) return null
  return { destination, copies, pages, range, paper, margins, scale, landscape: s['landscape'] as boolean, color: s['color'] as boolean, duplex: s['duplex'] as boolean, backgrounds: s['backgrounds'] as boolean, headers: s['headers'] as boolean }
}

const LINE = "width:100%;box-sizing:border-box;padding:0 10mm;display:flex;justify-content:space-between;gap:8px;font:8px -apple-system,'Segoe UI',Arial,sans-serif;color:#555"
const CUT = 'min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis'

/** What `printToPDF` is given, for the preview and for « Enregistrer en PDF ». The title and the address are the page's: escaped. */
export function printPdfOptions(settings: PrintSettings, page: { title: string; url: string }, date: Date) {
  const address = pdfSourceAddress(page.url) ?? ''
  const ranges = settings.pages === 'some' ? parsePageRange(settings.range) : null
  return {
    displayHeaderFooter: settings.headers,
    headerTemplate: `<div style="${LINE}"><span style="${CUT}">${escapeHtml(page.title)}</span><span style="white-space:nowrap">${escapeHtml(pdfDateText(date))}</span></div>`,
    footerTemplate: `<div style="${LINE}"><span style="${CUT}">${escapeHtml(address)}</span><span style="white-space:nowrap"><span class="pageNumber"></span>/<span class="totalPages"></span></span></div>`,
    printBackground: settings.backgrounds,
    margins: { ...PDF_MARGINS[settings.margins] },
    pageSize: settings.paper,
    landscape: settings.landscape,
    scale: settings.scale / 100,
    pageRanges: ranges ? ranges.map((range) => (range.from === range.to ? `${range.from}` : `${range.from}-${range.to}`)).join(', ') : ''
  }
}

/** The margins of `webContents.print` are in pixels, 96 to the inch. */
const pixels = (inches: number): number => Math.round(inches * 96)

/** What `webContents.print` is given to print on a printer with no other box. */
export function printJobOptions(settings: PrintSettings, page: { title: string; url: string }) {
  const margins = PDF_MARGINS[settings.margins]
  const ranges = settings.pages === 'some' ? parsePageRange(settings.range) : null
  return {
    silent: true,
    deviceName: settings.destination,
    copies: settings.copies,
    collate: true,
    color: settings.color,
    landscape: settings.landscape,
    scaleFactor: settings.scale,
    pageSize: settings.paper,
    printBackground: settings.backgrounds,
    duplexMode: settings.duplex ? ('longEdge' as const) : ('simplex' as const),
    margins: { marginType: 'custom' as const, top: pixels(margins.top), bottom: pixels(margins.bottom), left: pixels(margins.left), right: pixels(margins.right) },
    ...(ranges ? { pageRanges: ranges.map((range) => ({ from: range.from - 1, to: range.to - 1 })) } : {}),
    ...(settings.headers ? { header: page.title, footer: pdfSourceAddress(page.url) ?? '' } : {})
  }
}

export type PrintJobOptions = ReturnType<typeof printJobOptions>

/** The number of pages of a PDF made by Chromium: its page objects are written as plain text. 0 when none is read. */
export function pdfPageCount(pdf: Uint8Array): number {
  return new TextDecoder('latin1').decode(pdf).match(/\/Type\s*\/Page(?![A-Za-z])/g)?.length ?? 0
}

/** Sheets of paper that come out: two pages a sheet on both sides, times the copies. A PDF has one "sheet" per page. */
export function sheetCount(pages: number, settings: Pick<PrintSettings, 'destination' | 'duplex' | 'copies'>): number {
  if (settings.destination === '') return pages
  return (settings.duplex ? Math.ceil(pages / 2) : pages) * settings.copies
}
