// The JSON formatter (panel « Formateur JSON », see JsonPanel.tsx): validates a text, writes it indented or on one line, and says where it is wrong.
//
// It is a parser of its own, not `JSON.parse` then `JSON.stringify`, for two reasons: that round trip would round a number of 20 digits (12345678901234567890
// becomes 12345678901234567000), and the text of the error of `JSON.parse` (and so its position) changes with the version of Chromium. Here every token is
// copied as it was written (numbers, strings with their escapes and accents), and the line and the column are counted by us.
// The walk is iterative with a stack of its own, so a text nested a hundred thousand levels deep cannot overflow the call stack: it stops at `JSON_MAX_DEPTH`.
// Nothing here touches the network, the disk or the clipboard.

import { CLIPBOARD_TEXT_MAX } from './clipboard-text'

/** The longest text that is looked at, in characters (about 2 Mo of text). A longer one is refused before it is read. */
export const JSON_INPUT_MAX = 2 * 1024 * 1024

/** The deepest nesting of arrays and objects that is accepted. */
export const JSON_MAX_DEPTH = 256

/** What an indentation can be: that many spaces, or one tab per level. */
export type JsonIndent = 2 | 4 | 'tab'

export type JsonSyntaxKind = 'trailing-comma' | 'unexpected-end' | 'unexpected-char' | 'unterminated-string'

export type JsonResult =
  | { ok: true; text: string }
  /** Nothing but white space: there is nothing to format, and nothing was read. */
  | { ok: false; reason: 'empty' }
  /** Longer than `JSON_INPUT_MAX`: refused before any reading. `size` is the length of the text, `max` the limit. */
  | { ok: false; reason: 'too-large'; size: number; max: number }
  | { ok: false; reason: 'too-deep'; depth: number }
  /** `line` and `column` count from 1 (the column in UTF-16 units, like the textarea's own offsets); `offset` is the index in the text. */
  | { ok: false; reason: 'syntax'; kind: JsonSyntaxKind; line: number; column: number; offset: number; char?: string; close?: string }

type Failure = Exclude<JsonResult, { ok: true }>

const WHITE_SPACE = new Set([0x20, 0x09, 0x0a, 0x0d])
const isDigit = (code: number): boolean => code >= 0x30 && code <= 0x39
const isHex = (code: number): boolean => isDigit(code) || (code >= 0x41 && code <= 0x46) || (code >= 0x61 && code <= 0x66)
const LITERALS = ['true', 'false', 'null'] as const

/** The line and the column of an offset in a text (both from 1). */
export function positionAt(text: string, offset: number): { line: number; column: number } {
  let line = 1
  let lineStart = 0
  const end = Math.min(Math.max(offset, 0), text.length)
  for (let i = text.indexOf('\n'); i !== -1 && i < end; i = text.indexOf('\n', i + 1)) {
    line++
    lineStart = i + 1
  }
  return { line, column: end - lineStart + 1 }
}

// What the walk expects next.
type Expect = 'value' | 'first-value' | 'first-key' | 'key' | 'colon' | 'after-value' | 'end'

