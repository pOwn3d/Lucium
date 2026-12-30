// « Relancer » on a download that was cut, in the window: what is left of the file goes, the engine is asked, and a server that gives nothing is told.

import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { DownloadInfo } from '@shared/model'

vi.mock('electron', async () => (await import('../engine/electron-page.test-support')).electronStub({}))
const { Browser } = await import('./browser')
const shell = Browser.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => Promise<void>>

let dir = ''
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'lucium-retry-shell-'))))
afterEach(() => rmSync(dir, { recursive: true, force: true }))

async function retry(patch: Partial<DownloadInfo>, began = true, removed = false) {
  const path = join(dir, 'a.zip.lcpart')
  writeFileSync(path, 'half')
  const row: DownloadInfo = { id: 'dl-1', filename: 'a.zip', url: 'https://a.example/a.zip', path, state: 'interrupted', receivedBytes: 4, totalBytes: 8, startedAt: Date.now() - 1000, retryable: true, ...patch }
  const leader = { downloads: [row] }
  const retryDownload = vi.fn(async () => {
    if (removed) leader.downloads = []
    return began
  })
  const window = { leader, engine: { retryDownload }, showToast: vi.fn() }
  await shell['retryDownload']!.call(window, 'dl-1')
  return { asked: window.engine.retryDownload.mock.calls.length, told: window.showToast.mock.calls.map((call: unknown[]) => call[0]), left: existsSync(path) }
}

it('removes the piece that cannot go on and asks again, without a word when it begins', async () => {
  expect(await retry({})).toEqual({ asked: 1, told: [], left: false })
})

it('keeps the piece Chromium can carry on', async () => {
  expect(await retry({ resumable: true })).toEqual({ asked: 1, told: [], left: true })
})

it('tells the person when the server gave nothing', async () => {
  const { told } = await retry({}, false)
  expect(told).toHaveLength(1)
  expect(told[0]).toContain('a.zip')
})

it('says nothing for a row that was removed meanwhile', async () => {
  expect((await retry({}, false, true)).told).toEqual([])
})

it.each([['only its page can', { retryable: false }], ['it runs', { state: 'progressing' as const }]])('does nothing when %s', async (_why, patch) => {
  expect(await retry(patch)).toEqual({ asked: 0, told: [], left: true })
})
