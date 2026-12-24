// The bytes of a local PDF, for main/ocr/pdf-ocr.ts: a `file:` address, a file that starts like a PDF, within the bound.

import { open } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { PDF_OCR_LIMITS, type PdfOcrRefusal } from '@shared/pdf-ocr'

/** A PDF that cannot be read at all: the person is told why. */
export class PdfRefused extends Error {
  constructor(readonly reason: PdfOcrRefusal) {
    super(reason)
  }
}

export async function readLocalPdf(url: string): Promise<Buffer | null> {
  if (!URL.canParse(url) || new URL(url).protocol !== 'file:') return null
  const address = new URL(url)
  address.hash = ''
  address.search = ''
  const file = await open(fileURLToPath(address), 'r')
  try {
    const stats = await file.stat()
    if (!stats.isFile() || stats.size < 5) return null
    const head = Buffer.alloc(5)
    await file.read(head, 0, 5, 0)
    if (head.toString('latin1') !== '%PDF-') return null
    if (stats.size > PDF_OCR_LIMITS.bytes) throw new PdfRefused('too-large')
    return await file.readFile()
  } finally {
    await file.close()
  }
}
