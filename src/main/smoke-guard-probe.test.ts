// The guard probe (compat/shim-guard-probe) is what the engine check reads when the bridge does not answer: run here with a stand-in
// worker, to see it say that a call is left without an answer.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const source = readFileSync(join(__dirname, '../../compat/shim-guard-probe/background.js'), 'utf8')

type Said = { name: string; ok: boolean; value: unknown }

function startProbe(call: (api: string) => Promise<unknown>): { said: Said[]; openPage: () => void } {
  const said: Said[] = []
  let onUpdated: (id: number, info: { status: string }, tab: { url: string }) => void = () => {}
  const chrome = { runtime: { id: 'probe' }, tabs: { onUpdated: { addListener: (listener: typeof onUpdated) => (onUpdated = listener) } } }
  const worker = { __luciumShim: { call: (_id: string, api: string) => call(api) } }
  const log = { warn: (line: string) => said.push(JSON.parse(line.slice('SHIM_GUARD '.length)) as Said) }
  new Function('globalThis', 'chrome', 'console', source)(worker, chrome, log)
  return { said, openPage: () => onUpdated(1, { status: 'complete' }, { url: 'http://127.0.0.1/shim-guard' }) }
}

const refusal = () => Promise.reject(new Error('The extension has no permission to use it.'))

describe('the guard probe of the bridge', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('says each time it starts', () => {
    expect(startProbe(refusal).said.map((s) => s.name)).toEqual(['started'])
  })

  it('names the call that is left without an answer', async () => {
    const probe = startProbe((api) => (api === 'downloads' ? new Promise(() => {}) : refusal()))
    probe.openPage()
    await vi.advanceTimersByTimeAsync(6000)
    expect(probe.said.filter((s) => s.name === 'waiting')).toEqual([{ name: 'waiting', ok: true, value: 'downloads' }])
    expect(probe.said.some((s) => s.name === 'done')).toBe(false)
  })

  it('says nothing of waiting when every call is answered', async () => {
    const probe = startProbe(refusal)
    probe.openPage()
    await vi.advanceTimersByTimeAsync(6000)
    expect(probe.said.some((s) => s.name === 'done')).toBe(true)
    expect(probe.said.some((s) => s.name === 'waiting')).toBe(false)
  })
})
