import { describe, expect, it, vi } from 'vitest'
import { createJsonScanner, scanJson, type JsonScanHooks, type JsonScanLimits } from './json-scan'

const LIMITS: JsonScanLimits = { maxLength: 1024 * 1024, maxDepth: 64 }

/** What the scanner tells of a text, as a list of words: `{`, `}`, `key "a"`, `string "x"`, `,`, `:`. */
function told(text: string, limits: JsonScanLimits = LIMITS): { events: string[]; outcome: ReturnType<typeof scanJson> } {
  const events: string[] = []
  const hooks: JsonScanHooks = {
    open: (bracket) => events.push(bracket),
    close: (bracket) => events.push(bracket),
    key: (start, end) => events.push(`key ${text.slice(start, end)}`),
    colon: () => events.push(':'),
    comma: () => events.push(','),
    scalar: (type, start, end) => events.push(`${type} ${text.slice(start, end)}`)
  }
  return { events, outcome: scanJson(text, limits, hooks) }
}

describe('what the scanner tells', () => {
  it('names every token of a text in the order it is written, with its place in the text', () => {
    expect(told('{"a":[1,"x",true,false,null],"b":{}}')).toEqual({
      events: ['{', 'key "a"', ':', '[', 'number 1', ',', 'string "x"', ',', 'true true', ',', 'false false', ',', 'null null', ']', ',', 'key "b"', ':', '{', '}', '}'],
      outcome: { ok: true }
    })
  })

  it('gives the offsets of a token, so that a number of 20 digits is read as it is written and never as a number', () => {
    const text = '[12345678901234567890, 0.1000000000000000055511151231257827, 1E+400]'
    const spans: string[] = []
    expect(scanJson(text, LIMITS, { scalar: (_type, start, end) => spans.push(text.slice(start, end)) })).toEqual({ ok: true })
    expect(spans).toEqual(['12345678901234567890', '0.1000000000000000055511151231257827', '1E+400'])
  })

  it('reads a text nested a hundred thousand levels deep with no stack of calls, and refuses it at the depth it was given', () => {
    const text = '['.repeat(100_000)
    expect(scanJson(text, { maxLength: text.length, maxDepth: 100_000 }, {})).toMatchObject({ ok: false, reason: 'syntax', kind: 'unexpected-end' })
    expect(scanJson(text, { maxLength: text.length, maxDepth: 1000 }, {})).toEqual({ ok: false, reason: 'too-deep', depth: 1000 })
    const closed = `${'['.repeat(100_000)}${']'.repeat(100_000)}`
    expect(scanJson(closed, { maxLength: closed.length, maxDepth: 100_000 }, {})).toEqual({ ok: true })
  })
})

describe('the limits', () => {
  it('refuses a text longer than the limit before it reads anything', () => {
    const hooks = { open: vi.fn(), scalar: vi.fn() }
    expect(scanJson('[1,2,3]', { maxLength: 6, maxDepth: 8 }, hooks)).toEqual({ ok: false, reason: 'too-large', size: 7, max: 6 })
    expect(hooks.open).not.toHaveBeenCalled()
    expect(hooks.scalar).not.toHaveBeenCalled()
    expect(scanJson('[1,2,3]', { maxLength: 7, maxDepth: 8 }, {})).toEqual({ ok: true })
  })

  it('stops at the most values it was given: objects, arrays and scalars count, keys do not', () => {
    // `{"a":1,"b":[2,3]}` holds 5 values: the object, 1, the array, 2 and 3.
    const text = '{"a":1,"b":[2,3]}'
    expect(scanJson(text, { ...LIMITS, maxValues: 5 }, {})).toEqual({ ok: true })
    expect(scanJson(text, { ...LIMITS, maxValues: 4 }, {})).toEqual({ ok: false, reason: 'too-many-values', max: 4 })
    expect(scanJson('[[[[1]]]]', { ...LIMITS, maxValues: 4 }, {})).toEqual({ ok: false, reason: 'too-many-values', max: 4 })
  })

  it('does not count the values of a text it has no limit for', () => {
    const big = `[${'1,'.repeat(5000)}1]`
    expect(scanJson(big, LIMITS, {})).toEqual({ ok: true })
  })
})

