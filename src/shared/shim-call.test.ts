import { describe, expect, it } from 'vitest'
import { readShimRequest, SHIM_ARGS_DEPTH_MAX, SHIM_ARGS_MAX, SHIM_ARGS_NODES_MAX, SHIM_ARGS_SIZE_LARGE, SHIM_ARGS_SIZE_MAX, SHIM_NAME_MAX, shimArgsWithin } from './shim-call'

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

  it('gives more room to the APIs that carry rules or code, and still a bound', () => {
    const rules = 'x'.repeat(SHIM_ARGS_SIZE_MAX * 2)
    for (const api of ['declarativeNetRequest', 'userScripts', 'scripting', 'nativeMessaging', 'clipboard']) {
      expect(typeof readShimRequest('id', api, 'call', [rules]), api).toBe('object')
      expect(readShimRequest('id', api, 'call', ['x'.repeat(SHIM_ARGS_SIZE_LARGE + 1)]), api).toBe('the arguments are too large')
    }
    expect(readShimRequest('id', 'storage', 'set', [rules])).toBe('the arguments are too large')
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
