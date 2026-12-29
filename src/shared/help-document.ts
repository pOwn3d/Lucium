// The help page is the README, read into data: blocks and spans the screen draws as elements, so nothing of the file is ever interpreted as HTML.
// It builds on markdown-lite and adds what a README needs and a summary does not: marks inside marks, quotes, anchors, and the summary of sections.

import { REPOSITORY_URL } from './about'
import { parseMarkdown, spans, type Span } from './markdown-lite'

export type HelpSpan =
  | { kind: 'text' | 'code'; text: string }
  | { kind: 'strong' | 'em'; spans: HelpSpan[] }
  | { kind: 'link'; href: string; spans: HelpSpan[] }

export type HelpBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; id: string; alias?: string | undefined; spans: HelpSpan[] }
  | { kind: 'paragraph' | 'quote'; spans: HelpSpan[] }
  | { kind: 'list'; ordered: boolean; items: HelpSpan[][] }
  | { kind: 'table'; header: HelpSpan[][]; rows: HelpSpan[][][] }
  | { kind: 'code'; text: string }

export interface HelpDocument {
  blocks: HelpBlock[]
  /** The level 2 headings, which the summary at the left lists. */
  sections: { id: string; title: string }[]
}

/** The longest file that is read, in characters: the README is far under it. */
export const HELP_MAX = 1_000_000

/** Where the page opens: the section of each language that answers the request. */
export const HELP_SECTIONS = {
  start: ['utiliser-lucium', 'using-lucium'],
  privacy: ['vie-privée', 'privacy']
} as const
export type HelpSection = keyof typeof HELP_SECTIONS

/** The README's own list of its sections: the summary of the page replaces it. */
const OWN_CONTENTS = new Set(['sommaire', 'contents', 'table-of-contents'])

const nested = (list: Span[]): HelpSpan[] =>
  list.map((span): HelpSpan => {
    if (span.kind === 'text' || span.kind === 'code') return { kind: span.kind, text: span.text }
    const inner = nested(spans(span.text, { document: true }))
    return span.kind === 'link' ? { kind: 'link', href: span.href, spans: inner } : { kind: span.kind, spans: inner }
  })

/** What a span says, without any mark. */
export const helpText = (list: HelpSpan[]): string => list.map((span) => ('text' in span ? span.text : helpText(span.spans))).join('')

/** The anchor of a heading, as GitHub writes it: the README's own links are written that way. */
export function headingSlug(title: string): string {
  return title.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')
}

const IMAGE_LINE = /^(?:\s*!\[[^\]]*\]\([^)]*\))+\s*$/
const ANCHOR_LINE = /^\s*<a id="([\p{L}\p{N}_-]{1,100})"><\/a>\s*$/u
const RULE_LINE = /^\s*-{3,}\s*$/

export function helpDocument(source: string): HelpDocument {
  const blocks: HelpBlock[] = []
  const used = new Map<string, number>()
  let alias: string | undefined
  let chunk: string[] = []
  let quote: string[] = []
  let fenced = false

  const flushChunk = () => {
    for (const block of parseMarkdown(chunk.join('\n'), { document: true })) {
      if (block.kind === 'heading') {
        const read = nested(block.spans)
        const slug = headingSlug(helpText(read))
        const seen = used.get(slug) ?? 0
        used.set(slug, seen + 1)
        blocks.push({ kind: 'heading', level: block.level, id: seen === 0 ? slug : `${slug}-${seen}`, ...(alias !== undefined ? { alias } : {}), spans: read })
        alias = undefined
      } else if (block.kind === 'paragraph') blocks.push({ kind: 'paragraph', spans: nested(block.spans) })
      else if (block.kind === 'list') blocks.push({ kind: 'list', ordered: block.ordered, items: block.items.map(nested) })
      else if (block.kind === 'table') blocks.push({ kind: 'table', header: block.header.map(nested), rows: block.rows.map((row) => row.map(nested)) })
      else blocks.push(block)
    }
    chunk = []
  }
  const flushQuote = () => {
    if (quote.length === 0) return
    blocks.push({ kind: 'quote', spans: nested(spans(quote.join(' '), { document: true })) })
    quote = []
  }

  for (const line of source.slice(0, HELP_MAX).split('\n')) {
    const fence = line.trim().startsWith('```')
    if (fenced || fence) {
      flushQuote()
      chunk.push(line)
      if (fence) fenced = !fenced
      continue
    }
    if (line.startsWith('>')) {
      flushChunk()
      quote.push(line.slice(1).trim())
      continue
    }
    flushQuote()
    const anchor = ANCHOR_LINE.exec(line)
    if (anchor) {
      flushChunk()
      alias = anchor[1]
      // Images are not loaded (the page reaches for no resource) and a rule line says nothing: both leave a blank behind.
    } else chunk.push(IMAGE_LINE.test(line) || RULE_LINE.test(line) ? '' : line)
  }
  flushQuote()
  flushChunk()

  let skipping = false
  const shown = blocks.filter((block) => {
    if (block.kind === 'heading' && block.level <= 2) skipping = block.level === 2 && OWN_CONTENTS.has(block.id)
    return !skipping
  })
  const sections = shown.flatMap((block) => (block.kind === 'heading' && block.level === 2 ? [{ id: block.id, title: helpText(block.spans) }] : []))
  return { blocks: shown, sections }
}

/** The text of the n-th block of code, or null: the page names a block to copy, never a text of its own. */
export function helpCode(doc: HelpDocument, index: number): string | null {
  const code = doc.blocks.filter((block) => block.kind === 'code')[index]
  return code?.kind === 'code' ? code.text : null
}

const REPOSITORY_FILES = `${REPOSITORY_URL}/blob/main/`

/**
 * The web address a link of the README opens: its own when it is a web address, else the file of the repository it names. Null for anything else
 * (an anchor, which the page follows itself, another scheme, a path that leaves the repository).
 */
export function helpLinkTarget(href: unknown): string | null {
  if (typeof href !== 'string' || href === '' || href.length > 2000 || href.startsWith('#') || href.startsWith('/') || href.includes('\\')) return null
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return /^https?:\/\//i.test(href) && URL.canParse(href) ? new URL(href).href : null
  const url = new URL(href, REPOSITORY_FILES).href
  return url.startsWith(REPOSITORY_FILES) ? url : null
}
