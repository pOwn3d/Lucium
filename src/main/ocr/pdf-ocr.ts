// The scanned PDFs of a window's tabs: which one is an image, and the reading of its text, page by page, only when asked. A local file is looked
// at when it loads. A PDF a site sent is not: nothing of it is read before the person clicks, then it is taken back from the cache (no request
// of Lucium's; see engine/cached-pdf.ts). The text of a document that was read is kept in memory as
// long as the window lives, so that it is not proposed again (not for a private tab); nothing of a document, its text or its path is written or logged.

import { createHash } from 'node:crypto'
import type { Language } from '@shared/i18n'
import { PDF_OCR_LIMITS, type PdfOcrState, type PdfOcrText } from '@shared/pdf-ocr'
import type { PdfEngine } from './pdf-engine'
import { PdfRefused } from './pdf-file'
import { OcrError } from './recognize'

export interface PdfOcrDeps {
  engine: PdfEngine
  /** The bytes of the PDF at an address, shown by a tab; null when it is no PDF; throws PdfRefused when it cannot be read. */
  read(url: string, tabId: string): Promise<Buffer | null>
  /** Whether the tab shows a PDF, for the address of a site: nothing of the document is read. */
  shows(url: string, tabId: string): Promise<boolean>
  /** A tab whose documents are not remembered (a private tab). */
  ephemeral?(tabId: string): boolean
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
/** The host of a site's address; empty for a file, which has none to remember. */
const siteOf = (url: string): string => (!url.startsWith('file:') && URL.canParse(url) ? new URL(url).host : '')
/** What the log says of a failure: never its message, which holds the path of the file for an error of the system. */
const kindOf = (error: unknown): string => {
  if (error instanceof OcrError) return error.kind
  return error instanceof Error ? (error as NodeJS.ErrnoException).code ?? error.name : typeof error
}

export class PdfOcr {
  private readonly tabs = new Map<string, Entry>()
  /** The documents the person asked not to be proposed again, for as long as the window lives. */
  private readonly dismissed = new Set<string>()

  /** The sites the person asked not to be proposed again, as long as the window lives. */
  private readonly dismissedSites = new Set<string>()

  private readonly recognized = new Map<string, { text: PdfOcrText; language: Language; pages: number }>()

  constructor(private readonly deps: PdfOcrDeps) {}

