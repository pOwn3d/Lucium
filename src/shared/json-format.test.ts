import { describe, expect, it, vi } from 'vitest'
import { CLIPBOARD_TEXT_MAX } from './clipboard-text'
import { JSON_INPUT_MAX, JSON_MAX_DEPTH, copyResult, copyVerdict, errorExcerpt, formatJson, lineCount, minifyJson, positionAt, type JsonResult } from './json-format'

const text = (result: JsonResult): string => {
  if (!result.ok) throw new Error(`expected a result, got ${JSON.stringify(result)}`)
  return result.text
}

describe('formatJson', () => {
  it('writes an object and an array indented with 2 spaces', () => {
    expect(text(formatJson('{"a":1,"b":[1,2]}'))).toBe('{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ]\n}')
  })

  it('writes 4 spaces or a tab per level when asked', () => {
    expect(text(formatJson('{"a":[1]}', 4))).toBe('{\n    "a": [\n        1\n    ]\n}')
    expect(text(formatJson('{"a":[1]}', 'tab'))).toBe('{\n\t"a": [\n\t\t1\n\t]\n}')
  })

  it('keeps an empty object and an empty array on one line', () => {
    expect(text(formatJson('{"a":{},"b":[ ],"c":[{}]}'))).toBe('{\n  "a": {},\n  "b": [],\n  "c": [\n    {}\n  ]\n}')
  })

  it('formats every kind of value at the top level', () => {
    for (const value of ['1', '-0.5e+10', '"é"', 'true', 'false', 'null', '[]', '{}']) expect(text(formatJson(`  ${value}\n`))).toBe(value)
  })

  it('keeps a number of 20 digits, an exponent, and the accents and escapes of a string exactly as written', () => {
    const source = '{"grand":12345678901234567890,"petit":0.1000000000000000055511151231257827,"exp":1E+400,"é":"caf\\u00e9 \\"à\\" \\/ 😀"}'
    // JSON.parse then stringify would round the first two numbers and change the escapes: this is what the parser of our own avoids.
    expect(JSON.stringify(JSON.parse(source))).not.toContain('12345678901234567890')
    const out = text(formatJson(source))
    expect(out).toContain('"grand": 12345678901234567890,')
    expect(out).toContain('"petit": 0.1000000000000000055511151231257827,')
    expect(out).toContain('"exp": 1E+400,')
    expect(out).toContain('"é": "caf\\u00e9 \\"à\\" \\/ 😀"')
  })

  it('keeps the keys in order and the duplicate keys', () => {
    expect(text(minifyJson('{"b":1,"a":2,"b":3}'))).toBe('{"b":1,"a":2,"b":3}')
  })

  it('accepts white space of every kind between the tokens, and none inside a string', () => {
    expect(text(minifyJson(' \t\r\n{ "a" \n:\t[ 1 , "x y" ] }\r\n'))).toBe('{"a":[1,"x y"]}')
  })
})

describe('minifyJson', () => {
  it('writes the same text without a space or a line break', () => {
    expect(text(minifyJson('{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ]\n}'))).toBe('{"a":1,"b":[1,2]}')
    expect(text(minifyJson('{"a":1,"b":[1,2]}'))).toBe('{"a":1,"b":[1,2]}')
  })
})

describe('empty text', () => {
  it('says there is nothing to format, not that the syntax is wrong', () => {
    for (const blank of ['', ' ', '\n\t \r\n']) {
      expect(formatJson(blank)).toEqual({ ok: false, reason: 'empty' })
      expect(minifyJson(blank)).toEqual({ ok: false, reason: 'empty' })
    }
  })
})

