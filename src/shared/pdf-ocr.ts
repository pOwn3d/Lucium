// The text of a scanned PDF (a local file whose pages are pictures): its bounds, what the interface is shown of it, and the room it takes.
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
  unclearConfidence: 50
} as const

/** The languages the recognition can be asked for. */
export const PDF_OCR_LANGUAGES = ['fr', 'en', 'es'] as const
export type PdfOcrLanguage = (typeof PDF_OCR_LANGUAGES)[number]
export const isPdfOcrLanguage = (value: unknown): value is PdfOcrLanguage => (PDF_OCR_LANGUAGES as readonly unknown[]).includes(value)

/** Why a document cannot be read at all. */
export type PdfOcrRefusal = 'locked' | 'invalid' | 'too-large'
export type PdfOcrFailure = 'failed' | 'empty' | PdfOcrRefusal

export interface PdfOcrState {
  /** offer: the banner proposes; confirm: a long document; reading; done: the text is in the panel; failed; impossible: this document cannot be read. */
  step: 'offer' | 'confirm' | 'reading' | 'done' | 'failed' | 'impossible'
  pages: number
  /** The page being read, from 1. */
  page?: number
  reason?: PdfOcrFailure
}

export interface PdfOcrText {
  pages: string[]
  /** Numbers (from 1) of the pages whose text may be wrong. */
  unclear: number[]
  /** The language most of the text is in ("fr"), empty when it cannot be told. */
  language: string
}

export const PDF_OCR_ACTIONS = ['start', 'stop', 'dismiss', 'copy-all', 'copy-page', 'save'] as const
export type PdfOcrAction = (typeof PDF_OCR_ACTIONS)[number]
export const isPdfOcrAction = (value: unknown): value is PdfOcrAction => (PDF_OCR_ACTIONS as readonly unknown[]).includes(value)

export const joinedPages = (pages: readonly string[]): string => pages.filter((text) => text !== '').join('\n\n')

/** In CSS pixels of the interface. */
export const PDF_OCR_BANNER_HEIGHT = 44
export const PDF_OCR_PANEL_WIDTH = 300
export const PDF_OCR_GAP = 6

type Box = { x: number; y: number; width: number; height: number }

/** The room of the PDF once the banner (above it) or the panel of the text (at its right) has its own. */
export function pdfOcrRoom<B extends Box>(stage: B, state: PdfOcrState | undefined, scale: number): B {
  if (!state) return stage
  if (state.step === 'done') {
    const taken = Math.round((PDF_OCR_PANEL_WIDTH + PDF_OCR_GAP) * scale)
    return { ...stage, width: Math.max(0, stage.width - taken) }
  }
  const taken = Math.round((PDF_OCR_BANNER_HEIGHT + PDF_OCR_GAP) * scale)
  return { ...stage, y: stage.y + taken, height: Math.max(0, stage.height - taken) }
}
