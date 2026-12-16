// The API probe (compat/api-probe/background.js) runs in every engine run that loads the extensions, and again each time its worker is started: what
// it calls must leave the tabs of the suites as they are. Its script is run here over a `chrome` that records the calls.

import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

const script = readFileSync(new URL('../../compat/api-probe/background.js', import.meta.url), 'utf8')

/** Runs the probe in a window of three tabs, the last one on screen. Answers the tabs it asked to discard and to close, and what it reported. */
async function run(session: Record<string, unknown> = {}): Promise<{ created: number; discarded: unknown[]; removed: unknown[]; calls: Record<string, string> }> {
  let created = 0
  const tabs = [{ id: 1, active: false }, { id: 2, active: false }, { id: 3, active: true }]
  const discarded: unknown[] = []
  const removed: unknown[] = []
  const own: Record<string, Record<string, unknown>> = {
    // Kept by the browser from one start of the worker to the next.
    storage: {
      session: { get: async (key: string) => ({ [key]: session[key] }), set: async (values: Record<string, unknown>) => void Object.assign(session, values) },
      local: { get: async () => ({ probe: 1 }), set: async () => undefined }
    },
    tabs: {
      query: async (query: { active?: boolean }) => tabs.filter((tab) => query.active === undefined || tab.active === query.active),
      discard: async (id: unknown) => void discarded.push(id),
      create: async () => (created++, { id: 9 }),
      remove: async (id: unknown) => void removed.push(id)
    }
  }
  const chrome = new Proxy(own, { get: (namespaces, name: string) => namespaces[name] ?? new Proxy({}, { get: () => async () => ({}) }) })
  let report: (line: string) => void = () => undefined
  const reported = new Promise<string>((resolve) => (report = resolve))
  new Function('chrome', 'console', script)(chrome, { warn: vi.fn((line: string) => report(line)) })
  const line = await reported
  return { created, discarded, removed, calls: (JSON.parse(line.slice('API_PROBE '.length)) as { calls: Record<string, string> }).calls }
}

describe('the API probe', () => {
  it('calls tabs.discard on a tab of its own, which it closes after: no tab of a suite is ever unloaded, whenever its worker starts', async () => {
    const { discarded, removed, calls } = await run()
    expect(calls['tabs.discard']).toBe('ok')
    // 9 is the tab the probe made; 1, 2 and 3 are the tabs of the window, the last one on screen.
    expect(discarded).toEqual([9])
    expect(removed).toContain(9)
  })
  it('makes its tabs once in a run of the browser: a new start of its worker leaves the tabs of the suite alone, and reports what the first one found', async () => {
    const session: Record<string, unknown> = {}
    expect((await run(session)).created).toBe(2)
    const again = await run(session)
    expect(again.created).toBe(0)
    expect(again.calls['tabs.create+remove']).toBe('ok')
    expect(again.calls['tabs.discard']).toBe('ok')
  })
})
