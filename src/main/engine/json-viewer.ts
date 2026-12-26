// The JSON viewer of the pages (feature `json-viewer`, shared/json-view-engine.ts): a page that is a JSON document is shown as a tree, laid in the page
// itself. Nothing is navigated and nothing is rewritten: the answer of the server reaches the page as it came, Chromium makes its document for a text, and
// the viewer is put beside that text once the page has loaded (the text stays under it, « Brut » shows it again).
//
// How a page is recognised, with no cost to the others: the one hook of the answers of a session (`installResponsePolicy`) hands every main document it
// sees to `noteAnswer`, which tells from the type of the answer whether it may be JSON (shared/json-document.ts) and keeps a mark for the tab. A local
// file has no answer: its address is read when the tab commits it. When the page has loaded, the mark is looked up (and thrown away: it serves once);
// a page with none is not looked at again, and nothing is run in it. Everything is bound to the setting: off, there is no mark, no listener on any page
// and no widening of the hook.

import tokensCss from '../../renderer/tokens.css?raw'
import primitivesCss from '../../renderer/templates/primitives.css?raw'
import viewCss from '../../renderer/json-view.css?raw'
import { documentName, jsonDocumentKind, jsonFileUrl, type JsonDocumentKind } from '@shared/json-document'
import { getLanguage, t, type MessageKey } from '@shared/i18n'
import { JSON_VIEW_LIMITS, JSON_VIEW_WORLD, type JsonViewConfig } from '@shared/json-view-engine'
import { JSON_VIEW_PROBE, jsonViewScript, readJsonViewState } from '@shared/json-view-script'

/** The style sheet of the viewer, whole: the roles of the interface, its buttons and fields, then the viewer's own rules. */
export const JSON_VIEW_STYLE = `${tokensCss}\n${primitivesCss}\n${viewCss}`

/** The most the page may take to read and draw a document before the main process stops waiting for its answer. */
const SHOW_TIMEOUT_MS = 120_000

/** The words of the page, from the catalogue, in the language of the interface now: the translator of this process does not exist in the page. */
/** The counts of the page: each is read by its name without the ending. */
const PLURALS: ReadonlySet<string> = new Set(['json-view.keys', 'json-view.items', 'json-view.lines', 'json-view.results'])

const MESSAGES: readonly string[] = [
  'json-view.close-band', 'json-view.display', 'json-view.formatted', 'json-view.raw',
  'json-view.collapse-all', 'json-view.expand-all', 'json-view.search-label', 'json-view.search-placeholder',
  'json-view.prev', 'json-view.next', 'json-view.copy-all', 'json-view.copy-value',
  'json-view.copy-path', 'json-view.copied-value', 'json-view.copied-path', 'json-view.copied-all', 'json-view.save',
  'json-view.copy-failed', 'json-view.path', 'json-view.type-object', 'json-view.type-array',
  'json-view.type-string', 'json-view.type-number', 'json-view.type-boolean', 'json-view.type-null',
  'json-view.keys', 'json-view.items',
  'json-view.lines', 'json-view.results',
  'json-view.no-results', 'json-view.raw-note', 'json-view.tree-label', 'json-view.invalid-title',
  'json-view.invalid-body', 'json-view.cause-comma', 'json-view.cause-end', 'json-view.cause-string',
  'json-view.cause-char', 'json-view.deep-title', 'json-view.deep-body', 'json-view.many-title',
  'json-view.many-body', 'json-view.big-title', 'json-view.big-body', 'json-view.unit-b',
  'json-view.unit-k', 'json-view.unit-m'
]

export function jsonViewMessages(): Record<string, string> {
  const words = (key: string): string[][] => {
    const name = key.slice('json-view.'.length)
    // A count is a pair of sentences, `key.one` and `key.other`; the page picks one by its own plural rules.
    if (PLURALS.has(key)) return [`${name}.one`, `${name}.other`].map((form) => [form, t(`json-view.${form}` as MessageKey)])
    return [[name, t(key as MessageKey)]]
  }
  return Object.fromEntries(MESSAGES.flatMap(words))
}

/** The script of the viewer for one document, with the words of the interface as it is now. */
export function jsonViewScriptFor(kind: JsonDocumentKind, name: string): string {
  const config: JsonViewConfig = { messages: jsonViewMessages(), lang: getLanguage(), kind, ...JSON_VIEW_LIMITS, openLevels: 2, name, sliceMs: 8 }
  return jsonViewScript(config)
}

/** The part of a web contents the viewer uses (Electron's `WebContents` fits it): this file stays on the port side and imports nothing of Electron. */
export interface JsonViewerPage {
  readonly id: number
  isDestroyed(): boolean
  getURL(): string
  on(event: string, listener: (...args: never[]) => void): unknown
  once(event: string, listener: (...args: never[]) => void): unknown
  removeListener(event: string, listener: (...args: never[]) => void): unknown
  executeJavaScriptInIsolatedWorld(worldId: number, scripts: { code: string }[]): Promise<unknown>
  insertCSS(css: string): Promise<string>
}