describe('syntax errors: the line and the column are counted here', () => {
  const fail = (source: string): Extract<JsonResult, { reason: 'syntax' }> => {
    const result = formatJson(source)
    if (result.ok || result.reason !== 'syntax') throw new Error(`expected a syntax error for ${JSON.stringify(source)}, got ${JSON.stringify(result)}`)
    return result
  }

  it('names a trailing comma before ] at the line and the column of the comma', () => {
    // Line 3 is `  "b": [1, 2,],`: the comma is its 13th character.
    const error = fail('{\n  "a": 1,\n  "b": [1, 2,],\n  "c": true\n}')
    expect(error).toMatchObject({ kind: 'trailing-comma', line: 3, column: 13, close: ']' })
    expect(error.offset).toBe('{\n  "a": 1,\n  "b": [1, 2'.length)
  })

  it('names a trailing comma before } and a comma that is followed by white space', () => {
    expect(fail('{"a":1,}')).toMatchObject({ kind: 'trailing-comma', line: 1, column: 7, close: '}' })
    expect(fail('[1,\n\n  ]')).toMatchObject({ kind: 'trailing-comma', line: 1, column: 3, close: ']' })
  })

  it('names an unexpected character at its line and column', () => {
    expect(fail('{\n  "a": tru\n}')).toMatchObject({ kind: 'unexpected-char', line: 2, column: 11, char: '\n' })
    expect(fail("{'a':1}")).toMatchObject({ kind: 'unexpected-char', line: 1, column: 2, char: "'" })
    expect(fail('[1 2]')).toMatchObject({ kind: 'unexpected-char', line: 1, column: 4, char: '2' })
    expect(fail('{"a" 1}')).toMatchObject({ kind: 'unexpected-char', line: 1, column: 6, char: '1' })
    expect(fail('{"a":1}}')).toMatchObject({ kind: 'unexpected-char', line: 1, column: 8, char: '}' })
  })

  it('does not take a closing bracket of the wrong kind, or one with no value before it', () => {
    expect(fail('[1}')).toMatchObject({ kind: 'unexpected-char', column: 3, char: '}' })
    expect(fail('{"a":1]')).toMatchObject({ kind: 'unexpected-char', column: 7, char: ']' })
    expect(fail('{"a":}')).toMatchObject({ kind: 'unexpected-char', column: 6, char: '}' })
    expect(fail(']')).toMatchObject({ kind: 'unexpected-char', column: 1 })
  })

  it('says the text stops too early, at the end of the text', () => {
    expect(fail('{"a":[1,2')).toMatchObject({ kind: 'unexpected-end', line: 1, column: 10 })
    expect(fail('{"a":\n')).toMatchObject({ kind: 'unexpected-end', line: 2, column: 1 })
    expect(fail('tru')).toMatchObject({ kind: 'unexpected-end' })
    expect(fail('-')).toMatchObject({ kind: 'unexpected-end' })
  })

  it('says a string is not closed, at the quote that opened it', () => {
    expect(fail('{"a":"abc')).toMatchObject({ kind: 'unterminated-string', line: 1, column: 6 })
    expect(fail('["a\\')).toMatchObject({ kind: 'unterminated-string', column: 2 })
  })

  it('refuses a raw line break in a string, a bad escape and a short \\u escape', () => {
    expect(fail('["a\nb"]')).toMatchObject({ kind: 'unexpected-char', line: 1, column: 4 })
    expect(fail('["a\\xb"]')).toMatchObject({ kind: 'unexpected-char', column: 5, char: 'x' })
    expect(fail('["\\u12G4"]')).toMatchObject({ kind: 'unexpected-char', column: 7, char: 'G' })
  })

  it('refuses the numbers JSON does not have', () => {
    for (const source of ['01', '+1', '.5', '1.', '1e', '-', '0x1F', 'NaN', 'Infinity']) expect(formatJson(source).ok, source).toBe(false)
    expect(fail('01')).toMatchObject({ column: 2, char: '1' })
    expect(fail('1.')).toMatchObject({ kind: 'unexpected-end' })
  })

  it('refuses comments, text after the value, a byte order mark and a second value', () => {
    for (const source of ['// x\n1', '{"a":1} // x', '1 2', '{}{}', '\uFEFF{}', 'undefined']) expect(formatJson(source).ok, source).toBe(false)
    expect(fail('{"a":1} x')).toMatchObject({ column: 9, char: 'x' })
  })

  it('counts a column in the units of the textarea (a character outside the plane counts 2), and a line after each \\n', () => {
    expect(fail('["😀" x]')).toMatchObject({ line: 1, column: 7, char: 'x' })
    expect(fail('[\r\n1\r\n,x]')).toMatchObject({ line: 3, column: 2 })
  })

  it('gives no result for an invalid text (no partial output)', () => {
    expect(formatJson('{"a":1,').ok).toBe(false)
    expect(minifyJson('{"a":1,}')).not.toHaveProperty('text')
  })
})

describe('the verdict agrees with JSON.parse (the witness, never the source of the output)', () => {
  const valid = ['{}', '[]', '0', '-0', '1e5', '"\\ud83d\\ude00"', '[[[[]]]]', '{"a":{"b":{"c":[true,false,null]}}}', '  [1 , 2 , 3]  ', '{"":""}', '"\\u0000"']
  const invalid = ['', '{', '[1,]', '{"a":1,}', "{'a':1}", '{a:1}', '[1 2]', '"abc', '{"a":1 "b":2}', '[01]', '1.e5', '"\t"', '{"a"}', '[,1]', '[1,,2]', 'tru', 'nul', '{"a":1}x', ':', ',']
  it('accepts what JSON.parse accepts', () => {
    for (const source of valid) {
      expect(() => JSON.parse(source), source).not.toThrow()
      expect(formatJson(source).ok, source).toBe(true)
      // What is written is the same JSON.
      expect(JSON.parse(text(formatJson(source))), source).toEqual(JSON.parse(source))
      expect(JSON.parse(text(minifyJson(source))), source).toEqual(JSON.parse(source))
    }
  })
  it('refuses what JSON.parse refuses', () => {
    for (const source of invalid) {
      expect(() => JSON.parse(source), source).toThrow()
      expect(formatJson(source).ok, source).toBe(false)
    }
  })
})