/** Reads `text` and writes it back with `indent` (a string, one level) or on one line (`null`); the error says where it stopped. */
function walk(text: string, indent: string | null): JsonResult {
  if (text.length > JSON_INPUT_MAX) return { ok: false, reason: 'too-large', size: text.length, max: JSON_INPUT_MAX }
  const length = text.length
  const out: string[] = []
  const stack: ('{' | '[')[] = []
  const pads: string[] = ['']
  const pad = (depth: number): string => {
    while (pads.length <= depth) pads.push(pads[pads.length - 1]! + (indent ?? ''))
    return pads[depth]!
  }
  const lineBreak = (depth: number): string => (indent === null ? '' : `\n${pad(depth)}`)
  let i = 0
  let expect: Expect = 'first-value'
  // The comma that came last, to say « a comma too many » when a closing bracket follows it.
  let commaAt = -1

  const syntax = (kind: JsonSyntaxKind, offset: number, extra: { char?: string; close?: string } = {}): Failure => ({
    ok: false,
    reason: 'syntax',
    kind,
    ...positionAt(text, offset),
    offset,
    ...extra
  })
  const unexpected = (offset: number): Failure => (offset >= length ? syntax('unexpected-end', length) : syntax('unexpected-char', offset, { char: String.fromCodePoint(text.codePointAt(offset)!) }))

  /** Reads the string that opens at `start` (a quote); returns the index after it, or the failure. */
  const readString = (start: number): number | Failure => {
    let j = start + 1
    while (j < length) {
      const code = text.charCodeAt(j)
      if (code === 0x22) return j + 1
      if (code < 0x20) return unexpected(j)
      if (code === 0x5c) {
        const next = text.charCodeAt(j + 1)
        if (j + 1 < length && '"\\/bfnrt'.includes(text[j + 1]!)) {
          j += 2
          continue
        }
        if (next === 0x75) {
          for (let k = j + 2; k < j + 6; k++) if (k >= length || !isHex(text.charCodeAt(k))) return k >= length ? syntax('unterminated-string', start) : unexpected(k)
          j += 6
          continue
        }
        return j + 1 >= length ? syntax('unterminated-string', start) : unexpected(j + 1)
      }
      j++
    }
    return syntax('unterminated-string', start)
  }

  /** Reads the number that starts at `start`; returns the index after it, or the failure. */
  const readNumber = (start: number): number | Failure => {
    let j = start
    if (text.charCodeAt(j) === 0x2d) j++
    if (j >= length || !isDigit(text.charCodeAt(j))) return unexpected(j)
    if (text.charCodeAt(j) === 0x30) j++
    else while (j < length && isDigit(text.charCodeAt(j))) j++
    if (text.charCodeAt(j) === 0x2e) {
      j++
      if (j >= length || !isDigit(text.charCodeAt(j))) return unexpected(j)
      while (j < length && isDigit(text.charCodeAt(j))) j++
    }
    const e = text.charCodeAt(j)
    if (e === 0x65 || e === 0x45) {
      j++
      const sign = text.charCodeAt(j)
      if (sign === 0x2b || sign === 0x2d) j++
      if (j >= length || !isDigit(text.charCodeAt(j))) return unexpected(j)
      while (j < length && isDigit(text.charCodeAt(j))) j++
    }
    return j
  }

  while (true) {
    while (i < length && WHITE_SPACE.has(text.charCodeAt(i))) i++
    if (i >= length) break
    const c = text[i]!
    if (expect === 'end') return unexpected(i)

    if (expect === 'colon') {
      if (c !== ':') return unexpected(i)
      out.push(indent === null ? ':' : ': ')
      i++
      expect = 'value'
      continue
    }

    if (expect === 'after-value') {
      const top = stack[stack.length - 1]!
      if (c === ',') {
        out.push(',', lineBreak(stack.length))
        commaAt = i
        i++
        expect = top === '{' ? 'key' : 'value'
        continue
      }
      if (c === (top === '{' ? '}' : ']')) {
        stack.pop()
        out.push(lineBreak(stack.length), c)
        i++
        expect = stack.length === 0 ? 'end' : 'after-value'
        continue
      }
      return unexpected(i)
    }

    if (expect === 'first-key' || expect === 'key') {
      if (c === '}') {
        if (expect === 'key') return syntax('trailing-comma', commaAt, { close: c })
        stack.pop()
        out.push('}')
        i++
        expect = stack.length === 0 ? 'end' : 'after-value'
        continue
      }
      if (c !== '"') return unexpected(i)
      const end = readString(i)
      if (typeof end !== 'number') return end
      out.push(text.slice(i, end))
      i = end
      expect = 'colon'
      continue
    }

    // A value is expected (`first-value`: right after `[` or at the start; `value`: after a comma or a colon).
    if (c === ']' && expect === 'first-value' && stack[stack.length - 1] === '[') {
      stack.pop()
      out.push(']')
      i++
      expect = stack.length === 0 ? 'end' : 'after-value'
      continue
    }
    // In an array `value` follows a comma only (an object's value follows a colon, and its `]` is no closing bracket there).
    if (c === ']' && expect === 'value' && stack[stack.length - 1] === '[') return syntax('trailing-comma', commaAt, { close: c })
    if (c === '{' || c === '[') {
      if (stack.length >= JSON_MAX_DEPTH) return { ok: false, reason: 'too-deep', depth: JSON_MAX_DEPTH }
      stack.push(c)
      out.push(c)
      // The first child of a container is on a line of its own; an empty container stays `{}` or `[]` (the closing branches above write no break then).
      i++
      expect = c === '{' ? 'first-key' : 'first-value'
      // Peek: break the line only when something follows before the closing bracket.
      let k = i
      while (k < length && WHITE_SPACE.has(text.charCodeAt(k))) k++
      if (k < length && text[k] !== (c === '{' ? '}' : ']')) out.push(lineBreak(stack.length))
      continue
    }
    if (c === '"') {
      const end = readString(i)
      if (typeof end !== 'number') return end
      out.push(text.slice(i, end))
      i = end
    } else if (c === '-' || isDigit(c.charCodeAt(0))) {
      const end = readNumber(i)
      if (typeof end !== 'number') return end
      out.push(text.slice(i, end))
      i = end
    } else {
      const word = LITERALS.find((w) => w[0] === c)
      if (word === undefined) return unexpected(i)
      for (let k = 1; k < word.length; k++) if (text[i + k] !== word[k]) return unexpected(i + k)
      out.push(word)
      i += word.length
    }
    expect = stack.length === 0 ? 'end' : 'after-value'
  }

  // The text ended: only a finished value is a JSON text.
  if (out.length === 0) return { ok: false, reason: 'empty' }
  if (expect !== 'end') return syntax('unexpected-end', length)
  return { ok: true, text: out.join('') }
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
