import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DOWNLOAD_HISTORY_SAVE_DELAY_MS, DownloadHistoryStore } from './download-history-store'
import type { DownloadInfo } from '@shared/model'

let dir: string
let path: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lucium-downloads-'))
  path = join(dir, 'downloads.json')
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  rmSync(dir, { recursive: true, force: true })
})

const row = (name: string): DownloadInfo => ({ id: name, profileId: 'default', filename: name, url: `https://a.example/${name}`, path: join(dir, name), state: 'completed', receivedBytes: 1, totalBytes: 1, startedAt: 1 })
const always = () => true
const names = (store = new DownloadHistoryStore(path)) => store.read(50).map((d) => d.filename)

describe('the file of the finished downloads', () => {
  it('gives the next launch the rows, in a file of the person alone', () => {
    new DownloadHistoryStore(path).save([row('b.pdf'), row('a.pdf')], always, true)
    expect(names()).toEqual(['b.pdf', 'a.pdf'])
    if (process.platform !== 'win32') expect(statSync(path).mode & 0o777).toBe(0o600)
  })

  it('writes one file for a burst of changes, shortly after', () => {
    vi.useFakeTimers()
    const store = new DownloadHistoryStore(path)
    store.save([row('a.pdf'), row('b.pdf')], always)
    store.save([row('a.pdf')], always)
    expect(existsSync(path)).toBe(false)
    vi.advanceTimersByTime(DOWNLOAD_HISTORY_SAVE_DELAY_MS)
    expect(names()).toEqual(['a.pdf'])
  })

  it('writes an erasure at once, and leaves no name in the file', () => {
    const store = new DownloadHistoryStore(path)
    store.save([row('secret.pdf')], always, true)
    store.save([], always, true)
    expect(readFileSync(path, 'utf8')).not.toContain('secret')
  })

  it('does not empty the file at a quit that comes before the list was read', () => {
    new DownloadHistoryStore(path).save([row('a.pdf')], always, true)
    new DownloadHistoryStore(path).flush()
    expect(names()).toEqual(['a.pdf'])
  })

  it('makes no file for a list that never held anything', () => {
    new DownloadHistoryStore(path).save([], always, true)
    expect(existsSync(path)).toBe(false)
  })

  it('says that a file cannot be read, starts empty and writes over it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    for (const text of ['{ not json', '{"downloads":4}']) {
      writeFileSync(path, text)
      expect(names()).toEqual([])
    }
    expect(warn).toHaveBeenCalledTimes(2)
    new DownloadHistoryStore(path).save([], always, true)
    expect(readFileSync(path, 'utf8')).toBe('{"version":1,"downloads":[]}')
  })
})
