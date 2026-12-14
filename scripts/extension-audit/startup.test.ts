import { describe, expect, it } from 'vitest'
// @ts-expect-error -- a plain script of Node, without declarations
import * as script from './startup-verdict.mjs'

type Wanted = { id: string; name: string }
const problems = script.problems as (wanted: Wanted[], downloaded: { id: string; failed?: string }[], results: Record<string, { started: boolean; error?: string }>) => string[]
const staysUp = script.staysUp as (look: () => Promise<boolean>, timing: { sleep: (ms: number) => Promise<void>; limit: number }) => Promise<boolean>

const answeredAs = script.answeredAs as (seen: { value?: unknown; error?: string }, id: string) => boolean

const wanted = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]
const both = [{ id: 'a' }, { id: 'b' }]
const up = { started: true }

describe('problems: what fails the check of the most installed extensions', () => {
  it('passes only when each extension of the list was downloaded and started', () => {
    expect(problems(wanted, both, { a: up, b: up })).toEqual([])
    expect(problems(wanted, both, { a: up, b: { started: false } })).toEqual(['B: does not start'])
    expect(problems(wanted, both, { a: up, b: { started: false, error: 'no port' } })).toEqual(['B: does not start (no port)'])
  })

  it('never takes a store that does not answer for a success', () => {
    expect(problems(wanted, [{ id: 'a' }, { id: 'b', failed: 'the store answered 503' }], { a: up })).toEqual(['B: not downloaded from the store (the store answered 503)'])
    expect(problems(wanted, [], {})).toHaveLength(2)
    expect(problems(wanted, both, { a: up })).toEqual(['B: not tried'])
    expect(problems([], [], {})).toHaveLength(1)
  })
})

describe('answeredAs: what a background says of itself', () => {
  it('takes its own id, or the lock LavaMoat puts on chrome once the extension’s code ran, and nothing else', () => {
    expect(answeredAs({ value: 'a' }, 'a')).toBe(true)
    expect(answeredAs({ error: 'Error: LavaMoat - property "chrome" of globalThis is inaccessible under scuttling mode.' }, 'a')).toBe(true)
    expect(answeredAs({ value: 'b' }, 'a')).toBe(false)
    expect(answeredAs({ error: 'ReferenceError: chrome is not defined' }, 'a')).toBe(false)
    expect(answeredAs({}, 'a')).toBe(false)
  })
})

describe('staysUp: a background that starts and stays', () => {
  const run = (seen: boolean[]) => staysUp(async () => seen.shift() ?? false, { sleep: async () => {}, limit: 3000 })

  it('waits for a late background', async () => {
    expect(await run([false, false, true, true])).toBe(true)
  })

  it('refuses one that is listed only while its script is evaluated, or never', async () => {
    expect(await run([true, false])).toBe(false)
    expect(await run([])).toBe(false)
  })
})
