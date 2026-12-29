// The real methods of the shell on a stand-in for the window: which downloads reach the file of the next launch, and what takes them out of it.

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DownloadInfo } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  return new Proxy({} as Record<string, unknown>, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
const { Browser } = await import('./browser')
const { initDownloadHistory } = await import('../download-history-store')
const shell = methodsOf(Browser.prototype)

let dir: string
let path: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lucium-downloads-wiring-'))
  path = join(dir, 'downloads.json')
  initDownloadHistory(path)
})
afterEach(() => {
  initDownloadHistory(null)
  rmSync(dir, { recursive: true, force: true })
})

const row = (patch: Partial<DownloadInfo> = {}): DownloadInfo => ({ id: 'dl-1', profileId: 'default', filename: 'f.zip', url: 'https://a.example/f.zip', path: '/files/f.zip', state: 'completed', receivedBytes: 1, totalBytes: 1, startedAt: 1000, ...patch })

function windowOf({ isPrivate = false, historyOff = false } = {}) {
  const state = { settings: { historyOff, profiles: {} }, spaces: [{ id: 's', profileId: 'work' }], tabs: [{ id: 't', spaceId: 's', url: 'https://a.example/' }] }
  const fake = fakeBrowser({
    win: { isDestroyed: () => false, setProgressBar: () => undefined },
    store: { get: () => state },
    isPrivate: () => isPrivate,
    isSecondary: () => false,
    ownerOf: () => undefined,
    downloads: [],
    dismissedDownloads: new Set(),
    downloadSources: new Map(),
    engine: { forgetSavedDownload: () => undefined, cancelDownload: () => undefined },
    publish: () => undefined,
    keepDownloads: shell['keepDownloads'],
    profileOfTab: shell['profileOfTab']
  })
  const self = fake.self as unknown as { leader: unknown; downloads: DownloadInfo[] }
  self.leader = self
  const run = (name: string, ...args: unknown[]) => shell[name]!.call(fake.self, ...args)
  return { self, note: (download: DownloadInfo, tab?: string) => run('noteDownload', download, tab), run }
}
const kept = () => {
  const store = initDownloadHistory(path)
  return store.read(50)
}
const flush = async () => (await import('../download-history-store')).downloadHistory().flush()

describe('the downloads the next launch finds', () => {
  it('are the finished ones of a normal window', async () => {
    const w = windowOf()
    w.note(row())
    await flush()
    expect(kept().map((d) => d.filename)).toEqual(['f.zip'])
  })

  it.each([
    ['a private window', { isPrivate: true }, row()],
    ['a private tab', {}, row({ private: true })],
    ['a profile whose history is off', { historyOff: true }, row()]
  ])('are none for %s', async (_name, kind, download) => {
    windowOf(kind).note(download)
    await flush()
    expect(kept()).toEqual([])
  })

  it('takes the profile of the tab that asked when the engine does not name it, even once that tab is gone', async () => {
    const w = windowOf()
    w.note(row({ profileId: undefined, state: 'progressing' }), 't')
    w.note(row({ profileId: undefined }))
    await flush()
    expect(kept().map((d) => d.profileId)).toEqual(['work'])
  })

  it('lose the row taken off the list', async () => {
    const w = windowOf()
    w.note(row())
    w.run('clearDownload', 'dl-1')
    await flush()
    expect(kept()).toEqual([])
  })

  it('lose at once what an erasure of the history covers, and only that', () => {
    const w = windowOf()
    w.note(row())
    w.note(row({ id: 'dl-2', filename: 'work.zip', profileId: 'work' }))
    w.run('forgetDownloads', { profileId: 'default' })
    expect(w.self.downloads.map((d) => d.filename)).toEqual(['work.zip'])
    expect(kept().map((d) => d.filename)).toEqual(['work.zip'])
  })
  it('are asked to go by the erasure of a profile, of a site and of a span', () => {
    const fake = fakeBrowser({ isPrivate: () => false, dispatch: () => undefined, leader: { slept: { forgetPages: () => undefined } }, engine: { forgetStrictHosts: () => undefined }, showToast: () => undefined, history: { of: () => ({ between: () => [], removeBetween: () => 0 }) }, store: { get: () => ({ spaces: [{ id: 's', profileId: 'default' }], sessions: [], settings: { profiles: {}, profileNames: {} } }) } })
    const asked: unknown[] = []
    ;(fake.self as unknown as { forgetDownloads: unknown }).forgetDownloads = (what: unknown) => asked.push(what)
    const site = { host: 'a.example', subdomains: true }
    shell['forgetClosedPages']!.call(fake.self, 'default')
    shell['forgetClosedPages']!.call(fake.self, 'default', site)
    shell['forgetHistoryRange']!.call(fake.self, 'hour', 'default', 7_200_000)
    expect(asked).toEqual([{ profileId: 'default' }, { profileId: 'default', site }, { profileId: 'default', from: 3_600_000, to: expect.any(Number) }])
  })
})
