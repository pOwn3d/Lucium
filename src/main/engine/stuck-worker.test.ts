// A worker that was installed and never activated (its registration read back from the disk): Lucium asks for its activation when the site registers it again.

import { runInNewContext } from 'node:vm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WORKER_PROBE_WORLD, stuckWorkerProbe, watchStuckWorkers, type ProbedPage } from './stuck-worker'

const SCOPE = 'https://files.example/sw/'
interface Registration {
  scope: string
  installing: object | null
  waiting: object | null
  active: object | null
}
const registration = (patch: Partial<Registration>): Registration => ({ scope: SCOPE, installing: null, waiting: null, active: null, ...patch })

/** A page of `url` that runs the probe for real, on a registration of the test. */
function page(url: string, found: Registration | undefined | Error) {
  const run = vi.fn((_world: number, scripts: Array<{ code: string }>): Promise<unknown> =>
    Promise.resolve(runInNewContext(scripts[0]!.code, { navigator: { serviceWorker: { getRegistration: async () => { if (found instanceof Error) throw found; return found } } } })))
  return { run, page: { isDestroyed: () => false, getURL: () => url, executeJavaScriptInIsolatedWorld: run } satisfies ProbedPage }
}

function session(pages: ProbedPage[], start: (scope: string) => Promise<unknown> = async () => ({})) {
  let told: ((event: unknown, details: { scope: string }) => void) | undefined
  const startWorkerForScope = vi.fn(start)
  watchStuckWorkers({ on: (_event, listener) => (told = listener), startWorkerForScope }, () => pages, false)
  return { startWorkerForScope, register: (scope = SCOPE) => told!({}, { scope }) }
}
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5))

afterEach(() => vi.restoreAllMocks())

describe('a worker that waits with none active', () => {
  it('is activated when the page registers it again', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const site = page('https://files.example/dl/abc', registration({ waiting: {} }))
    const { register, startWorkerForScope } = session([page('https://other.example/', undefined).page, site.page])
    register()
    await vi.waitFor(() => expect(startWorkerForScope).toHaveBeenCalledWith(SCOPE))
    expect(site.run.mock.calls[0]![0]).toBe(WORKER_PROBE_WORLD)
    // The log names the site, never the page (its address is the key of the files).
    await vi.waitFor(() => expect(log).toHaveBeenCalled())
    expect(JSON.stringify(log.mock.calls)).not.toContain('abc')
  })

  it('is asked about once while the answer is on its way', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const site = page('https://files.example/dl/abc', registration({ waiting: {} }))
    const { register, startWorkerForScope } = session([site.page])
    register()
    register()
    await settle()
    expect([site.run.mock.calls.length, startWorkerForScope.mock.calls.length]).toEqual([1, 1])
    register()
    await settle()
    expect(site.run).toHaveBeenCalledTimes(2)
  })
})

describe('any other worker is left alone', () => {
  it.each([
    ['an update the site holds back', registration({ waiting: {}, active: {} })],
    ['a worker that is active', registration({ active: {} })],
    ['a first installation', registration({ installing: {} })],
    ['a registration of another scope', registration({ scope: 'https://files.example/', waiting: {} })],
    ['no registration', undefined]
  ])('%s', async (_what, found) => {
    const site = page('https://files.example/dl/abc', found)
    const { register, startWorkerForScope } = session([site.page])
    register()
    await settle()
    expect(site.run).toHaveBeenCalledTimes(1)
    expect(startWorkerForScope).not.toHaveBeenCalled()
  })

  it('an extension, or a site with no page of its own on show (a frame has its storage apart)', async () => {
    const other = page('https://other.example/', registration({ waiting: {} }))
    const { register } = session([other.page])
    register('chrome-extension://abcdefghijklmnopabcdefghijklmnop/')
    register()
    await settle()
    expect(other.run).not.toHaveBeenCalled()
  })
})

it('a page that cannot answer, or a worker that does not start, leaves a line in the log', async () => {
  const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  session([page('https://files.example/', new Error('page gone')).page]).register()
  session([page('https://files.example/', registration({ waiting: {} })).page], () => Promise.reject(new Error('Failed to start'))).register()
  await vi.waitFor(() => expect(log.mock.calls.map((call) => call[1])).toEqual(expect.arrayContaining(['page gone', 'Failed to start'])))
})

it('the scope is written in the probe as text, never as code', () => {
  expect(stuckWorkerProbe('https://a.example/"+alert(1)+"/')).toContain(JSON.stringify('https://a.example/"+alert(1)+"/'))
})
