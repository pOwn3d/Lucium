// Reads the text of one image with the system's text recognition (Vision), on this Mac: no network, nothing written on the disk, nothing logged.
// Standard input: the language of the interface on the first line ("fr", "en" or "es"), then the PNG in base64. Standard output, one line:
// "text <base64 of the UTF-8 text>" (empty when the image holds none) or "error <code>" (caller, invalid, failed). With "boxes" after the language,
// "boxes <base64 of a JSON list of [text, x, y, width, height]>", the places as shares of the picture from its top left corner. Run by src/main/ocr/engines.ts.

import Foundation
import ImageIO
import Vision

/// The languages of the interface, as Vision names them; the one of the interface comes first.
let languages = ["fr": "fr-FR", "en": "en-US", "es": "es-ES"]
/// The bounds of src/main/ocr/recognize.ts, checked again here: the helper does not take its caller's word for them.
let inputLimit = 32 * 1024 * 1024
let sideLimit = 10_000
let pixelLimit = 40_000_000

func answer(_ line: String) {
  FileHandle.standardOutput.write(Data((line + "\n").utf8))
}

/// The image drawn over white: black letters on a transparent ground would otherwise be read over black.
func flattened(_ image: CGImage) -> CGImage? {
  guard let space = CGColorSpace(name: CGColorSpace.sRGB),
    let context = CGContext(data: nil, width: image.width, height: image.height, bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
  else { return nil }
  let whole = CGRect(x: 0, y: 0, width: image.width, height: image.height)
  context.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
  context.fill(whole)
  context.draw(image, in: whole)
  return context.makeImage()
}

/// A PDF of the bound of pdf.swift in base64, and the line of its request.
let pdfInputLimit = pdfByteLimit / 3 * 4 + 1024

/// The requests about a PDF: "pdf-check", "pdf-page <index> <language>", "pdf-copy <language>", the document in base64 on the second line.
/// Answers: "pdf <pages> <0|1 has text>", "page <confidence> <language|-> <base64 text>", "copy <base64 document>".
func answerPdf(_ request: String, _ encoded: String) {
  let words = request.split(separator: " ").map(String.init)
  func order(_ language: String) -> [String]? {
    guard let preferred = languages[language] else { return nil }
    return [preferred] + languages.values.filter { $0 != preferred }.sorted()
  }
  do {
    guard let data = Data(base64Encoded: encoded) else { return answer("error invalid") }
    // The check takes any number of pages: a long document with text is not one to speak of (src/main/ocr/pdf-ocr.ts).
    let document = try openPdf(data, pageLimit: words == ["pdf-check"] ? Int.max : pdfPageLimit)
    if words == ["pdf-check"] {
      answer("pdf \(document.pageCount) \(pdfHasText(document) ? 1 : 0)")
    } else if words.count == 3, words[0] == "pdf-page", let index = Int(words[1]), let wanted = order(words[2]) {
      let page = try readPdfPage(document, index: index, languages: wanted)
      answer("page \(page.confidence) \(page.language) \(Data(page.text.utf8).base64EncodedString())")
    } else if words.count == 2, words[0] == "pdf-copy", let wanted = order(words[1]) {
      answer("copy " + (try searchableCopy(document, languages: wanted)).base64EncodedString())
    } else {
      answer("error invalid")
    }
  } catch {
    answer("error \((error as? PdfProblem)?.rawValue ?? "failed")")
  }
}

func run() {
  // THE GUARD for this helper, before anything is read: it reads for Lucium only (native/shared/caller.swift).
  guard verifiedCaller(adHoc: .carrierApplication) != nil else { return answer("error caller") }
  var input = Data()
  while let chunk = try? FileHandle.standardInput.read(upToCount: 1 << 16), !chunk.isEmpty {
    input.append(chunk)
    if input.count > pdfInputLimit { return answer("error invalid") }
  }
  let lines = String(decoding: input, as: UTF8.self).split(separator: "\n")
  if lines.count == 2, lines[0].hasPrefix("pdf-") { return answerPdf(String(lines[0]), String(lines[1])) }
  let first = lines.first.map { $0.split(separator: " ").map(String.init) } ?? []
  let boxes = first.count == 2 && first[1] == "boxes"
  guard input.count <= inputLimit, lines.count == 2, first.count == 1 || boxes, let preferred = languages[first[0]], let png = Data(base64Encoded: String(lines[1])),
    let source = CGImageSourceCreateWithData(png as CFData, nil),
    let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
    let width = properties[kCGImagePropertyPixelWidth] as? Int, let height = properties[kCGImagePropertyPixelHeight] as? Int,
    width > 0, height > 0, width <= sideLimit, height <= sideLimit, width * height <= pixelLimit,
    let decoded = CGImageSourceCreateImageAtIndex(source, 0, nil), let image = flattened(decoded)
  else { return answer("error invalid") }

  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.usesLanguageCorrection = true
  request.recognitionLanguages = [preferred] + languages.values.filter { $0 != preferred }.sorted()
  do {
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
  } catch {
    return answer("error failed")
  }
  if boxes {
    // Vision counts from the bottom left corner.
    let found: [[Any]] = (request.results ?? []).compactMap { observation in
      guard let text = observation.topCandidates(1).first?.string else { return nil }
      let box = observation.boundingBox
      return [text, box.minX, 1 - box.maxY, box.width, box.height]
    }
    guard let json = try? JSONSerialization.data(withJSONObject: found) else { return answer("error failed") }
    return answer("boxes " + json.base64EncodedString())
  }
  let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
  answer("text " + Data(text.utf8).base64EncodedString())
}

run()
