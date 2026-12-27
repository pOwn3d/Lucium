// A small markdown reader for the summaries: titles, bullet and numbered lists, paragraphs, **bold** and *italic*. It only produces
// data (blocks and spans); the screen draws them as elements, so no HTML of the model is ever interpreted.

export type Span = { kind: 'text' | 'strong' | 'em' | 'code'; text: string } | { kind: 'link'; text: string; href: string }
export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; spans: Span[] }
  | { kind: 'paragraph'; spans: Span[] }
  | { kind: 'list'; ordered: boolean; items: Span[][] }
  | { kind: 'table'; header: Span[][]; rows: Span[][][] }

/** A whole document also has blocks of code. */
export type DocumentBlock = Block | { kind: 'code'; text: string }

const SUMMARY_MARKS = /\*\*([^*]+)\*\*|\*([^*]+)\*/g
// The file is hostile and is read in the main process: every run of a mark stops where the next one could start (the text of a link at the next
// `[`, its address at the next `](`), so that a line is read in linear time however many marks are never closed.
const DOCUMENT_MARKS = /\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^[\]]+)\]\(((?:(?!\]\()[^)\s])+)\)/g

/**
 * The inline marks of one line: **bold** and *italic*; everything else is plain text. For a whole document (`document`), `code` and
 * [links](address) too; a summary reads neither.
 */
export function spans(line: string, options: { document?: boolean } = {}): Span[] {
  const out: Span[] = []
  const pattern = options.document ? DOCUMENT_MARKS : SUMMARY_MARKS
  let last = 0
  for (const match of line.matchAll(pattern)) {
    const at = match.index ?? 0
    if (at > last) out.push({ kind: 'text', text: line.slice(last, at) })
    if (match[1] !== undefined) out.push({ kind: 'strong', text: match[1] })
    else if (match[2] !== undefined) out.push({ kind: 'em', text: match[2] })
    else if (match[3] !== undefined) out.push({ kind: 'code', text: match[3] })
    else out.push({ kind: 'link', text: match[4] ?? '', href: match[5] ?? '' })
    last = at + match[0].length
  }
  if (last < line.length) out.push({ kind: 'text', text: line.slice(last) })
  return out
}

/** The cells of a table row written as `| a | b |`, or null when the line is not one. */
const cells = (line: string): string[] | null => {
  if (!line.startsWith('|') || !line.endsWith('|') || line.length < 3) return null
  return line.slice(1, -1).split('|').map((cell) => cell.trim())
}

/** A table separator row: `|---|:---:|`. */
const isSeparator = (line: string): boolean => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line) && line.includes('-')

/** The blocks of a summary, in reading order. Blank lines separate blocks; a list is the run of its items. */
export function parseMarkdown(source: string, options: { document?: boolean }): DocumentBlock[]
export function parseMarkdown(source: string): Block[]
export function parseMarkdown(source: string, options: { document?: boolean } = {}): DocumentBlock[] {
  const blocks: DocumentBlock[] = []
  const inline = (text: string): Span[] => spans(text, options)
  const lines = source.split('\n')
  // A table: a header row, the separator row, then the rows. Read first, so that its pipes are not taken for text.
  const tableAt = (index: number): number => {
    const head = cells(lines[index]?.trim() ?? '')
    if (!head || !isSeparator(lines[index + 1]?.trim() ?? '')) return 0
    let end = index + 2
    while (end < lines.length && cells(lines[end]!.trim())) end++
    return end - index
  }
  let paragraph: string[] = []
  let list: { ordered: boolean; items: Span[][] } | null = null
  const flushParagraph = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', spans: inline(paragraph.join(' ')) })
    paragraph = []
  }
  const flushList = () => {
    if (list) blocks.push({ kind: 'list', ordered: list.ordered, items: list.items })
    list = null
  }
  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index]!
    // A fenced block of a document is taken as it is written, up to its closing fence (or the end of the file).
    if (options.document && raw.trim().startsWith('```')) {
      flushParagraph()
      flushList()
      let end = index + 1
      while (end < lines.length && !lines[end]!.trim().startsWith('```')) end++
      blocks.push({ kind: 'code', text: lines.slice(index + 1, end).join('\n') })
      index = end
      continue
    }
    const span = tableAt(index)
    if (span > 0) {
      flushParagraph()
      flushList()
      const head = cells(lines[index]!.trim())!
      const rows = lines.slice(index + 2, index + span).map((row) => cells(row.trim())!.map((cell) => inline(cell)))
      blocks.push({ kind: 'table', header: head.map((cell) => inline(cell)), rows })
      index += span - 1
      continue
    }
    const line = raw.trim()
    // `[\s\S]*`, not `.*`: `.` stops at U+2028, and the run of spaces before would be tried again from each of its characters.
    const heading = /^(#{1,3})\s+([\s\S]*)$/.exec(line)
    const bullet = /^[-*•]\s+([\s\S]*)$/.exec(line)
    const numbered = /^\d+[.)]\s+([\s\S]*)$/.exec(line)
    if (line === '') {
      flushParagraph()
      flushList()
    } else if (heading) {
      flushParagraph()
      flushList()
      blocks.push({ kind: 'heading', level: heading[1]!.length as 1 | 2 | 3, spans: inline(heading[2]!) })
    } else if (bullet || numbered) {
      flushParagraph()
      const ordered = !bullet
      if (!list || list.ordered !== ordered) {
        flushList()
        list = { ordered, items: [] }
      }
      list.items.push(inline((bullet ?? numbered)![1]!))
    } else {
      flushList()
      paragraph.push(line)
    }
  }
  flushParagraph()
  flushList()
  return blocks
}

/** The plain text of a summary, for the clipboard: the marks taken out, the lines kept. */
export function plainText(source: string): string {
  return source.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1')
}
