import { describe, expect, it } from 'vitest'
import { isPdfOcrAction, isPdfOcrLanguage, isPdfOcrNarrow, PDF_OCR_SPLIT_PANEL_WIDTH, joinedPages, PDF_OCR_BANNER_HEIGHT, PDF_OCR_GAP, PDF_OCR_PANEL_WIDTH, pdfOcrRoom } from './pdf-ocr'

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

describe('the room of a scanned PDF in a narrow pane, or under a measured banner', () => {
  const pane = { x: 0, y: 0, width: 314, height: 500 }
  const wide = { x: 0, y: 0, width: 640, height: 500 }

  it('takes the height the banner was measured at', () => {
    expect(pdfOcrRoom(pane, { step: 'offer', pages: 0, height: 110 }, 1)).toEqual({ x: 0, y: 116, width: 314, height: 384 })
  })

  it('gives the whole pane to the text once read, and the page back under the switch', () => {
    expect(pdfOcrRoom(pane, { step: 'done', pages: 4 }, 1).height).toBe(0)
    expect(pdfOcrRoom(pane, { step: 'done', pages: 4, view: 'pdf' }, 1)).toEqual({ x: 0, y: 52, width: 314, height: 448 })
  })

  it('puts a warning above the page and the panel of a wide pane, narrower in a split view', () => {
    expect(pdfOcrRoom(wide, { step: 'done', pages: 4, height: 50 }, 1, true)).toEqual({ x: 0, y: 56, width: 640 - PDF_OCR_SPLIT_PANEL_WIDTH - PDF_OCR_GAP, height: 444 })
    expect(pdfOcrRoom(wide, { step: 'done', pages: 4, height: 0 }, 1, true)).toEqual({ x: 0, y: 0, width: 354, height: 500 })
  })

  it('calls a pane narrow under 560 px of the interface, whatever its zoom', () => {
    expect([isPdfOcrNarrow(559), isPdfOcrNarrow(560)]).toEqual([true, false])
    expect(pdfOcrRoom({ x: 0, y: 0, width: 1000, height: 500 }, { step: 'done', pages: 1 }, 2).height).toBe(0)
  })
})
