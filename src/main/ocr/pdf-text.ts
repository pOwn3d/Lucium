// Whether a PDF has text of its own, for the systems whose tools do not say it (Windows, Linux): text needs a font, so a document without any
// font dictionary is made of pictures. A font dictionary is written in the clear or packed in an object stream, which is opened here. Pure.

import { inflateSync } from 'node:zlib'

const FONT = /\/BaseFont|\/Type\s*\/Font(?![A-Za-z])/
// The dictionary of a stream holds no second /Type, so a look never runs into the next one: the whole document is scanned once.
const OBJECT_STREAM = /\/Type\s*\/ObjStm(?:(?!\/Type)[\s\S]){0,512}?stream\r?\n/g
/** The bounds of what is opened: a document is not trusted, and this runs in the main process. */
const STREAM_LIMIT = 16 * 1024 * 1024
const TOTAL_LIMIT = 64 * 1024 * 1024
const STREAMS_MAX = 4096

/** `unknown`: an object stream could not be opened (encrypted, another filter, over the bounds), so a font may be in it. */
export function pdfTextLayer(pdf: Buffer): 'text' | 'none' | 'unknown' {
  const raw = pdf.toString('latin1')
  if (FONT.test(raw)) return 'text'
  let opened = 0
  let streams = 0
  let end = 0
  let unknown = false
  for (const found of raw.matchAll(OBJECT_STREAM)) {
    const start = found.index + found[0].length
    if (++streams > STREAMS_MAX || opened >= TOTAL_LIMIT) return 'unknown'
    // A header inside the stream before: opening it would read the same bytes again, once for each such header. No byte is read twice.
    if (start <= end) {
      unknown = true
      continue
    }
    end = raw.indexOf('endstream', start)
    // No end for this one means none for those after it.
    if (end < 0) return 'unknown'
    try {
      const content = inflateSync(pdf.subarray(start, end), { maxOutputLength: STREAM_LIMIT })
      opened += content.length
      if (FONT.test(content.toString('latin1'))) return 'text'
    } catch {
      // Not an error of the person's: the answer says that the document could not be judged. What was tried counts as opened in full.
      opened += STREAM_LIMIT
      unknown = true
    }
  }
  return unknown ? 'unknown' : 'none'
}
