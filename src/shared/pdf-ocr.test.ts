import { describe, expect, it } from 'vitest'
import { isPdfOcrAction, isPdfOcrLanguage, joinedPages, PDF_OCR_BANNER_HEIGHT, PDF_OCR_GAP, PDF_OCR_PANEL_WIDTH, pdfOcrRoom } from './pdf-ocr'

const stage = { x: 10, y: 40, width: 900, height: 600 }

describe('the room of a scanned PDF', () => {
  it('leaves the page whole without a state', () => expect(pdfOcrRoom(stage, undefined, 1)).toEqual(stage))
  it('takes the banner off the top, scaled with the interface', () => {
    const taken = (PDF_OCR_BANNER_HEIGHT + PDF_OCR_GAP) * 2
    for (const step of ['offer', 'confirm', 'reading', 'failed'] as const) expect(pdfOcrRoom(stage, { step, pages: 4 }, 2)).toEqual({ x: 10, y: 40 + taken, width: 900, height: 600 - taken })
  })
  it('takes the panel off the right once the text is there', () => {
    expect(pdfOcrRoom(stage, { step: 'done', pages: 4 }, 1)).toEqual({ ...stage, width: 900 - PDF_OCR_PANEL_WIDTH - PDF_OCR_GAP })
  })
  it('accepts only its own actions and languages, and joins the pages that hold text', () => {
    expect(['start', 'save', 'delete', 3].map(isPdfOcrAction)).toEqual([true, true, false, false])
    expect(['fr', 'de', undefined].map(isPdfOcrLanguage)).toEqual([true, false, false])
    expect(joinedPages(['a', '', 'b'])).toBe('a\n\nb')
  })
})
