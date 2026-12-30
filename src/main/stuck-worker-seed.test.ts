// scripts/stuck-worker-seed.cjs runs inside an Electron of its own, which the unit tests do not start: it is loaded here against a stand-in of the `electron` module.

import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { afterEach, expect, it, vi } from 'vitest'

const require = createRequire(import.meta.url)
const nodeModule = require('node:module') as { _load: (this: unknown, request: string, ...rest: unknown[]) => unknown }
const script = fileURLToPath(new URL('../../scripts/stuck-worker-seed.cjs', import.meta.url))

/** Loads the script as the engine suite starts it, on a page that answers with `left`, and gives the exit code it asked for. */
async function run(left: () => Promise<unknown>): Promise<{ code: unknown; opened: unknown[] }> {
  const exit = vi.fn()
  const opened: unknown[] = []
  const electron = {
    app: { whenReady: () => Promise.resolve(), setActivationPolicy: () => undefined, exit },
    session: { fromPath: (folder: string) => ({ folder }) },
    BrowserWindow: class {
      webContents = { executeJavaScript: left }
      constructor(options: unknown) {
        opened.push(options)
      }
      loadURL(url: string): Promise<void> {
        opened.push(url)
        return Promise.resolve()
      }
    }
  }
  const original = nodeModule._load
  const argv = process.argv
  nodeModule._load = function (this: unknown, request: string, ...rest: unknown[]) {
    return request === 'electron' ? electron : original.call(this, request, ...rest)
  }
  process.argv = ['electron', script, '--user-data-dir=/tmp/seed', '/tmp/session', 'http://127.0.0.1:1/']
  try {
    delete require.cache[script]
    require(script)
  } finally {
    nodeModule._load = original
    process.argv = argv
  }
  await vi.waitFor(() => expect(exit).toHaveBeenCalled())
  return { code: exit.mock.calls[0]![0], opened }
}

afterEach(() => vi.restoreAllMocks())

it('opens the folder it is given in a window that is not shown, says what it left, and ends', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
  const { code, opened } = await run(async () => ({ active: 'activated', waiting: 'installed' }))
  expect(code).toBe(0)
  expect(opened).toEqual([{ show: false, webPreferences: { session: { folder: '/tmp/session' }, backgroundThrottling: false } }, 'http://127.0.0.1:1/'])
  // The words the suite looks for (smoke-stuck-worker.ts).
  expect(log).toHaveBeenCalledWith('stuck-worker-seed: {"active":"activated","waiting":"installed"}')
})

it('ends with an error and its reason when the page cannot do it, so that the suite fails on its first check', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const { code } = await run(() => Promise.reject(new Error('no worker here')))
  expect(code).toBe(1)
  expect(String(error.mock.calls[0]?.[1])).toContain('no worker here')
})
