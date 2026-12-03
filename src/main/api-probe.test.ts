// The API probe (compat/api-probe/background.js) runs in every engine run that loads the extensions, and again each time its worker is started: what
// it calls must leave the tabs of the suites as they are. Its script is run here over a `chrome` that records the calls.

import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

const script = readFileSync(new URL('../../compat/api-probe/background.js', import.meta.url), 'utf8')

/** Runs the probe in a window of three tabs, the last one on screen. Answers the tabs it asked to discard and what it reported. */
async function run(): Promise<{ discarded: unknown[]; calls: Record<string, string> }> {
  const tabs = [{ id: 1, active: false }, { id: 2, active: false }, { id: 3, active: true }]
  const discarded: unknown[] = []
  const own: Record<string, Record<string, unknown>> = {
    tabs: {
      query: async (query: { active?: boolean }) => tabs.filter((tab) => query.active === undefined || tab.active === query.active),
      discard: async (id: unknown) => void discarded.push(id),
      create: async () => ({ id: 9 }),
      remove: async () => undefined
    }
  }
  const chrome = new Proxy(own, { get: (namespaces, name: string) => namespaces[name] ?? new Proxy({}, { get: () => async () => ({}) }) })
  let report: (line: string) => void = () => undefined
  const reported = new Promise<string>((resolve) => (report = resolve))
  new Function('chrome', 'console', script)(chrome, { warn: vi.fn((line: string) => report(line)) })
  const line = await reported
  return { discarded, calls: (JSON.parse(line.slice('API_PROBE '.length)) as { calls: Record<string, string> }).calls }
}

describe('the API probe', () => {
  it('calls tabs.discard on the tab on screen only, which the engine keeps: no tab of a suite is unloaded', async () => {
    const { discarded, calls } = await run()
    expect(calls['tabs.discard']).toBe('ok')
    expect(discarded).toEqual([3])
  })
})