describe('the limits', () => {
  it('refuses a text longer than the limit before reading it', () => {
    // 2 Mo + 1 of white space and one value: valid JSON if it were read, so the only reason to refuse it is the size.
    const big = `1${' '.repeat(JSON_INPUT_MAX)}`
    expect(JSON.parse(big)).toBe(1)
    expect(formatJson(big)).toEqual({ ok: false, reason: 'too-large', size: JSON_INPUT_MAX + 1, max: JSON_INPUT_MAX })
    expect(minifyJson(big)).toMatchObject({ ok: false, reason: 'too-large' })
  })

  it('refuses a too large text with a mistake in it by its size, not by the mistake (nothing was read)', () => {
    expect(formatJson(`{${'x'.repeat(JSON_INPUT_MAX)}`)).toMatchObject({ ok: false, reason: 'too-large' })
  })

  it('accepts a text of exactly the limit, and formats it in reasonable time', () => {
    const body = '{"k":"' + 'a'.repeat(JSON_INPUT_MAX - 8) + '"}'
    expect(body.length).toBe(JSON_INPUT_MAX)
    const start = performance.now()
    const result = formatJson(body)
    const ms = performance.now() - start
    expect(result.ok).toBe(true)
    // Not a benchmark: a ceiling far above what a 2 Mo text takes, to catch an accidental quadratic walk.
    expect(ms).toBeLessThan(2000)
  })

  it('formats 2 Mo of many small values (the case that is expensive for a walk that copies as it goes)', () => {
    const items = Array.from({ length: 100_000 }, (_, i) => `{"i":${i},"s":"x"}`).join(',')
    const source = `[${items}]`
    expect(source.length).toBeLessThanOrEqual(JSON_INPUT_MAX)
    const start = performance.now()
    const result = formatJson(source)
    const ms = performance.now() - start
    expect(result.ok).toBe(true)
    expect(ms).toBeLessThan(3000)
  })

  it('refuses a nesting deeper than the limit, and accepts one at the limit', () => {
    const at = '['.repeat(JSON_MAX_DEPTH) + ']'.repeat(JSON_MAX_DEPTH)
    expect(formatJson(at).ok).toBe(true)
    const over = '['.repeat(JSON_MAX_DEPTH + 1) + ']'.repeat(JSON_MAX_DEPTH + 1)
    expect(formatJson(over)).toEqual({ ok: false, reason: 'too-deep', depth: JSON_MAX_DEPTH })
  })

  it('does not overflow the call stack on a text nested as deep as the size allows', () => {
    const half = Math.floor(JSON_INPUT_MAX / 2) - 1
    expect(formatJson('['.repeat(half)).ok).toBe(false)
    expect(formatJson('{"a":'.repeat(100_000))).toMatchObject({ reason: 'too-deep' })
  })
})

describe('helpers', () => {
  it('positionAt counts from 1', () => {
    expect(positionAt('ab\ncd', 0)).toEqual({ line: 1, column: 1 })
    expect(positionAt('ab\ncd', 2)).toEqual({ line: 1, column: 3 })
    expect(positionAt('ab\ncd', 3)).toEqual({ line: 2, column: 1 })
    expect(positionAt('ab\ncd', 99)).toEqual({ line: 2, column: 3 })
  })

  it('errorExcerpt gives the line and the column of the mark, cut around the fault when the line is long', () => {
    expect(errorExcerpt('{\n  "b": [1, 2,],\n}', 14)).toEqual({ line: '  "b": [1, 2,],', mark: 12 })
    const long = `[${'1,'.repeat(100)}]`
    const cut = errorExcerpt(long, 101, 20)
    expect(cut.line.startsWith('…')).toBe(true)
    expect(cut.line.endsWith('…')).toBe(true)
    expect(cut.line[cut.mark]).toBe(long[101])
  })

  it('lineCount', () => {
    expect([lineCount(''), lineCount('a'), lineCount('a\nb'), lineCount('a\n')]).toEqual([0, 1, 2, 2])
  })
})

describe('the copy (the clipboard channel takes 65 536 characters at most)', () => {
  it('copies a result up to the limit, and says a longer one is for the hand', () => {
    expect(copyVerdict('x'.repeat(CLIPBOARD_TEXT_MAX))).toBe('ok')
    expect(copyVerdict('x'.repeat(CLIPBOARD_TEXT_MAX + 1))).toBe('too-long')
    expect(copyVerdict('')).toBe('nothing')
  })

  it('does not call the channel for a result that is too long or empty', async () => {
    const write = vi.fn(async () => true)
    expect(await copyResult('x'.repeat(CLIPBOARD_TEXT_MAX + 1), write)).toBe('too-long')
    expect(await copyResult('', write)).toBe('nothing')
    expect(write).not.toHaveBeenCalled()
  })

  it('copies through the channel and reports it', async () => {
    const write = vi.fn(async () => true)
    expect(await copyResult('{"a":1}', write)).toBe('copied')
    expect(write).toHaveBeenCalledWith('{"a":1}')
  })

  it('reports a refusal of the channel, and a failure of it with the reason in the log', async () => {
    expect(await copyResult('{}', async () => false)).toBe('failed')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(await copyResult('{}', async () => Promise.reject(new Error('no clipboard')))).toBe('failed')
    expect(warn).toHaveBeenCalledWith('[json] the clipboard refused the text:', expect.any(Error))
    warn.mockRestore()
  })
})
