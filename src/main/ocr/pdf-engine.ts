// The requests made of the macOS helper about a PDF (native/ocr-vision/pdf.swift): one run for one question, the document in the standard input.

import type { Language } from '@shared/i18n'
import { PDF_OCR_LIMITS, type PdfOcrRefusal } from '@shared/pdf-ocr'
import { isTrustedHelper } from '../helper-signature'
import { OCR_HELPER_IDENTIFIER, OCR_TIMEOUT_MS, runProgram, startEngine, type SpawnOcr } from './engines'
import { PdfRefused } from './pdf-file'
import { OCR_LIMITS, OcrError } from './recognize'

export interface PdfPage {
  text: string
  confidence: number
  language: string
}

export interface PdfEngine {
  check(pdf: Buffer, signal?: AbortSignal): Promise<{ pages: number; hasText: boolean }>
  page(pdf: Buffer, index: number, language: Language, signal?: AbortSignal): Promise<PdfPage>
  copy(pdf: Buffer, language: Language, signal?: AbortSignal): Promise<Buffer>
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
