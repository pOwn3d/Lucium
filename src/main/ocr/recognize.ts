// The text of an image, read on this machine by the system (engines.ts): the bounds of what an engine is given and of what it answers, and the
// contract between the two. Nothing here keeps, writes or logs the image or its text.

import type { Language } from '@shared/i18n'

/** What an image may be: beyond these it is refused before any engine starts. The helpers check the same bounds (native/ocr-vision/main.swift). */
export const OCR_LIMITS = { bytes: 20 * 1024 * 1024, side: 10_000, pixels: 40_000_000, textBytes: 1024 * 1024 } as const

export type OcrFailure = 'empty' | 'not-png' | 'too-large' | 'no-language' | 'untrusted' | 'unavailable' | 'timeout' | 'failed'

/** A failure of the recognition, with its kind. Its message holds the kind only, never anything of the image or of its text. */
export class OcrError extends Error {
  constructor(readonly kind: OcrFailure) {
    super(`text recognition: ${kind}`)
    this.name = 'OcrError'
  }
}

/** A system's recognition: the text of a PNG already checked, empty when there is none. Rejects with an OcrError. */
export type OcrEngine = (png: Buffer, language: Language) => Promise<string>

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/** Throws unless `png` is a PNG within the bounds (its size on the disk, and the width and height its first chunk names). */
export function checkImage(png: Buffer): void {
  if (png.length === 0) throw new OcrError('empty')
  if (png.length > OCR_LIMITS.bytes) throw new OcrError('too-large')
  if (png.length < 24 || !png.subarray(0, 8).equals(PNG_SIGNATURE) || png.toString('latin1', 12, 16) !== 'IHDR') throw new OcrError('not-png')
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  if (width === 0 || height === 0) throw new OcrError('empty')
  if (width > OCR_LIMITS.side || height > OCR_LIMITS.side || width * height > OCR_LIMITS.pixels) throw new OcrError('too-large')
}

/** The text of `png` by `engine`, trimmed; empty when the image holds none. */
export async function recognize(png: Buffer, language: Language, engine: OcrEngine): Promise<string> {
  checkImage(png)
  let text: string
  try {
    text = await engine(png, language)
  } catch (error) {
    if (error instanceof OcrError) throw error
    console.warn('[ocr] the engine failed:', error instanceof Error ? error.name : typeof error)
    throw new OcrError('failed')
  }
  return text.trim()
}