describe('reading in slices of time', () => {
  it('stops after its time and goes on where it was, to the same end as a reading in one go', () => {
    const text = `[${Array.from({ length: 3000 }, (_, i) => `{"n":${i}}`).join(',')}]`
    const whole: string[] = []
    scanJson(text, { ...LIMITS, maxLength: text.length }, { scalar: (_type, start, end) => whole.push(text.slice(start, end)) })
    const sliced: string[] = []
    const scanner = createJsonScanner(text, { ...LIMITS, maxLength: text.length }, { scalar: (_type, start, end) => sliced.push(text.slice(start, end)) })
    let steps = 0
    let outcome = scanner.step(0)
    while (outcome === null) {
      steps++
      outcome = scanner.step(0)
    }
    expect(outcome).toEqual({ ok: true })
    // A time of nothing is over at the first look of the clock, every 512 tokens: a text of ~15 000 tokens takes many slices.
    expect(steps).toBeGreaterThan(10)
    expect(sliced).toEqual(whole)
    // Once it is over, it stays over.
    expect(scanner.step(0)).toEqual({ ok: true })
  })

  it('reads the clock only once in a while, not at every token', () => {
    const now = vi.spyOn(Date, 'now')
    const text = `[${'1,'.repeat(2000)}1]`
    const scanner = createJsonScanner(text, { ...LIMITS, maxLength: text.length }, {})
    while (scanner.step(1000) === null);
    // One read at the start, then one per 512 tokens: far fewer than the 4000 tokens of the text.
    expect(now.mock.calls.length).toBeLessThan(20)
    now.mockRestore()
  })
})

describe('what is not JSON', () => {
  it('says empty for a text that holds nothing', () => {
    expect(scanJson(' \n\t', LIMITS, {})).toEqual({ ok: false, reason: 'empty' })
    expect(scanJson('', LIMITS, {})).toEqual({ ok: false, reason: 'empty' })
  })

  it('says where it stopped, with the line and the column counted here', () => {
    expect(scanJson('{\n  "a": 1,\n}', LIMITS, {})).toMatchObject({ ok: false, reason: 'syntax', kind: 'trailing-comma', line: 2, column: 9, close: '}' })
    expect(scanJson('[1 2]', LIMITS, {})).toMatchObject({ ok: false, reason: 'syntax', kind: 'unexpected-char', line: 1, column: 4, char: '2' })
    expect(scanJson('["abc', LIMITS, {})).toMatchObject({ ok: false, reason: 'syntax', kind: 'unterminated-string', column: 2 })
  })

  it('tells the line and the column of any offset', () => {
    expect(createJsonScanner('a\nbc\n', LIMITS, {}).locate(3)).toEqual({ line: 2, column: 2 })
    expect(createJsonScanner('a\nbc\n', LIMITS, {}).locate(99)).toEqual({ line: 3, column: 1 })
  })
})

describe('the scanner as text', () => {
  it('is self-contained: the text of its function runs where this module does not exist (it is sent into a page)', () => {
    const source = createJsonScanner.toString()
    const rebuilt = new Function(`return (${source})`)() as typeof createJsonScanner
    const seen: string[] = []
    const text = '{"a":[1,2]}'
    const scanner = rebuilt(text, LIMITS, { scalar: (_type, start, end) => seen.push(text.slice(start, end)) })
    expect(scanner.step(Infinity)).toEqual({ ok: true })
    expect(seen).toEqual(['1', '2'])
  })

  it('imports nothing', async () => {
    const { readFile } = await import('node:fs/promises')
    const source = await readFile(new URL('./json-scan.ts', import.meta.url), 'utf8')
    expect(source.split('\n').filter((line) => /^\s*import\s/.test(line))).toEqual([])
  })
})
