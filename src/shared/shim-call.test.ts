import { describe, expect, it } from 'vitest'
import { readShimRequest, SHIM_ARGS_MAX, SHIM_NAME_MAX } from './shim-call'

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
