import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { syncFolderOf } from './durable-write'
import { ExtensionLedger, LEDGER_MAX_BYTES } from './engine/extension-ledger'
import { takePersistenceNotices } from './persistence-notices'
import { DAILY_COPIES_KEPT, SET_ASIDE_FREEZE_MS, allowWrites, copyDaily, hasSetAsideFiles, sideFiles, writeFileAtomic, writesRefused } from './persist'
import { StateStore, loadState, readState } from './store'
import { sweepStoredImages } from './shell/space-image-sweep'
import { tempDir } from './temp-dir'

const dir = () => tempDir('lucium-data-files-')
const written = (): string => {
  const path = join(dir(), 'state.json')
  new StateStore(loadState(path), path).flush()
  return path
}
const systemError = (code: string) => Object.assign(new Error(code), { code })

afterEach(() => {
  vi.restoreAllMocks()
  takePersistenceNotices()
})

describe('a state the system refuses to read', () => {
  it('stays in place, is not written over, and the person is told', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const path = written()
    const before = readFileSync(path, 'utf8')
    takePersistenceNotices()
    const loaded = readState(path, undefined, () => {
      throw systemError('EBUSY')
    })
    expect(loaded).toMatchObject({ readable: false, fresh: false })
    expect(sideFiles(path, 'corrupt')).toEqual([])
    expect(writesRefused(path)).toBe(true)
    expect(() => writeFileAtomic(path, 'x')).toThrow()
    expect(readFileSync(path, 'utf8')).toBe(before)
    expect(takePersistenceNotices()).toMatchObject([{ kind: 'unreadable' }])
    allowWrites(path)
  })

  it('is asked for again before it is given up', () => {
    const path = written()
    let asked = 0
    const loaded = readState(path, undefined, (file) => {
      if (++asked < 3) throw systemError('EPERM')
      return readFileSync(file, 'utf8')
    })
    expect(loaded.readable).toBe(true)
  })
})

describe('the daily copy of the whole state', () => {
  it('is made at the launch that reads the state, once a day', () => {
    const path = written()
    readState(path)
    readState(path)
    expect(sideFiles(path, 'daily')).toHaveLength(1)
    expect(readFileSync(sideFiles(path, 'daily')[0]!, 'utf8')).toBe(readFileSync(path, 'utf8'))
  })

  it('keeps the most recent ones only', () => {
    const path = written()
    for (let day = 1; day <= DAILY_COPIES_KEPT + 2; day++) copyDaily(path, new Date(Date.UTC(2026, 0, day)))
    const names = sideFiles(path, 'daily').map((file) => basename(file))
    expect(names).toHaveLength(DAILY_COPIES_KEPT)
    expect(names[0]).toBe('state.json.daily-2026-01-07')
  })
})

describe('a file set aside', () => {
  it('stops keeping what it names after thirty days', () => {
    const path = written()
    const now = 1_800_000_000_000
    writeFileSync(`${path}.corrupt-${now}`, '{')
    expect(hasSetAsideFiles(path, now + SET_ASIDE_FREEZE_MS - 1)).toBe(true)
    expect(hasSetAsideFiles(path, now + SET_ASIDE_FREEZE_MS)).toBe(false)
  })

  it('is offered back when the version that wrote it reads it after all', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const path = written()
    const copy = `${path}.future-1800000000000`
    writeFileSync(copy, readFileSync(path, 'utf8'))
    const state = JSON.parse(readFileSync(path, 'utf8'))
    writeFileSync(path, JSON.stringify({ ...state, writtenBy: '1.0.0' }))
    takePersistenceNotices()
    readState(path, '2.0.0')
    expect(takePersistenceNotices()).toContainEqual({ kind: 'copy-to-resume', file: 'state.json', copy })
  })
})

describe('the pictures of spaces', () => {
  it('none goes while a state set aside waits beside the file', () => {
    const data = dir()
    const store = { sweep: vi.fn(() => 1) }
    const empty = { spaces: [], sessions: [], tabs: [] }
    expect(sweepStoredImages(store, empty, data)).toBe(1)
    writeFileSync(join(data, `state.json.corrupt-${Date.now()}`), '{')
    expect(sweepStoredImages(store, empty, data)).toBe(0)
    expect(store.sweep).toHaveBeenCalledTimes(1)
  })
})

describe('the ledger of the extensions', () => {
  it('sets a damaged file aside instead of writing over it', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const path = join(dir(), 'ledger.json')
    writeFileSync(path, '{ not json')
    new ExtensionLedger(path).record('p', 'e', '1')
    expect(sideFiles(path, 'corrupt')).toHaveLength(1)
  })

  it('never writes more than it reads', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const path = join(dir(), 'ledger.json')
    const ledger = new ExtensionLedger(path)
    ledger.record('p', 'e', '1')
    ledger.keepShowRules('p', 'e', 'x'.repeat(LEDGER_MAX_BYTES))
    expect(new ExtensionLedger(path).versionOf('p', 'e')).toBe('1')
    expect(existsSync(path)).toBe(true)
  })
})

describe('the folder of a file written aside', () => {
  it.skipIf(process.platform === 'win32')('is flushed, and a refusal is said', () => {
    const synced: number[] = []
    const path = join(dir(), 'a')
    syncFolderOf(path, (fd) => void synced.push(fd))
    expect(synced).toHaveLength(1)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    syncFolderOf(path, () => {
      throw systemError('EINVAL')
    })
    expect(warn).toHaveBeenCalled()
  })

  it('is empty of temporary files after a write', () => {
    const folder = dir()
    writeFileAtomic(join(folder, 'a'), 'x')
    expect(readdirSync(folder)).toEqual(['a'])
  })
})
