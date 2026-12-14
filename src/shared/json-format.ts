// The JSON formatter (panel « Formateur JSON », see JsonPanel.tsx): validates a text, writes it indented or on one line, and says where it is wrong.
//
// The reading is done by the scanner of json-scan.ts, which is not `JSON.parse` then `JSON.stringify`, for two reasons: that round trip would round a number
// of 20 digits (12345678901234567890 becomes 12345678901234567000), and the text of the error of `JSON.parse` (and so its position) changes with the version
// of Chromium. Here every token is copied as it was written (numbers, strings with their escapes and accents), and the line and the column are counted by us.
// The walk is iterative, so a text nested a hundred thousand levels deep cannot overflow the call stack: it stops at `JSON_MAX_DEPTH`.
// Nothing here touches the network, the disk or the clipboard.

import { CLIPBOARD_TEXT_MAX } from './clipboard-text'
import { scanJson, type JsonScanFailure, type JsonSyntaxKind } from './json-scan'

export type { JsonSyntaxKind }

/** The longest text that is looked at, in characters (about 2 Mo of text). A longer one is refused before it is read. */
export const JSON_INPUT_MAX = 2 * 1024 * 1024

/** The deepest nesting of arrays and objects that is accepted. */
export const JSON_MAX_DEPTH = 256

/** What an indentation can be: that many spaces, or one tab per level. */
export type JsonIndent = 2 | 4 | 'tab'

/** The failures are those of the scanner (`empty`, `too-large`, `too-deep`, `syntax`: `line` and `column` count from 1, in UTF-16 units like the textarea's own offsets); this one sets no limit on the values. */
export type JsonResult = { ok: true; text: string } | Exclude<JsonScanFailure, { reason: 'too-many-values' }>

/** Reads `text` and writes it back with `indent` (a string, one level) or on one line (`null`); the error says where it stopped. */
function walk(text: string, indent: string | null): JsonResult {
  const out: string[] = []
  const pads: string[] = ['']
  const pad = (depth: number): string => {
    while (pads.length <= depth) pads.push(pads[pads.length - 1]! + (indent ?? ''))
    return pads[depth]!
  }
  const lineBreak = (depth: number): string => (indent === null ? '' : `\n${pad(depth)}`)
  let depth = 0
  // Right after an opening bracket: the first child is on a line of its own, and an empty container stays `{}` or `[]`.
  let fresh = false
  const begin = (): void => {
    if (!fresh) return
    out.push(lineBreak(depth))
    fresh = false
  }
  const outcome = scanJson(text, { maxLength: JSON_INPUT_MAX, maxDepth: JSON_MAX_DEPTH }, {
    open: (bracket) => {
      begin()
      out.push(bracket)
      depth++
      fresh = true
    },
    close: (bracket) => {
      depth--
      if (fresh) out.push(bracket)
      else out.push(lineBreak(depth), bracket)
      fresh = false
    },
    key: (start, end) => {
      begin()
      out.push(text.slice(start, end))
    },
    colon: () => out.push(indent === null ? ':' : ': '),
    comma: () => out.push(',', lineBreak(depth)),
    scalar: (_type, start, end) => {
      begin()
      out.push(text.slice(start, end))
    }
  })
  return outcome.ok ? { ok: true, text: out.join('') } : outcome
}

const INDENTS: Record<string, string> = { '2': '  ', '4': '    ', tab: '\t' }

/** Validates `text` and writes it indented (2 or 4 spaces, or a tab per level). Numbers and strings are copied as written. */
export function formatJson(text: string, indent: JsonIndent = 2): JsonResult {
  return walk(text, INDENTS[String(indent)] ?? INDENTS['2']!)
}

/** Validates `text` and writes it on one line, without any space outside the strings. */
export function minifyJson(text: string): JsonResult {
  return walk(text, null)
}

/** The line of an error (cut around the fault when long) and the column of the mark under it, to show where the text is wrong. */
export function errorExcerpt(text: string, offset: number, width = 72): { line: string; mark: number } {
  const start = offset <= 0 ? 0 : text.lastIndexOf('\n', offset - 1) + 1
  const nextBreak = text.indexOf('\n', offset)
  const end = nextBreak === -1 ? text.length : nextBreak
  const from = Math.max(start, offset - Math.floor(width / 2))
  const to = Math.min(end, from + width)
  const prefix = from > start ? '…' : ''
  const line = `${prefix}${text.slice(from, to).replace(/\r$/, '')}${to < end ? '…' : ''}`
  return { line, mark: prefix.length + (offset - from) }
}

/** The number of lines of a text (an empty text has none). */
export function lineCount(text: string): number {
  if (text === '') return 0
  let n = 1
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) n++
  return n
}

/** What the « Copier » button may do with a result: the clipboard channel takes `CLIPBOARD_TEXT_MAX` characters at most (and refuses an empty text); a longer result is copied by hand, which has no limit. */
export function copyVerdict(text: string): 'ok' | 'too-long' | 'nothing' {
  if (text === '') return 'nothing'
  return text.length > CLIPBOARD_TEXT_MAX ? 'too-long' : 'ok'
}

/** Copies a result through `write` (the clipboard channel) and says how it went; a refusal or a failure of the channel is « failed », with the reason in the log. */
export async function copyResult(text: string, write: (text: string) => Promise<boolean>): Promise<'copied' | 'failed' | 'too-long' | 'nothing'> {
  const verdict = copyVerdict(text)
  if (verdict === 'too-long' || verdict === 'nothing') return verdict
  try {
    return (await write(text)) ? 'copied' : 'failed'
  } catch (error) {
    console.warn('[json] the clipboard refused the text:', error)
    return 'failed'
  }
}
