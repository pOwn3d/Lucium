// A scanned PDF, on this Mac (PDFKit and Vision): whether it has a text layer, the text of one page, and a copy whose text can be selected.
// Everything goes through memory: no file is read or written here. Called by main.swift for the requests of src/main/ocr/pdf-engine.ts.

import CoreText
import Foundation
import NaturalLanguage
import PDFKit
import Vision

/// The bounds of src/main/ocr/pdf-ocr.ts, checked again here.
let pdfByteLimit = 64 * 1024 * 1024
let pdfPageLimit = 500
/// Longest side of a page drawn for the recognition, in pixels (about 250 dpi for an A4 sheet).
let pdfRenderSide: CGFloat = 3000
/// A scanned page may hold a few characters of its own (a stamp, a page number): under this it is still an image.
let pdfTextThreshold = 20
/// How many pages are looked at to say whether the document has a text layer.
let pdfCheckedPages = 5

enum PdfProblem: String, Error {
  case invalid, locked, failed
  case tooLarge = "too-large"
}

func openPdf(_ data: Data, pageLimit: Int = pdfPageLimit) throws -> PDFDocument {
  guard data.count <= pdfByteLimit else { throw PdfProblem.tooLarge }
  guard let document = PDFDocument(data: data) else { throw PdfProblem.invalid }
  guard !document.isLocked else { throw PdfProblem.locked }
  guard document.pageCount > 0 else { throw PdfProblem.invalid }
  guard document.pageCount <= pageLimit else { throw PdfProblem.tooLarge }
  return document
}

func pdfHasText(_ document: PDFDocument) -> Bool {
  (0..<min(document.pageCount, pdfCheckedPages)).contains { index in
    (document.page(at: index)?.string ?? "").filter { !$0.isWhitespace }.count >= pdfTextThreshold
  }
}

/// The size a page is shown at (its rotation included).
func shownSize(_ page: PDFPage) -> CGSize {
  let box = page.bounds(for: .cropBox)
  return page.rotation % 180 != 0 ? CGSize(width: box.height, height: box.width) : box.size
}

/// The page drawn over white, as the reader sees it.
func renderedPage(_ page: PDFPage) -> CGImage? {
  let size = shownSize(page)
  guard size.width >= 1, size.height >= 1 else { return nil }
  let scale = pdfRenderSide / max(size.width, size.height)
  let width = max(1, Int(size.width * scale))
  let height = max(1, Int(size.height * scale))
  guard let space = CGColorSpace(name: CGColorSpace.sRGB),
    let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
  else { return nil }
  context.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
  context.fill(CGRect(x: 0, y: 0, width: width, height: height))
  context.scaleBy(x: scale, y: scale)
  page.draw(with: .cropBox, to: context)
  return context.makeImage()
}

/// The lines Vision reads on a page, each with its box (0 to 1, from the bottom left).
func pdfLines(_ page: PDFPage, languages: [String]) throws -> [(text: String, confidence: Float, box: CGRect)] {
  guard let image = renderedPage(page) else { throw PdfProblem.invalid }
  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.usesLanguageCorrection = true
  request.recognitionLanguages = languages
  do {
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
  } catch {
    throw PdfProblem.failed
  }
  return (request.results ?? []).compactMap { seen in
    seen.topCandidates(1).first.map { (text: $0.string, confidence: $0.confidence, box: seen.boundingBox) }
  }
}

struct PdfPageText {
  let text: String
  /// Mean confidence of the lines, 0 to 100; 100 for a page without text (a blank page is not an unclear one).
  let confidence: Int
  /// The dominant language of the text ("fr"), "-" when it cannot be told.
  let language: String
}

func readPdfPage(_ document: PDFDocument, index: Int, languages: [String]) throws -> PdfPageText {
  guard index >= 0, index < document.pageCount, let page = document.page(at: index) else { throw PdfProblem.invalid }
  let lines = try pdfLines(page, languages: languages)
  let text = lines.map(\.text).joined(separator: "\n")
  let confidence = lines.isEmpty ? 100 : Int((lines.map { Double($0.confidence) }.reduce(0, +) / Double(lines.count)) * 100)
  return PdfPageText(text: text, confidence: confidence, language: NLLanguageRecognizer.dominantLanguage(for: text)?.rawValue ?? "-")
}

/// A copy of the document: each page drawn again, with the recognized text written invisibly over its place, so that it can be selected and
/// searched. The document given is not changed. Links and form fields of the original are drawn, no longer active.
/// (PDFKit's own `saveTextFromOCROption` added no text to a scanned page when tried, hence this.)
func searchableCopy(_ document: PDFDocument, languages: [String]) throws -> Data {
  let output = NSMutableData()
  guard let consumer = CGDataConsumer(data: output), let context = CGContext(consumer: consumer, mediaBox: nil, nil) else { throw PdfProblem.failed }
  for index in 0..<document.pageCount {
    guard let page = document.page(at: index) else { throw PdfProblem.invalid }
    let lines = try pdfLines(page, languages: languages)
    let size = shownSize(page)
    var box = CGRect(origin: .zero, size: size)
    context.beginPage(mediaBox: &box)
    context.saveGState()
    page.draw(with: .cropBox, to: context)
    context.restoreGState()
    context.setTextDrawingMode(.invisible)
    for line in lines {
      let height = line.box.height * size.height
      let font = CTFontCreateWithName("Helvetica" as CFString, max(1, height * 0.85), nil)
      let drawn = CTLineCreateWithAttributedString(NSAttributedString(string: line.text, attributes: [NSAttributedString.Key(kCTFontAttributeName as String): font]))
      let width = CGFloat(CTLineGetTypographicBounds(drawn, nil, nil, nil))
      guard width > 0 else { continue }
      // Stretched to the width of the line on the image, so that a selection covers its words.
      context.textMatrix = CGAffineTransform(scaleX: line.box.width * size.width / width, y: 1)
      context.textPosition = CGPoint(x: line.box.minX * size.width, y: line.box.minY * size.height + height * 0.2)
      CTLineDraw(drawn, context)
    }
    context.endPage()
  }
  context.closePDF()
  return output as Data
}
