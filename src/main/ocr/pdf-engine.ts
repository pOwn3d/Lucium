// The requests about a scanned PDF, one engine per system: one run for one question, the document on the standard input, never a file.
// macOS: the helper (native/ocr-vision/pdf.swift). Windows: PowerShell (windows-pdf-script.ts). Linux: Poppler draws a page, a text engine reads
// it; both are programs of the system, never installed by Lucium.

import { accessSync, constants } from 'node:fs'
import type { Language } from '@shared/i18n'
import { PDF_OCR_LIMITS, type PdfOcrRefusal } from '@shared/pdf-ocr'
import { isTrustedHelper } from '../helper-signature'
import { OCR_HELPER_IDENTIFIER, OCR_TIMEOUT_MS, OCR_WINDOWS_START_MS, runProgram, startEngine, windowsProgram, type SpawnOcr } from './engines'
import { PdfRefused } from './pdf-file'
import { pdfTextLayer } from './pdf-text'
import { OCR_LIMITS, OcrError, recognize, type OcrEngine } from './recognize'
import { WINDOWS_PDF_SCRIPT } from './windows-pdf-script'

export interface PdfPage {
  text: string
  confidence: number
  language: string
}

export interface PdfEngine {
  /** `asked`: the person clicked. A lock is then looked for, and a document that cannot be judged is read rather than left alone. */
  check(pdf: Buffer, signal?: AbortSignal, asked?: boolean): Promise<{ pages: number; hasText: boolean }>
  page(pdf: Buffer, index: number, language: Language, signal?: AbortSignal): Promise<PdfPage>
  /** Absent where the system writes no copy with its text (only macOS does). */
  copy?(pdf: Buffer, language: Language, signal?: AbortSignal): Promise<Buffer>
}

/** The time of a page: the first recognition a newly built helper ever does was measured at 33 s on Apple silicon (the system loads its models),
 *  the next ones under 1 s. */
export const PDF_PAGE_TIMEOUT_MS = 120_000
/** The time of a copy: every page is read again. */
export const PDF_COPY_TIMEOUT_MS = 20 * 60_000
const ENVIRONMENT = ['HOME', 'TMPDIR', 'USER', 'LOGNAME'] as const
const base64Length = (bytes: number): number => Math.ceil(bytes / 3) * 4
/** A copy holds the document and its text: the document's bound and as much again. */
const COPY_OUTPUT_LIMIT = base64Length(PDF_OCR_LIMITS.bytes * 2) + 64
const PAGE_OUTPUT_LIMIT = base64Length(OCR_LIMITS.textBytes) + 64

const failed = (): never => {
  throw new OcrError('failed')
}

/** The bound on pages is not applied here: a long document with text is left alone, only a scanned one is told it is too long. */
export function parsePdfCheck(output: string): { pages: number; hasText: boolean } {
  const refused = /^error (locked|invalid|too-large)$/.exec(output.trim())
  if (refused) throw new PdfRefused(refused[1] as PdfOcrRefusal)
  const read = /^pdf (\d{1,6}) ([01])$/.exec(output.trim()) ?? failed()
  const pages = Number(read[1])
  if (pages < 1) failed()
  return { pages, hasText: read[2] === '1' }
}

export function parsePdfPage(output: string): PdfPage {
  const read = /^page (\d{1,3}) ([A-Za-z-]{1,12})(?: ([A-Za-z0-9+/]*={0,2}))?$/.exec(output.trim()) ?? failed()
  return { confidence: Math.min(100, Number(read[1])), language: read[2] === '-' ? '' : read[2]!, text: Buffer.from(read[3] ?? '', 'base64').toString('utf8').trim() }
}

export function parsePdfCopy(output: string): Buffer {
  const read = /^copy ([A-Za-z0-9+/]+={0,2})$/.exec(output.trim()) ?? failed()
  const copy = Buffer.from(read[1]!, 'base64')
  if (copy.subarray(0, 5).toString('latin1') !== '%PDF-') failed()
  return copy
}

export function macPdfEngine(
  executable: string,
  spawnEngine: SpawnOcr = startEngine,
  trusted: () => boolean = () => isTrustedHelper({ executable, identifier: OCR_HELPER_IDENTIFIER, adHoc: 'identifier' })
): PdfEngine {
  const ask = async (request: string, pdf: Buffer, outputLimit: number, timeoutMs: number, signal?: AbortSignal): Promise<string> => {
    if (pdf.length > PDF_OCR_LIMITS.bytes) throw new OcrError('too-large')
    if (!trusted()) throw new OcrError('untrusted')
    return runProgram({ file: executable, args: [], env: ENVIRONMENT }, `${request}\n${pdf.toString('base64')}\n`, spawnEngine, timeoutMs, outputLimit, signal)
  }
  return {
    check: async (pdf, signal) => parsePdfCheck(await ask('pdf-check', pdf, 64, OCR_TIMEOUT_MS, signal)),
    page: async (pdf, index, language, signal) => parsePdfPage(await ask(`pdf-page ${index} ${language}`, pdf, PAGE_OUTPUT_LIMIT, PDF_PAGE_TIMEOUT_MS, signal)),
    copy: async (pdf, language, signal) => parsePdfCopy(await ask(`pdf-copy ${language}`, pdf, COPY_OUTPUT_LIMIT, PDF_COPY_TIMEOUT_MS, signal))
  }
}

