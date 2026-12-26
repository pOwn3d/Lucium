// A raw JSON or Markdown document, shown as text by the engine, gets a band that offers to lay it out. Pure rules and the script of the band.
// Only the address says which documents are looked at (.json, .md, .markdown): every other page is left alone. The script runs in an isolated
// world, on a text document only, and everything it writes goes through `textContent`: the file is hostile text.

import { parseMarkdown, type DocumentBlock } from './markdown-lite'

export type DocumentOffer = 'json' | 'markdown'

/** The isolated world of the band (not one of the extensions', nor the viewer's). */
export const DOCUMENT_OFFER_WORLD = 4_200_102

/** The longest Markdown file that is laid out, in characters. */
export const MARKDOWN_MAX = 1_000_000

/** What an address offers. With the JSON viewer switched on there is nothing to offer for JSON: it is laid out already. */
export function documentOffer(address: string, jsonViewerOn: boolean): DocumentOffer | null {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return null
  }
  if (!['http:', 'https:', 'file:'].includes(url.protocol)) return null
  if (/\.json$/i.test(url.pathname)) return jsonViewerOn ? null : 'json'
  return /\.(?:md|markdown)$/i.test(url.pathname) ? 'markdown' : null
}

/** The text of a Markdown document that may be laid out, or null: not a text document of one `<pre>`, or too long. */
export const MARKDOWN_PROBE = `(() => {
  if (!/^text\\/(?:plain|markdown|x-markdown)$/.test(document.contentType)) return null
  const pre = document.body && document.body.children.length === 1 ? document.body.firstElementChild : null
  if (!pre || pre.localName !== 'pre' || pre.textContent.length > ${MARKDOWN_MAX}) return null
  return pre.textContent
})()`

export interface BandWords {
  said: string
  action: string
  raw: string
  close: string
}

/** Builds the band at the head of the body; `start` is the source of what the main button does, run with the band at hand. */
const bandScript = (words: BandWords, start: string): string => `
  const words = ${JSON.stringify(words)}
  const make = (tag, className, text) => {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }
  const band = make('div', 'lo-band')
  band.setAttribute('role', 'region')
  band.setAttribute('aria-label', words.said)
  const main = make('button', 'lo-main', words.action)
  const close = make('button', 'lo-close', '✕')
  close.setAttribute('aria-label', words.close)
  close.title = words.close
  close.addEventListener('click', () => band.remove())
  band.append(make('span', '', words.said), main, close)
  document.body.prepend(band)
  ${start}`

/** The band of a JSON document: the button takes the band off and runs the viewer (`viewer`, the script of json-view-script.ts). */
export const jsonOfferScript = (words: BandWords, viewer: string): string => `(() => {
  const parts = document.body && document.body.firstElementChild
  if (!parts || parts.localName !== 'pre' || document.querySelector('.lo-band') || !/^\\s*[\\[{]/.test(parts.textContent.slice(0, 64))) return false
  ${bandScript(words, `main.addEventListener('click', (event) => {
    if (!event.isTrusted) return
    band.remove()
    ${viewer}.catch((error) => console.warn('[document offer] the viewer failed:', error && error.name))
  })`)}
  return true
})()`

/** The band of a Markdown document: the button shows the blocks in place of the text, and gives the text back. */
export const markdownOfferScript = (words: BandWords, source: string): string => {
  const blocks: DocumentBlock[] = parseMarkdown(source, { document: true })
  return `(() => {
  const pre = document.body && document.body.firstElementChild
  if (!pre || pre.localName !== 'pre' || document.querySelector('.lo-band')) return false
  const blocks = ${JSON.stringify(blocks)}
  ${bandScript(words, `const address = (href) => {
    try {
      const url = new URL(href, location.href)
      return url.protocol === 'http:' || url.protocol === 'https:' || (url.protocol === 'file:' && location.protocol === 'file:') ? url.href : null
    } catch { return null }
  }
  const write = (parent, spans) => {
    for (const span of spans) {
      const href = span.kind === 'link' ? address(span.href) : null
      const node = span.kind === 'strong' ? make('strong') : span.kind === 'em' ? make('em') : span.kind === 'code' ? make('code') : href ? make('a') : null
      if (!node) { parent.append(span.text); continue }
      node.textContent = span.text
      if (href) { node.href = href; node.rel = 'noreferrer' }
      parent.append(node)
    }
  }
  const block = (b) => {
    if (b.kind === 'code') return make('pre', '', b.text)
    if (b.kind === 'heading') { const h = make('h' + b.level); write(h, b.spans); return h }
    if (b.kind === 'paragraph') { const p = make('p'); write(p, b.spans); return p }
    if (b.kind === 'list') {
      const list = make(b.ordered ? 'ol' : 'ul')
      for (const item of b.items) { const li = make('li'); write(li, item); list.append(li) }
      return list
    }
    const table = make('table')
    for (const [at, row] of [b.header, ...b.rows].entries()) {
      const tr = make('tr')
      for (const cell of row) { const td = make(at === 0 ? 'th' : 'td'); write(td, cell); tr.append(td) }
      table.append(tr)
    }
    return table
  }
  let laid = null
  main.addEventListener('click', (event) => {
    if (!event.isTrusted) return
    if (laid) { laid.remove(); laid = null; pre.hidden = false; main.textContent = words.action; return }
    laid = make('article', 'lo-md')
    for (const b of blocks) laid.append(block(b))
    pre.hidden = true
    pre.after(laid)
    main.textContent = words.raw
  })`)}
  return true
})()`
}
