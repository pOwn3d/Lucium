import { describe, expect, it } from 'vitest'
import { readShimRequest, SHIM_ARGS_DEPTH_MAX, SHIM_ARGS_MAX, SHIM_ARGS_NODES_MAX, SHIM_ARGS_SIZE_LARGE, SHIM_ARGS_SIZE_MAX, SHIM_LENT_ARGS_NODES_MAX, SHIM_LENT_ARGS_SIZE_MAX, SHIM_NAME_MAX, shimArgsWithin } from './shim-call'

const longest = 'a'.repeat(SHIM_NAME_MAX)
const tooLong = `${longest}a`

describe('readShimRequest', () => {
  it('reads a call at the bounds', () => {
    const args = Array.from({ length: SHIM_ARGS_MAX }, (_, i) => i)
    expect(readShimRequest(longest, longest, longest, args)).toEqual({ extensionId: longest, api: longest, method: longest, args })
  })

  it.each([
    ['the extension id', 0],
    ['the API name', 1],
    ['the method name', 2]
  ])('refuses %s when it is no string, empty or too long', (what, at) => {
    for (const bad of [undefined, null, 7, {}, ['a'], '', tooLong]) {
      const sent: [unknown, unknown, unknown] = ['id', 'history', 'search']
      sent[at] = bad
      expect(readShimRequest(...sent, [])).toBe(`${what} is not a short string`)
    }
  })

  it('refuses arguments that are no list, or too many', () => {
    for (const bad of [undefined, null, 'abc', { length: 0 }]) expect(readShimRequest('id', 'history', 'search', bad)).toBe('the arguments are not a list')
    expect(readShimRequest('id', 'history', 'search', new Array(SHIM_ARGS_MAX + 1).fill(0))).toBe('there are too many arguments')
  })
})

