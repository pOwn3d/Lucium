// `JSON.parse` of a file from another program: the cost of nested brackets is paid before any guard of ours can look at the result
// (5 MB of `[` take about 500 MB of memory), so the depth is counted on the text first, in one linear pass.

/** Deepest nesting let through. Real bookmark and session files stay under 30 levels; the importers below stop at 32 anyway. */
export const MAX_JSON_DEPTH = 64

/**
 * Parses `text` as JSON unless it nests arrays or objects deeper than `MAX_JSON_DEPTH`. Brackets inside strings do not count.
 * A `RangeError` is what the import already tells as "nested too deep or too big to be read" (read-error.ts).
 */
export function parseBoundedJson(text: string): unknown {
  let depth = 0
  let inString = false
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (inString) {
      if (c === 0x5c) i++
      else if (c === 0x22) inString = false
    } else if (c === 0x22) inString = true
    else if (c === 0x5b || c === 0x7b) {
      if (++depth > MAX_JSON_DEPTH) throw new RangeError('JSON nested too deep')
    } else if (c === 0x5d || c === 0x7d) depth--
  }
  return JSON.parse(text)
}