/** What was seen of a main document that may be JSON: the address it was answered at, and how sure the answer was. */
interface Mark {
  url: string
  kind: JsonDocumentKind
}

const withoutFragment = (address: string): string => {
  const cut = address.indexOf('#')
  return cut === -1 ? address : address.slice(0, cut)
}

export class JsonViewer {
  private on = false
  private readonly marks = new Map<number, Mark>()
  /** The ids of the pages that are listened to: an answer for any other web contents (a popup of an extension, a window of the application) is not marked. */
  private readonly attached = new Set<number>()
  /** The pages the viewer listens to, each with what takes its listeners away: they are bound only while the setting is on. */
  private readonly listening = new Map<JsonViewerPage, () => void>()

  get enabled(): boolean {
    return this.on
  }

  /** The setting: on, the pages given (the ones that exist) are listened to, and `attach` binds the next ones; off, everything is let go. */
  set(on: boolean, pages: readonly JsonViewerPage[]): void {
    if (on === this.on) return
    this.on = on
    if (on) {
      for (const page of pages) this.attach(page)
      return
    }
    for (const release of [...this.listening.values()]) release()
    this.listening.clear()
    this.attached.clear()
    this.marks.clear()
  }

  /**
   * A main document was answered in a session: when it may be JSON, its tab is marked. Called by the hook of the answers for main documents only, and
   * only while the setting is on; a page that is not JSON costs one look at its type.
   */
  noteAnswer(answer: { webContentsId?: number | undefined; url: string; statusCode?: number | undefined; responseHeaders?: Record<string, string | string[]> | undefined }): void {
    // `attached` is empty while the setting is off, so this is also the check that nothing is kept then.
    if (answer.webContentsId === undefined || !this.attached.has(answer.webContentsId)) return
    const kind = jsonDocumentKind(answer)
    if (kind === null) this.marks.delete(answer.webContentsId)
    else this.marks.set(answer.webContentsId, { url: withoutFragment(answer.url), kind })
  }

  /** Listens to a page: its documents are looked at as they load. Nothing happens while the setting is off. */
  attach(wc: JsonViewerPage): void {
    if (!this.on || this.listening.has(wc) || wc.isDestroyed()) return
    const id = wc.id
    // A new document: what was seen of the one before is not this one's (the answer, if any, comes after this).
    const started = (details: { isMainFrame: boolean; isSameDocument: boolean }): void => {
      if (details.isMainFrame && !details.isSameDocument) this.marks.delete(id)
    }
    const committed = (_event: unknown, url: string): void => {
      if (jsonFileUrl(url)) this.marks.set(id, { url: withoutFragment(url), kind: 'maybe' })
    }
    const loaded = (): void => {
      const mark = this.marks.get(id)
      this.marks.delete(id)
      if (!mark || wc.isDestroyed() || withoutFragment(wc.getURL()) !== mark.url) return
      void this.show(wc, mark)
    }
    const gone = (): void => {
      this.listening.delete(wc)
      this.attached.delete(id)
      this.marks.delete(id)
    }
    this.attached.add(id)
    wc.on('did-start-navigation', started)
    wc.on('did-navigate', committed)
    wc.on('did-finish-load', loaded)
    wc.once('destroyed', gone)
    this.listening.set(wc, () => {
      wc.removeListener('did-start-navigation', started)
      wc.removeListener('did-navigate', committed)
      wc.removeListener('did-finish-load', loaded)
      wc.removeListener('destroyed', gone)
    })
  }

  /** Puts the viewer in a page that has loaded, if the page is what the mark says it may be. What the page answers is read again, never trusted. */
  private async show(wc: JsonViewerPage, mark: Mark): Promise<void> {
    try {
      // The probe is fixed and tiny; the style sheet and the viewer go in only for a page that is a text starting like JSON.
      if ((await wc.executeJavaScriptInIsolatedWorld(JSON_VIEW_WORLD, [{ code: JSON_VIEW_PROBE }])) !== true) return
      await wc.insertCSS(JSON_VIEW_STYLE)
      let timer: NodeJS.Timeout | undefined
      const answer = await Promise.race([
        wc.executeJavaScriptInIsolatedWorld(JSON_VIEW_WORLD, [{ code: jsonViewScriptFor(mark.kind, documentName(mark.url)) }]) as Promise<unknown>,
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), SHOW_TIMEOUT_MS)
        })
      ]).finally(() => clearTimeout(timer))
      const state = readJsonViewState(answer)
      if (state === null) console.warn('[json-view] the page answered with something that is not a state of the viewer, or did not answer in time')
      else if (!state.ok && state.reason === 'failed') console.warn('[json-view] the viewer could not read the document, so the page stays as it was')
    } catch (error) {
      // The page was left or closed while the viewer was put in: nothing to show, and nothing wrong.
      if (!wc.isDestroyed()) console.warn('[json-view] the viewer could not be put in the page:', error instanceof Error ? error.message : error)
    }
  }
}
