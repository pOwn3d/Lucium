// The scanned PDFs of a window's tabs: which one is an image, and the reading of its text, page by page, only when asked. Local files only
// (nothing is asked of a site). The text of a document that was read is kept in memory as long as the window lives, so that it is not proposed
// again; nothing of a document, of its text or of its path is written or logged.

import { createHash } from 'node:crypto'
import type { Language } from '@shared/i18n'
import { PDF_OCR_LIMITS, type PdfOcrState, type PdfOcrText } from '@shared/pdf-ocr'
import type { PdfEngine } from './pdf-engine'
import { PdfRefused } from './pdf-file'

export interface PdfOcrDeps {
  engine: PdfEngine
  /** The bytes of the local file of an address; null when it is not a local PDF within the bounds. */
  read(url: string): Promise<Buffer | null>
  /** The state of a tab changed (undefined: nothing to show). */
  changed(tabId: string, state: PdfOcrState | undefined): void
}

interface Entry {
  url: string
  state?: PdfOcrState
  run?: AbortController
  text?: PdfOcrText
  language?: Language
  /** Of the bytes that were looked at: what a document that was read is remembered by. */
  digest?: string
}

const digestOf = (pdf: Buffer): string => createHash('sha256').update(pdf).digest('hex')
const kindOf = (error: unknown): string => (error instanceof Error ? error.message : typeof error)

export class PdfOcr {
  private readonly tabs = new Map<string, Entry>()
  /** The documents the person asked not to be proposed again, for as long as the window lives. */
  private readonly dismissed = new Set<string>()

  private readonly recognized = new Map<string, { text: PdfOcrText; language: Language; pages: number }>()

  constructor(private readonly deps: PdfOcrDeps) {}

  private set(tabId: string, entry: Entry, state: PdfOcrState | undefined): void {
    entry.state = state
    this.deps.changed(tabId, state)
  }

  forget(tabId: string): void {
    const entry = this.tabs.get(tabId)
    if (!entry) return
    entry.run?.abort()
    this.tabs.delete(tabId)
    if (entry.state) this.deps.changed(tabId, undefined)
  }

  /** A document finished loading in a tab: says whether it is a PDF without text. Recognizes nothing. */
  async look(tabId: string, url: string): Promise<void> {
    const same = this.tabs.get(tabId)
    if (same?.url === url) {
      // Reloading a document whose panel was closed brings its text back.
      if (!same.state && same.text && same.digest) this.restore(tabId, same)
      return
    }
    this.forget(tabId)
    if (!url.startsWith('file:') || this.dismissed.has(url)) return
    const entry: Entry = { url }
    this.tabs.set(tabId, entry)
    try {
      const pdf = await this.deps.read(url)
      if (!pdf) return
      entry.digest = digestOf(pdf)
      if (this.tabs.get(tabId) !== entry || this.restore(tabId, entry)) return
      const found = await this.deps.engine.check(pdf)
      if (this.tabs.get(tabId) !== entry || found.hasText) return
      if (found.pages > PDF_OCR_LIMITS.pages) throw new PdfRefused('too-large')
      this.set(tabId, entry, { step: 'offer', pages: found.pages })
    } catch (error) {
      if (error instanceof PdfRefused) {
        if (this.tabs.get(tabId) === entry) this.set(tabId, entry, { step: 'impossible', pages: 0, reason: error.reason })
        return
      }
      // No helper, or a file that went away: nothing is known of the document, the viewer shows it as before.
      console.warn('[pdf-ocr] a PDF could not be looked at:', kindOf(error))
    }
  }

  /** The text of a document already read, back in the panel without the banner; false when there is none. */
  private restore(tabId: string, entry: Entry): boolean {
    const known = entry.digest ? this.recognized.get(entry.digest) : undefined
    if (!known) return false
    entry.text = known.text
    entry.language = known.language
    this.set(tabId, entry, { step: 'done', pages: known.pages })
    return true
  }

  async start(tabId: string, language: Language): Promise<void> {
    const entry = this.tabs.get(tabId)
    const state = entry?.state
    if (!entry || !state || state.step === 'reading' || state.step === 'impossible') return
    const { pages } = state
    if (pages > PDF_OCR_LIMITS.longPages && state.step === 'offer') return this.set(tabId, entry, { step: 'confirm', pages })
    const run = new AbortController()
    entry.run = run
    entry.text = undefined
    entry.language = language
    const stopped = (): boolean => run.signal.aborted || this.tabs.get(tabId) !== entry
    try {
      this.set(tabId, entry, { step: 'reading', pages, page: 1 })
      const pdf = await this.deps.read(entry.url)
      if (!pdf) throw new Error('the file cannot be read')
      const text: PdfOcrText = { pages: [], unclear: [], language: '' }
      const languages = new Map<string, number>()
      for (let index = 0; index < pages; index++) {
        if (stopped()) return
        this.set(tabId, entry, { step: 'reading', pages, page: index + 1 })
        const page = await this.deps.engine.page(pdf, index, language, run.signal)
        text.pages.push(page.text)
        if (page.confidence < PDF_OCR_LIMITS.unclearConfidence) text.unclear.push(index + 1)
        if (page.language) languages.set(page.language, (languages.get(page.language) ?? 0) + page.text.length)
      }
      if (stopped()) return
      if (text.pages.every((page) => page === '')) return this.set(tabId, entry, { step: 'failed', pages, reason: 'empty' })
      text.language = [...languages].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
      entry.text = text
      entry.digest = digestOf(pdf)
      this.recognized.set(entry.digest, { text, language, pages })
      this.set(tabId, entry, { step: 'done', pages })
    } catch (error) {
      if (stopped()) return
      console.warn('[pdf-ocr] the text of a PDF was not read:', kindOf(error))
      this.set(tabId, entry, { step: 'failed', pages, reason: 'failed' })
    }
  }

  stop(tabId: string): void {
    const entry = this.tabs.get(tabId)
    if (!entry?.state || (entry.state.step !== 'reading' && entry.state.step !== 'confirm')) return
    entry.run?.abort()
    if (this.restore(tabId, entry)) return
    this.set(tabId, entry, { step: 'offer', pages: entry.state.pages })
  }

  /** « Ne plus proposer » (this document is not proposed again), and the closing of the panel (its text stays, a reload brings it back). */
  dismiss(tabId: string): void {
    const entry = this.tabs.get(tabId)
    if (!entry) return
    if (entry.state?.step === 'done') return this.set(tabId, entry, undefined)
    this.dismissed.add(entry.url)
    entry.run?.abort()
    entry.text = undefined
    this.set(tabId, entry, undefined)
  }

  text(tabId: string): PdfOcrText | null {
    return this.tabs.get(tabId)?.text ?? null
  }

  /** A copy of the document whose text can be selected; null when there is no recognized text to speak of. */
  async copy(tabId: string): Promise<Buffer | null> {
    const entry = this.tabs.get(tabId)
    if (!entry?.text || !entry.language) return null
    const pdf = await this.deps.read(entry.url)
    if (!pdf) throw new Error('the file cannot be read')
    return this.deps.engine.copy(pdf, entry.language)
  }
}
