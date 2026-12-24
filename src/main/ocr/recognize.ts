// The text of an image, read on this machine by the system (engines.ts): the bounds of what an engine is given and of what it answers, and the
// contract between the two. Nothing here keeps, writes or logs the image or its text.

import type { Language } from '@shared/i18n'

/** What an image may be: beyond these it is refused before any engine starts. The helpers check the same bounds (native/ocr-vision/main.swift). */
export const OCR_LIMITS = { bytes: 20 * 1024 * 1024, side: 10_000, pixels: 40_000_000, textBytes: 1024 * 1024 } as const

export type OcrFailure = 'empty' | 'not-png' | 'too-large' | 'no-language' | 'no-language-data' | 'not-installed' | 'untrusted' | 'unavailable' | 'timeout' | 'failed'

/** A failure of the recognition, with its kind. Its message holds the kind only, never anything of the image or of its text. */
export class OcrError extends Error {
  constructor(readonly kind: OcrFailure) {
    super(`text recognition: ${kind}`)
    this.name = 'OcrError'
  }
}

/** A system's recognition: the text of a PNG already checked, empty when there is none. Rejects with an OcrError. */
export type OcrEngine = (png: Buffer, language: Language) => Promise<string>

/** A line of the picture: its words, and its place as shares (0 to 1) of the picture, from its top left corner. */
export interface OcrLine {
  text: string
  x: number
  y: number
  width: number
  height: number
}

/** The same recognition, line by line with their places. */
export type OcrLineEngine = (png: Buffer, language: Language) => Promise<OcrLine[]>

/** The most lines read from one picture. */
export const OCR_LINES_MAX = 500

/** What an engine answered for the lines, checked: a list of [text, x, y, width, height]; anything else fails. Places are kept inside the picture. */
export function linesOfAnswer(raw: unknown): OcrLine[] {
  if (!Array.isArray(raw)) throw new OcrError('failed')
  const lines: OcrLine[] = []
  for (const entry of raw as unknown[]) {
    if (!Array.isArray(entry) || entry.length !== 5 || typeof entry[0] !== 'string' || !entry.slice(1).every((n) => typeof n === 'number' && Number.isFinite(n))) throw new OcrError('failed')
    const [text, x, y, width, height] = entry as [string, number, number, number, number]
    const left = Math.min(1, Math.max(0, x))
    const top = Math.min(1, Math.max(0, y))
    const line = { text: text.trim(), x: left, y: top, width: Math.min(1 - left, Math.max(0, width)), height: Math.min(1 - top, Math.max(0, height)) }
    if (line.text) lines.push(line)
    if (lines.length >= OCR_LINES_MAX) break
  }
  return lines
}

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

async function read<Result>(png: Buffer, language: Language, engine: (png: Buffer, language: Language) => Promise<Result>): Promise<Result> {
  checkImage(png)
  try {
    return await engine(png, language)
  } catch (error) {
    if (error instanceof OcrError) throw error
    console.warn('[ocr] the engine failed:', error instanceof Error ? error.name : typeof error)
    throw new OcrError('failed')
  }
}

/** The text of `png` by `engine`, trimmed; empty when the image holds none. */
export async function recognize(png: Buffer, language: Language, engine: OcrEngine): Promise<string> {
  return (await read(png, language, engine)).trim()
}

/** The lines of `png` by `engine`, within the same bounds. */
export const recognizeLines = (png: Buffer, language: Language, engine: OcrLineEngine): Promise<OcrLine[]> => read(png, language, engine)