describe('the size of the arguments of a call', () => {
  const nested = (levels: number): unknown => {
    let value: unknown = 'leaf'
    for (let i = 0; i < levels; i++) value = { next: value }
    return value
  }

  it('lets an ordinary call through, and a call at the bound', () => {
    expect(readShimRequest('id', 'history', 'search', [{ text: 'lucium', maxResults: 100 }])).toEqual({ extensionId: 'id', api: 'history', method: 'search', args: [{ text: 'lucium', maxResults: 100 }] })
    expect(typeof readShimRequest('id', 'storage', 'set', ['x'.repeat(SHIM_ARGS_SIZE_MAX - 8)])).toBe('object')
  })

  it('refuses a call whose arguments hold too much, in a text, in keys, in many values or in binary data (this fails if the size is not counted)', () => {
    expect(readShimRequest('id', 'storage', 'set', ['x'.repeat(SHIM_ARGS_SIZE_MAX + 1)])).toBe('the arguments are too large')
    expect(readShimRequest('id', 'storage', 'set', [{ ['k'.repeat(SHIM_ARGS_SIZE_MAX + 1)]: 1 }])).toBe('the arguments are too large')
    expect(readShimRequest('id', 'storage', 'set', [new Array(SHIM_ARGS_NODES_MAX).fill(0)])).toBe('the arguments are too large')
    expect(readShimRequest('id', 'storage', 'set', [new Uint8Array(SHIM_ARGS_SIZE_MAX + 1)])).toBe('the arguments are too large')
    expect(readShimRequest('id', 'storage', 'set', [new Map([['a', 'x'.repeat(SHIM_ARGS_SIZE_MAX)]])])).toBe('the arguments are too large')
    // Split over the arguments, it is the same amount.
    const half = 'x'.repeat(SHIM_ARGS_SIZE_MAX / 2 + 1)
    expect(readShimRequest('id', 'storage', 'set', [half, half])).toBe('the arguments are too large')
  })

  it('counts a property a list carries besides its items (this fails if only the indexes of a list are counted)', () => {
    // The structured clone keeps such a property: it reaches the main process with the list.
    const list: unknown[] & { payload?: string } = []
    list.payload = 'x'.repeat(SHIM_ARGS_SIZE_MAX + 1)
    expect(structuredClone(list).payload).toHaveLength(SHIM_ARGS_SIZE_MAX + 1)
    expect(readShimRequest('abc', 'storage', 'set', [list])).toBe('the arguments are too large')
  })

  it('counts an ordinary dense list as the keys and the values it holds, to the unit', () => {
    // Twelve items of two characters: 24 for the values, 14 for the keys "0" to "11".
    const list = new Array<string>(12).fill('ab')
    expect(shimArgsWithin(list, 38)).toBe('ok')
    expect(shimArgsWithin(list, 37)).toBe('size')
    // The list and its twelve items are thirteen values.
    expect(shimArgsWithin(list, 38, 13)).toBe('ok')
    expect(shimArgsWithin(list, 38, 12)).toBe('size')
  })

  it('refuses a text in an object by its length, without listing its keys (this fails if it goes through Object.keys)', () => {
    // The structured clone keeps the wrapper: it reaches the main process as one.
    const wrapped: unknown = structuredClone(new String('x'.repeat(5_000_000)))
    expect(wrapped).toBeInstanceOf(String)
    const before = process.memoryUsage().heapUsed
    expect(readShimRequest('abc', 'storage', 'set', [wrapped])).toBe('the arguments are too large')
    // Listing the five million keys takes about a gigabyte.
    expect(process.memoryUsage().heapUsed - before).toBeLessThan(100 * 1024 * 1024)
    // The same count as the text itself.
    expect(shimArgsWithin(new String('abcd'), 4)).toBe('ok')
    expect(shimArgsWithin(new String('abcd'), 3)).toBe('size')
  })

  it.each([
    ['the message of an error', new Error('x'.repeat(SHIM_ARGS_SIZE_MAX + 1))],
    ['the cause of an error', new Error('short', { cause: 'x'.repeat(SHIM_ARGS_SIZE_MAX + 1) })],
    ['the source of a pattern', new RegExp('x'.repeat(SHIM_ARGS_SIZE_MAX + 1))],
    ['a huge bigint', 1n << BigInt(SHIM_ARGS_SIZE_MAX * 8 + 8)],
    ['a huge bigint in an object', Object(1n << BigInt(SHIM_ARGS_SIZE_MAX * 8 + 8))],
    ['the buffer behind a short view', new Uint8Array(new ArrayBuffer(SHIM_ARGS_SIZE_MAX + 1), 0, 1)]
  ])('counts %s, which no listed key shows (this fails if it counts for nothing)', (_what, value) => {
    expect(readShimRequest('abc', 'storage', 'set', [structuredClone(value)])).toBe('the arguments are too large')
  })

  it('counts a small bigint as a number, and a buffer shared by views once', () => {
    expect(shimArgsWithin(-(1n << 63n), 8)).toBe('ok')
    const buffer = new ArrayBuffer(1000)
    expect(shimArgsWithin([new Uint8Array(buffer), new Uint16Array(buffer), buffer], 1100)).toBe('ok')
  })

  it.each([
    ['map', new Map(Array.from({ length: 10 }, (_, i) => [i, i]))],
    ['set', new Set(Array.from({ length: 20 }, (_, i) => i))]
  ])('refuses a %s with more entries than the values still allowed, before going through it (this fails if its entries are read first)', (_what, value) => {
    let read = false
    value[Symbol.iterator] = () => {
      read = true
      return [][Symbol.iterator]() as never
    }
    expect(shimArgsWithin(value, 1000, 20)).toBe('size')
    expect(read).toBe(false)
  })

  it('gives more room to the APIs that carry rules or code, and still a bound', () => {
    const rules = 'x'.repeat(SHIM_ARGS_SIZE_MAX * 2)
    for (const api of ['declarativeNetRequest', 'userScripts', 'scripting', 'nativeMessaging', 'clipboard']) {
      expect(typeof readShimRequest('id', api, 'call', [rules]), api).toBe('object')
      expect(readShimRequest('id', api, 'call', ['x'.repeat(SHIM_ARGS_SIZE_LARGE + 1)]), api).toBe('the arguments are too large')
    }
    expect(readShimRequest('id', 'storage', 'set', [rules])).toBe('the arguments are too large')
  })

  it('gives the calls about a lent page the room of LENT_PAYLOAD_MAX, no more, and no other API (this fails if lentTab keeps the default budget)', () => {
    // An answer of a worker of 8 Mi characters is legitimate (the handler takes up to LENT_PAYLOAD_MAX) and is far above the default budget.
    const answerArgs = [1, { ok: true, value: 'x'.repeat(SHIM_LENT_ARGS_SIZE_MAX / 2) }]
    expect(typeof readShimRequest('id', 'lentTab', 'answer', answerArgs)).toBe('object')
    expect(typeof readShimRequest('id', 'lentTab', 'toTab', [1, 'x'.repeat(SHIM_ARGS_SIZE_LARGE / 8)])).toBe('object')
    // Still a bound: past what a message may hold, in size, in values or in depth.
    expect(readShimRequest('id', 'lentTab', 'answer', [1, 'x'.repeat(SHIM_LENT_ARGS_SIZE_MAX + 1)])).toBe('the arguments are too large')
    expect(readShimRequest('id', 'lentTab', 'answer', [1, new Array(SHIM_LENT_ARGS_NODES_MAX).fill('')])).toBe('the arguments are too large')
    expect(readShimRequest('id', 'lentTab', 'answer', [1, nested(SHIM_ARGS_DEPTH_MAX + 1)])).toBe('the arguments are nested too deep')
    // The other channels keep their bound: the same text is refused for them.
    for (const api of ['storage', 'tabs', 'history']) expect(readShimRequest('id', api, 'call', answerArgs), api).toBe('the arguments are too large')
  })

  it('refuses arguments nested too deep, and counts a shared or cyclic object once without looping', () => {
    expect(typeof readShimRequest('id', 'storage', 'set', [nested(SHIM_ARGS_DEPTH_MAX - 2)])).toBe('object')
    expect(readShimRequest('id', 'storage', 'set', [nested(SHIM_ARGS_DEPTH_MAX + 1)])).toBe('the arguments are nested too deep')
    const cycle: Record<string, unknown> = { name: 'a' }
    cycle['self'] = cycle
    expect(shimArgsWithin([cycle, cycle], 1000)).toBe('ok')
    const shared = { text: 'x'.repeat(1000) }
    expect(shimArgsWithin([shared, shared, shared], 1100)).toBe('ok')
  })
})