/** The one refusal of a document that holds text: nothing is proposed, whatever its number of pages. */
const HAS_TEXT = { pages: 1, hasText: true }

const tooLarge = (pdf: Buffer): void => {
  if (pdf.length > PDF_OCR_LIMITS.bytes) throw new OcrError('too-large')
}

export function windowsPdfEngine(spawnEngine: SpawnOcr = startEngine, systemRoot = process.env['SystemRoot'] ?? 'C:\\Windows'): PdfEngine {
  const ask = async (request: string, pdf: Buffer, outputLimit: number, signal?: AbortSignal): Promise<string> => {
    tooLarge(pdf)
    return runProgram(windowsProgram(systemRoot, WINDOWS_PDF_SCRIPT), `${request}\n${pdf.toString('base64')}\n`, spawnEngine, OCR_WINDOWS_START_MS + PDF_PAGE_TIMEOUT_MS, outputLimit, signal)
  }
  return {
    check: async (pdf, signal, asked) => {
      const layer = pdfTextLayer(pdf)
      if (layer === 'text' && !asked) return HAS_TEXT
      try {
        const read = parsePdfCheck(await ask('pdf-check', pdf, 64, signal))
        // A document that could not be judged is not said to be a picture on Lucium's own initiative.
        return layer === 'text' || (layer === 'unknown' && !asked) ? HAS_TEXT : read
      } catch (error) {
        if (error instanceof OcrError && error.kind === 'unavailable') {
          if (layer === 'text') return HAS_TEXT
          throw new PdfRefused('no-windows-ocr')
        }
        throw error
      }
    },
    page: async (pdf, index, language, signal) => {
      const output = await ask(`pdf-page ${index} ${language}`, pdf, PAGE_OUTPUT_LIMIT, signal)
      if (output.trim() === 'error no-language') throw new OcrError('no-language')
      return parsePdfPage(output)
    }
  }
}

const executable = (path: string): boolean => {
  try {
    accessSync(path, constants.X_OK)
    return true
  } catch {
    // Not there, or not a program: the next folder is looked at.
    return false
  }
}

/** A program of Poppler where a distribution or a local build puts it. Never one found on the PATH (the rule of Tesseract, engines.ts). */
export function popplerProgram(name: string, present: (file: string) => boolean = executable): string | null {
  return ['/usr/bin', '/usr/local/bin'].map((folder) => `${folder}/${name}`).find(present) ?? null
}

/** The long side of a drawn page, in pixels (some 250 dots per inch for A4). */
const DRAWN_SIDE = 3000
const POPPLER_ENVIRONMENT = ['HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'XDG_DATA_HOME', 'XDG_DATA_DIRS', 'FONTCONFIG_PATH'] as const

/** `text`: the reading of an image on this system (Tesseract), null when there is none. `ready`: whether that reading can start now. */
export function linuxPdfEngine(text: OcrEngine | null, find: (name: string) => string | null = popplerProgram, spawnEngine: SpawnOcr = startEngine, ready: () => boolean = () => true): PdfEngine {
  const run = async (name: string, args: readonly string[], pdf: Buffer, outputLimit: number, signal?: AbortSignal): Promise<Buffer> => {
    tooLarge(pdf)
    const file = find(name)
    if (!file) throw new OcrError('unavailable')
    return Buffer.from(await runProgram({ file, args, env: POPPLER_ENVIRONMENT }, pdf, spawnEngine, PDF_PAGE_TIMEOUT_MS, outputLimit, signal), 'latin1')
  }
  return {
    check: async (pdf, signal, asked) => {
      const layer = pdfTextLayer(pdf)
      if (layer === 'text' && !asked) return HAS_TEXT
      if (!text || !ready() || !find('pdfinfo') || !find('pdftoppm')) {
        // Nothing opens it here: fonts in the clear only speak for a document that is not locked.
        if ((layer === 'text' && !pdf.includes('/Encrypt')) || (layer === 'unknown' && !asked)) return HAS_TEXT
        throw new PdfRefused('no-engine')
      }
      let output: string
      try {
        output = (await run('pdfinfo', ['-'], pdf, 64 * 1024, signal)).toString('utf8')
      } catch (error) {
        // pdfinfo only says why on its error output, which is not read: an encrypted document it cannot open asks for a password.
        if (error instanceof OcrError && error.kind === 'failed') throw new PdfRefused(pdf.includes('/Encrypt') ? 'locked' : 'invalid')
        throw error
      }
      const pages = Number(/^Pages:\s+(\d{1,6})$/m.exec(output)?.[1] ?? failed())
      if (pages < 1) failed()
      return layer === 'text' || (layer === 'unknown' && !asked) ? HAS_TEXT : { pages, hasText: false }
    },
    page: async (pdf, index, language, signal) => {
      if (!text) throw new OcrError('unavailable')
      const number = String(index + 1)
      const png = await run('pdftoppm', ['-f', number, '-l', number, '-singlefile', '-scale-to', String(DRAWN_SIDE), '-png', '-'], pdf, OCR_LIMITS.bytes, signal)
      return { text: await recognize(png, language, text), confidence: 100, language: '' }
    }
  }
}
