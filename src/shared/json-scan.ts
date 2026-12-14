// The JSON scanner shared by the JSON formatter (json-format.ts) and the JSON viewer (json-view-engine.ts): it reads a text once, checks that it is JSON,
// and tells what it meets through hooks (an opening bracket, a key, a value…) as offsets in the text. It builds nothing itself, so each user keeps only
// what it needs: the formatter writes the text back, the viewer fills arrays of numbers.
//
// It is a scanner of its own, not `JSON.parse`, for two reasons: `JSON.parse` would round a number of 20 digits (12345678901234567890 becomes
// 12345678901234567000) and the text of its error (so its position) changes with the version of Chromium. Here every token stays in the text as it was
// written, and the line and the column of an error are counted by us. The walk is iterative with a stack of its own, so a text nested a hundred
// thousand levels deep cannot overflow the call stack: it stops at `maxDepth`. It can be taken in slices of time (`step`), so a big text does not freeze a page.
//
// `createJsonScanner` is sent as TEXT into a page (its `toString()`, see json-view-script.ts): it must stay self-contained, reading no name of this module
// at run time (types are erased), and this file imports nothing. Nothing here touches the network, the disk or the clipboard.

export type JsonSyntaxKind = 'trailing-comma' | 'unexpected-end' | 'unexpected-char' | 'unterminated-string'

export type JsonScanFailure =
  /** Nothing but white space: there is nothing to read. */
  | { ok: false; reason: 'empty' }
  /** Longer than `maxLength`: refused before any reading. `size` is the length of the text, `max` the limit. */
  | { ok: false; reason: 'too-large'; size: number; max: number }
  | { ok: false; reason: 'too-deep'; depth: number }
  /** More values (objects, arrays, strings, numbers…) than `maxValues`: a text of tiny values would otherwise ask for more memory than its size says. */
  | { ok: false; reason: 'too-many-values'; max: number }
  /** `line` and `column` count from 1 (the column in UTF-16 units, like the textarea's own offsets); `offset` is the index in the text. */
  | { ok: false; reason: 'syntax'; kind: JsonSyntaxKind; line: number; column: number; offset: number; char?: string; close?: string }

export type JsonScanOutcome = { ok: true } | JsonScanFailure

export interface JsonScanLimits {
  /** The longest text that is read, in characters. */
  maxLength: number
  /** The deepest nesting of arrays and objects that is accepted. */
  maxDepth: number
  /** The most values that are accepted (absent: no limit). */
  maxValues?: number
}

export type JsonScalarType = 'string' | 'number' | 'true' | 'false' | 'null'

/** What the scanner tells, in the order of the text. Offsets index the text; an end is the index after the token. */
export interface JsonScanHooks {
  /** An object or an array opens at `offset` (the bracket). */
  open?(bracket: '{' | '[', offset: number): void
  /** The object or the array opened last closes at `offset` (its closing bracket). */
  close?(bracket: '}' | ']', offset: number): void
  /** The key of an object, quotes included. */
  key?(start: number, end: number): void
  colon?(): void
  comma?(): void
  /** A string, a number, `true`, `false` or `null`, as written. */
  scalar?(type: JsonScalarType, start: number, end: number): void
}

export interface JsonScanner {
  /**
   * Reads on for at most `budgetMs` milliseconds (`Infinity`: to the end). Returns null while there is more to read, and the outcome once it is done: the
   * first thing wrong, or `{ ok: true }` for a text that is JSON.
   */
  step(budgetMs: number): JsonScanOutcome | null
  /** The line and the column of an offset in the text (both from 1). */
  locate(offset: number): { line: number; column: number }
}