  private set(tabId: string, entry: Entry, state: PdfOcrState | undefined): void {
    // The next page of a reading keeps the banner as it was measured: it must not jump.
    if (state && entry.state?.step === state.step && state.height === undefined) {
      const { height, view } = entry.state
      state = { ...state, ...(height === undefined ? {} : { height }), ...(view && state.step === 'done' ? { view } : {}) }
    }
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
    const local = url.startsWith('file:')
    // A document that could not be read is looked at again on a reload: a program may have been installed. Nothing of a site's is kept across
    // one: the address may answer with another document, which is not known without reading it (a click gives a known one its text back).
    if (local && same?.url === url && same.state?.step !== 'impossible') {
      // Reloading a document whose panel was closed brings its text back.
      if (!same.state && same.text && same.digest) this.restore(tabId, same)
      return
    }
    this.forget(tabId)
    if (!/^(file|https?):/.test(url) || this.dismissed.has(url) || this.dismissedSites.has(siteOf(url))) return
    const entry: Entry = { url }
    this.tabs.set(tabId, entry)
    try {
      if (!local) {
        const shows = await this.deps.shows(url, tabId)
        if (this.tabs.get(tabId) !== entry) return
        // A web page, not a PDF: the same address may answer with one later.
        if (!shows) return void this.tabs.delete(tabId)
        return this.set(tabId, entry, { step: 'offer', pages: 0 })
      }
      const pdf = await this.deps.read(url, tabId)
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
    this.set(tabId, entry, this.done(known.pages))
    return true
  }

  async start(tabId: string, language: Language): Promise<void> {
    const entry = this.tabs.get(tabId)
    const state = entry?.state
    if (!entry || !state || state.step === 'reading' || state.step === 'impossible') return
    // 0: a PDF of a site, of which nothing has been read yet.
    let { pages } = state
    if (pages > PDF_OCR_LIMITS.longPages && state.step === 'offer') return this.set(tabId, entry, { step: 'confirm', pages })
    const run = new AbortController()
    entry.run = run
    entry.text = undefined
    entry.language = language
    const stopped = (): boolean => run.signal.aborted || this.tabs.get(tabId) !== entry
    try {
      this.set(tabId, entry, pages ? { step: 'reading', pages, page: 1 } : { step: 'reading', pages })
      const pdf = await this.deps.read(entry.url, tabId)
      if (!pdf) throw new Error('the file cannot be read')
      if (!pages) {
        if (stopped()) return
        entry.digest = digestOf(pdf)
        if (this.restore(tabId, entry)) return
        const found = await this.deps.engine.check(pdf, run.signal, true)
        if (stopped()) return
        if (found.hasText) return this.set(tabId, entry, { step: 'impossible', pages, reason: 'has-text' })
        if (found.pages > PDF_OCR_LIMITS.pages) throw new PdfRefused('too-large')
        pages = found.pages
        if (pages > PDF_OCR_LIMITS.longPages) return this.set(tabId, entry, { step: 'confirm', pages })
        this.set(tabId, entry, { step: 'reading', pages, page: 1 })
      }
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
      if (!this.deps.ephemeral?.(tabId)) this.recognized.set(entry.digest, { text, language, pages })
      this.set(tabId, entry, this.done(pages))
    } catch (error) {
      if (stopped()) return
      console.warn('[pdf-ocr] the text of a PDF was not read:', kindOf(error))
      if (error instanceof PdfRefused) return this.set(tabId, entry, { step: 'impossible', pages, reason: error.reason })
      const kind = error instanceof OcrError ? error.kind : undefined
      this.set(tabId, entry, { step: 'failed', pages, reason: kind === 'no-language' || kind === 'no-language-data' ? kind : 'failed' })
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
    if (!this.deps.ephemeral?.(tabId)) this.dismissed.add(entry.url)
    entry.run?.abort()
    entry.text = undefined
    this.set(tabId, entry, undefined)
  }

  /** « Ne plus proposer pour ce site ». */
  dismissSite(tabId: string): void {
    const entry = this.tabs.get(tabId)
    if (!entry) return
    const site = siteOf(entry.url)
    if (site && !this.deps.ephemeral?.(tabId)) this.dismissedSites.add(site)
    this.dismiss(tabId)
  }

  step(tabId: string): PdfOcrState['step'] | undefined {
    return this.tabs.get(tabId)?.state?.step
  }

  /** The height the interface measured its banner at. */
  room(tabId: string, height: number): void {
    const entry = this.tabs.get(tabId)
    if (!entry?.state || entry.state.height === height) return
    if (!Number.isInteger(height) || height < 0 || height > PDF_OCR_LIMITS.bannerHeight) return
    this.set(tabId, entry, { ...entry.state, height })
  }

  view(tabId: string, view: 'pdf' | 'text'): void {
    const entry = this.tabs.get(tabId)
    if (entry?.state?.step !== 'done') return
    const { view: _old, ...rest } = entry.state
    // Set as it is: `set` would give the former view back.
    entry.state = view === 'pdf' ? { ...rest, view } : rest
    this.deps.changed(tabId, entry.state)
  }

  private done(pages: number): PdfOcrState {
    return this.canCopy ? { step: 'done', pages } : { step: 'done', pages, noCopy: true }
  }

  /** Whether this system writes a copy of the document with its text. */
  get canCopy(): boolean {
    return this.deps.engine.copy !== undefined
  }

  text(tabId: string): PdfOcrText | null {
    return this.tabs.get(tabId)?.text ?? null
  }

  /** A copy of the document whose text can be selected; null when there is no recognized text to speak of. */
  async copy(tabId: string): Promise<Buffer | null> {
    const entry = this.tabs.get(tabId)
    if (!entry?.text || !entry.language || !this.deps.engine.copy) return null
    const pdf = await this.deps.read(entry.url, tabId)
    if (!pdf) throw new Error('the file cannot be read')
    // Another document at the same address since its text was read: no copy of that one is made under this text.
    if (digestOf(pdf) !== entry.digest) return null
    return this.deps.engine.copy(pdf, entry.language)
  }
}
