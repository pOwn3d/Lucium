import { describe, expect, it } from 'vitest'
import { MAX_JSON_DEPTH, parseBoundedJson } from './json-depth'

describe('parseBoundedJson', () => {
  it('reads a legitimate file with brackets, braces and escaped quotes inside strings', () => {
    let nested: unknown = { title: 'a [ { " \\" ] }', n: 1 }
    for (let i = 0; i < 20; i++) nested = { children: [nested] }
    expect(parseBoundedJson(JSON.stringify(nested))).toEqual(nested)
  })

  it('reads a document that sits exactly at the limit', () => {
    expect(parseBoundedJson('['.repeat(MAX_JSON_DEPTH) + ']'.repeat(MAX_JSON_DEPTH))).toBeTruthy()
  })

  it('refuses 5 MB of opening brackets before JSON.parse looks at them', () => {
    const bomb = '['.repeat(5_000_000)
    const parse = JSON.parse
    let parsed = false
    JSON.parse = (...args: Parameters<typeof JSON.parse>) => ((parsed = true), parse(...args))
    try {
      expect(() => parseBoundedJson(bomb)).toThrow(RangeError)
    } finally {
      JSON.parse = parse
    }
    expect(parsed).toBe(false)
  })

  it('refuses one level past the limit', () => {
    expect(() => parseBoundedJson('['.repeat(MAX_JSON_DEPTH + 1) + ']'.repeat(MAX_JSON_DEPTH + 1))).toThrow(RangeError)
  })
})