/** Starts reading `text`: nothing is read until `step` is called. */
export function createJsonScanner(text: string, limits: JsonScanLimits, hooks: JsonScanHooks): JsonScanner {
  const length = text.length
  const LITERALS = ['true', 'false', 'null'] as const
  const isDigit = (code: number): boolean => code >= 0x30 && code <= 0x39
  const isHex = (code: number): boolean => isDigit(code) || (code >= 0x41 && code <= 0x46) || (code >= 0x61 && code <= 0x66)
  const isSpace = (code: number): boolean => code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d

  const locate = (offset: number): { line: number; column: number } => {
    let line = 1
    let lineStart = 0
    const end = Math.min(Math.max(offset, 0), length)
    for (let i = text.indexOf('\n'); i !== -1 && i < end; i = text.indexOf('\n', i + 1)) {
      line++
      lineStart = i + 1
    }
    return { line, column: end - lineStart + 1 }
  }

  // The brackets that are open (true: an object, false: an array).
  const stack: boolean[] = []
  let i = 0
  // What the walk expects next: a value (after `[`, at the start, after a comma or a colon), a key, a colon, a comma or a closing bracket, or the end.
  // `first-*` is right after the opening bracket (where a closing one is allowed).
  let expect: 'value' | 'first-value' | 'first-key' | 'key' | 'colon' | 'after-value' | 'end' = 'first-value'
  // The comma that came last, to say « a comma too many » when a closing bracket follows it.
  let commaAt = -1
  let values = 0
  let finished: JsonScanOutcome | null = null

  const syntax = (kind: JsonSyntaxKind, offset: number, extra: { char?: string; close?: string } = {}): JsonScanFailure => ({
    ok: false,
    reason: 'syntax',
    kind,
    ...locate(offset),
    offset,
    ...extra
  })
  const unexpected = (offset: number): JsonScanFailure => (offset >= length ? syntax('unexpected-end', length) : syntax('unexpected-char', offset, { char: String.fromCodePoint(text.codePointAt(offset)!) }))

  /** Reads the string that opens at `start` (a quote); returns the index after it, or the failure. */
  const readString = (start: number): number | JsonScanFailure => {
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
  const readNumber = (start: number): number | JsonScanFailure => {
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

  /** A value was counted: false when it is one too many. */
  const counted = (): boolean => {
    values++
    return limits.maxValues === undefined || values <= limits.maxValues
  }

  /** Reads one token (white space before it is skipped); returns the outcome when the text is over or wrong, null to go on. */
  const token = (): JsonScanOutcome | null => {
    while (i < length && isSpace(text.charCodeAt(i))) i++
    if (i >= length) {
      // The text ended: only a finished value is a JSON text.
      if (values === 0) return { ok: false, reason: 'empty' }
      return expect === 'end' ? { ok: true } : syntax('unexpected-end', length)
    }
    const c = text[i]!
    if (expect === 'end') return unexpected(i)

    if (expect === 'colon') {
      if (c !== ':') return unexpected(i)
      hooks.colon?.()
      i++
      expect = 'value'
      return null
    }

    if (expect === 'after-value') {
      const top = stack[stack.length - 1]!
      if (c === ',') {
        hooks.comma?.()
        commaAt = i
        i++
        expect = top ? 'key' : 'value'
        return null
      }
      if (c === (top ? '}' : ']')) {
        stack.pop()
        hooks.close?.(c as '}' | ']', i)
        i++
        expect = stack.length === 0 ? 'end' : 'after-value'
        return null
      }
      return unexpected(i)
    }

    if (expect === 'first-key' || expect === 'key') {
      if (c === '}') {
        if (expect === 'key') return syntax('trailing-comma', commaAt, { close: c })
        stack.pop()
        hooks.close?.('}', i)
        i++
        expect = stack.length === 0 ? 'end' : 'after-value'
        return null
      }
      if (c !== '"') return unexpected(i)
      const end = readString(i)
      if (typeof end !== 'number') return end
      hooks.key?.(i, end)
      i = end
      expect = 'colon'
      return null
    }

    // A value is expected (`first-value`: right after `[` or at the start; `value`: after a comma or a colon).
    if (c === ']' && expect === 'first-value' && stack[stack.length - 1] === false) {
      stack.pop()
      hooks.close?.(']', i)
      i++
      expect = stack.length === 0 ? 'end' : 'after-value'
      return null
    }
    // In an array `value` follows a comma only (an object's value follows a colon, and its `]` is no closing bracket there).
    if (c === ']' && expect === 'value' && stack[stack.length - 1] === false) return syntax('trailing-comma', commaAt, { close: c })
    if (c === '{' || c === '[') {
      if (stack.length >= limits.maxDepth) return { ok: false, reason: 'too-deep', depth: limits.maxDepth }
      if (!counted()) return { ok: false, reason: 'too-many-values', max: limits.maxValues! }
      stack.push(c === '{')
      hooks.open?.(c, i)
      i++
      expect = c === '{' ? 'first-key' : 'first-value'
      return null
    }
    let type: 'string' | 'number' | 'true' | 'false' | 'null'
    let end: number
    if (c === '"') {
      const stop = readString(i)
      if (typeof stop !== 'number') return stop
      type = 'string'
      end = stop
    } else if (c === '-' || isDigit(c.charCodeAt(0))) {
      const stop = readNumber(i)
      if (typeof stop !== 'number') return stop
      type = 'number'
      end = stop
    } else {
      const word = LITERALS.find((w) => w[0] === c)
      if (word === undefined) return unexpected(i)
      for (let k = 1; k < word.length; k++) if (text[i + k] !== word[k]) return unexpected(i + k)
      type = word
      end = i + word.length
    }
    if (!counted()) return { ok: false, reason: 'too-many-values', max: limits.maxValues! }
    hooks.scalar?.(type, i, end)
    i = end
    expect = stack.length === 0 ? 'end' : 'after-value'
    return null
  }

  return {
    locate,
    step(budgetMs: number): JsonScanOutcome | null {
      if (finished) return finished
      if (length > limits.maxLength) return (finished = { ok: false, reason: 'too-large', size: length, max: limits.maxLength })
      const timed = budgetMs !== Infinity
      const startedAt = timed ? Date.now() : 0
      for (let n = 1; ; n++) {
        const outcome = token()
        if (outcome) return (finished = outcome)
        // The clock is read once in a while, not at every token.
        if (timed && n % 512 === 0 && Date.now() - startedAt >= budgetMs) return null
      }
    }
  }
}

/** Reads the whole of `text` at once, and says whether it is JSON. */
export function scanJson(text: string, limits: JsonScanLimits & { maxValues?: undefined }, hooks: JsonScanHooks): Exclude<JsonScanOutcome, { reason: 'too-many-values' }>
export function scanJson(text: string, limits: JsonScanLimits, hooks: JsonScanHooks): JsonScanOutcome
export function scanJson(text: string, limits: JsonScanLimits, hooks: JsonScanHooks): JsonScanOutcome {
  // `step` with no time limit returns an outcome, never null.
  return createJsonScanner(text, limits, hooks).step(Infinity)!
}
