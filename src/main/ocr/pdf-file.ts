// The bytes of a PDF, for main/ocr/pdf-ocr.ts: a `file:` address or the document a tab holds, one that starts like a PDF, within the bound.

import { open } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { PDF_OCR_LIMITS, type PdfOcrRefusal } from '@shared/pdf-ocr'
import type { CachedPdf } from '../engine/cached-pdf'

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

/** The PDF a tab shows, from what its page took from the cache; null when the page is not a PDF. */
export async function readWebPdf(page: { cachedPdf?(maxBytes: number): Promise<CachedPdf | null> } | undefined): Promise<Buffer | null> {
  const answer = await page?.cachedPdf?.(PDF_OCR_LIMITS.bytes)
  if (!answer) return null
  if (answer.kind !== 'bytes') throw new PdfRefused(answer.kind)
  if (answer.bytes.subarray(0, 5).toString('latin1') !== '%PDF-') return null
  if (answer.bytes.length > PDF_OCR_LIMITS.bytes) throw new PdfRefused('too-large')
  return answer.bytes
}
