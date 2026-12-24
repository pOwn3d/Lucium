// The text of a scanned PDF (a document whose pages are pictures): its bounds, what the interface is shown of it, and the room it takes.
// The recognition itself is main/ocr/pdf-ocr.ts. Pure.

export const PDF_OCR_LIMITS = {
  /** A larger file is left alone (native/ocr-vision/pdf.swift checks the same bounds). */
  bytes: 64 * 1024 * 1024,
  pages: 500,
  /** Over this many pages, the person is asked before the recognition starts. */
  longPages: 50,
  /** For the estimate shown with that question: 0.3 to 0.7 s measured on Apple silicon, rounded up for slower machines. */
  secondsPerPage: 1,
  /** A page whose mean confidence is under this is said to be unclear. */
  unclearConfidence: 50,
  /** The tallest banner the interface may ask room for, in CSS pixels. */
  bannerHeight: 400
} as const

/** The languages the recognition can be asked for. */
export const PDF_OCR_LANGUAGES = ['fr', 'en', 'es'] as const
export type PdfOcrLanguage = (typeof PDF_OCR_LANGUAGES)[number]
export const isPdfOcrLanguage = (value: unknown): value is PdfOcrLanguage => (PDF_OCR_LANGUAGES as readonly unknown[]).includes(value)

/** Why a document cannot be read at all. */
export type PdfOcrRefusal = 'locked' | 'invalid' | 'too-large' | 'no-engine' | 'no-windows-ocr' | 'not-kept'
export type PdfOcrFailure = 'failed' | 'empty' | 'no-language' | 'no-language-data' | 'has-text' | PdfOcrRefusal

export interface PdfOcrState {
  /** offer: the banner proposes; confirm: a long document; reading; done: the text is in the panel; failed; impossible: this document cannot be read. */
  step: 'offer' | 'confirm' | 'reading' | 'done' | 'failed' | 'impossible'
  /** 0 while nothing of the document has been read (a PDF of a site, before and just after the click). */
  pages: number
  /** The page being read, from 1. */
  page?: number
  reason?: PdfOcrFailure
  /** With `done`: this system writes no copy with the text. */
  noCopy?: boolean
  /** The height the interface measured its banner at, in its CSS pixels (0: no banner). */
  height?: number
  /** With `done` in a narrow pane: the page is shown instead of its text. */
  view?: 'pdf'
}

export interface PdfOcrText {
  pages: string[]
  /** Numbers (from 1) of the pages whose text may be wrong. */
  unclear: number[]
  /** The language most of the text is in ("fr"), empty when it cannot be told. */
  language: string
}

export const PDF_OCR_ACTIONS = ['start', 'stop', 'dismiss', 'copy-all', 'copy-page', 'save', 'room', 'view', 'menu'] as const
export type PdfOcrAction = (typeof PDF_OCR_ACTIONS)[number]
export const isPdfOcrAction = (value: unknown): value is PdfOcrAction => (PDF_OCR_ACTIONS as readonly unknown[]).includes(value)

export const joinedPages = (pages: readonly string[]): string => pages.filter((text) => text !== '').join('\n\n')

/** In CSS pixels of the interface. */
export const PDF_OCR_BANNER_HEIGHT = 44
/** The banner of a narrow pane once the text is read: the switch between the PDF and its text. */
export const PDF_OCR_SWITCH_HEIGHT = 46
export const PDF_OCR_PANEL_WIDTH = 300
export const PDF_OCR_SPLIT_PANEL_WIDTH = 280
export const PDF_OCR_GAP = 6
/** Under this width of a pane, the text takes the place of the PDF instead of standing beside it. */
export const isPdfOcrNarrow = (width: number): boolean => width < 560

type Box = { x: number; y: number; width: number; height: number }

/** The room of the PDF once the banner (above it) and the panel of the text have their own; a height of 0 when the text takes all of it. */
export function pdfOcrRoom<B extends Box>(stage: B, state: PdfOcrState | undefined, scale: number, split = false): B {
  if (!state) return stage
  const narrow = isPdfOcrNarrow(stage.width / scale)
  const done = state.step === 'done'
  if (done && narrow && state.view !== 'pdf') return { ...stage, y: stage.y + stage.height, height: 0 }
  // Until the interface has measured it.
  const height = state.height ?? (!done ? PDF_OCR_BANNER_HEIGHT : narrow ? PDF_OCR_SWITCH_HEIGHT : 0)
  const top = height ? Math.round((height + PDF_OCR_GAP) * scale) : 0
  const side = done && !narrow ? Math.round(((split ? PDF_OCR_SPLIT_PANEL_WIDTH : PDF_OCR_PANEL_WIDTH) + PDF_OCR_GAP) * scale) : 0
  return { ...stage, y: stage.y + top, width: Math.max(0, stage.width - side), height: Math.max(0, stage.height - top) }
}
