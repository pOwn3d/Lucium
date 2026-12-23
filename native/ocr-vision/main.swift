// Reads the text of one image with the system's text recognition (Vision), on this Mac: no network, nothing written on the disk, nothing logged.
// Standard input: the language of the interface on the first line ("fr", "en" or "es"), then the PNG in base64. Standard output, one line:
// "text <base64 of the UTF-8 text>" (empty when the image holds none) or "error <code>" (caller, invalid, failed). Run by src/main/ocr/engines.ts.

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

func run() {
  // THE GUARD for this helper, before anything is read: it reads for Lucium only (native/shared/caller.swift).
  guard verifiedCaller(adHoc: .carrierApplication) != nil else { return answer("error caller") }
  var input = Data()
  while let chunk = try? FileHandle.standardInput.read(upToCount: 1 << 16), !chunk.isEmpty {
    input.append(chunk)
    if input.count > inputLimit { return answer("error invalid") }
  }
  let lines = String(decoding: input, as: UTF8.self).split(separator: "\n")
  guard lines.count == 2, let preferred = languages[String(lines[0])], let png = Data(base64Encoded: String(lines[1])),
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
  let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
  answer("text " + Data(text.utf8).base64EncodedString())
}

run()
