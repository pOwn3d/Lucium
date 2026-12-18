// The timed write of the history does not hold the process (HistoryStore with asyncWrites), and never lets an older text replace a newer one:
// a flush or an erasure that comes while it is in flight wins.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HistoryBook, HistoryStore } from './history'
import { takePersistenceNotices } from './persistence-notices'
import { saveBeforeQuit } from './shell/system-quit'
import { tempDir } from './temp-dir'

const SAVE_DELAY_MS = 30_000
const FORGET_DELAY_MS = 2000

/** How long the disk of this test holds a file it has just written before the write answers: 0 outside the test of a slow disk. */
const disk = vi.hoisted(() => ({ holdMs: 0 }))
vi.mock('./durable-write', async (original) => {
  const real = await original<typeof import('./durable-write')>()
  const { setTimeout: wait } = await import('node:timers/promises')
  return {
    ...real,
    writeDurableFileAsync: async (path: string, data: string | Uint8Array): Promise<void> => {
      await real.writeDurableFileAsync(path, data)
      if (disk.holdMs > 0) await wait(disk.holdMs)
    }
  }
})

/**
 * Waits for the write in flight to end (the timers are faked, the disk is not). It waits for the store to say so rather than for a time: a slow
 * Windows runner took longer than the 300 ms once given to the disk, and the temporary file was still there when the test looked (see store-async-writes).
 */
const settle = (history: HistoryStore): Promise<void> =>
  new Promise((resolve, reject) => {
    const start = Date.now()
    const tick = (): void => {
      if (!(history as unknown as { writing: boolean }).writing) resolve()
      else if (Date.now() - start > 4000) reject(new Error('the write in flight did not end'))
      else void setImmediate(tick)
    }
    tick()
  })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})
afterEach(() => {
  disk.holdMs = 0
  vi.useRealTimers()
  takePersistenceNotices()
})

const store = (): { history: HistoryStore; path: string } => {
  const path = join(tempDir('lucium-history-async-'), 'h.json')
  return { history: new HistoryStore(path, { asyncWrites: true }), path }
}

describe('the timed write of the history', () => {
  it('leaves the process free while the disk takes the file, then puts the pages on disk', async () => {
    const { history, path } = store()
    history.record('https://a.fr/', 'A', 1)
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    // The timer's callback has run and nothing has been written yet: the write is in the file system's hands.
    expect(existsSync(path)).toBe(false)
    await settle(history)
    expect(readFileSync(path, 'utf8')).toContain('https://a.fr/')
    expect(history.isDirty()).toBe(false)
    expect(existsSync(`${path}.tmp-async`)).toBe(false)
  })

  it('writes the pages that came in while a write was in flight', async () => {
    const { history, path } = store()
    history.record('https://a.fr/', 'A', 1)
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    history.record('https://b.fr/', 'B', 2)
    await settle(history)
    expect(history.isDirty()).toBe(true)
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    await settle(history)
    const text = readFileSync(path, 'utf8')
    expect(text).toContain('https://a.fr/')
    expect(text).toContain('https://b.fr/')
    expect(history.isDirty()).toBe(false)
  })

  it('does not replace what a flush wrote while it was in flight with an older text', async () => {
    const { history, path } = store()
    history.record('https://a.fr/', 'A', 1)
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    history.record('https://b.fr/', 'B', 2)
    expect(history.flush()).toBe(true)
    await settle(history)
    const text = readFileSync(path, 'utf8')
    expect(text).toContain('https://a.fr/')
    expect(text).toContain('https://b.fr/')
    expect(existsSync(`${path}.tmp-async`)).toBe(false)
  })

  it('is waited for to its end on a slow disk: nothing of it is left behind when the test looks', async () => {
    const { history, path } = store()
    disk.holdMs = 600
    history.record('https://a.fr/', 'A', 1)
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(history.flush()).toBe(true)
    await settle(history)
    expect(existsSync(`${path}.tmp-async`)).toBe(false)
  })

  it('does not bring back the pages of a history that was erased while it was in flight', async () => {
    const { history, path } = store()
    history.record('https://a.fr/', 'A', 1)
    expect(history.flush()).toBe(true)
    history.record('https://b.fr/', 'B', 2)
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(history.erase()).toBe(true)
    await settle(history)
    expect(existsSync(path)).toBe(false)
    expect(existsSync(`${path}.tmp-async`)).toBe(false)
    expect(history.size()).toBe(0)
  })
})

describe('the other writes of the history', () => {
  it('stay synchronous by default: the timer writes before it returns', () => {
    const path = join(tempDir('lucium-history-sync-'), 'h.json')
    const history = new HistoryStore(path)
    history.record('https://a.fr/', 'A', 1)
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(readFileSync(path, 'utf8')).toContain('https://a.fr/')
  })
})

describe('le délai d’écriture de l’historique', () => {
  const synchronous = (): { history: HistoryStore; path: string } => {
    const path = join(tempDir('lucium-history-delay-'), 'h.json')
    return { history: new HistoryStore(path), path }
  }

  it('écrit une visite 30 s après, pas avant', () => {
    const { history, path } = synchronous()
    history.record('https://a.fr/', 'A', 1)
    vi.advanceTimersByTime(29_999)
    expect(existsSync(path)).toBe(false)
    vi.advanceTimersByTime(1)
    expect(readFileSync(path, 'utf8')).toContain('https://a.fr/')
  })

  it('écrit la première visite 30 s après, même quand d’autres la suivent toutes les 5 s', () => {
    const { history, path } = synchronous()
    for (let visit = 0; visit < 6; visit++) {
      history.record(`https://a.fr/${visit}`, 'A', visit + 1)
      vi.advanceTimersByTime(5_000)
    }
    expect(readFileSync(path, 'utf8')).toContain('https://a.fr/0')
  })

  it('n’attend pas 30 s pour un effacement, même quand une visite attend déjà', () => {
    const { history, path } = synchronous()
    history.record('https://a.fr/', 'A', 1)
    history.record('https://b.fr/', 'B', 2)
    history.flush()
    history.record('https://c.fr/', 'C', 3)
    history.remove('https://a.fr/')
    vi.advanceTimersByTime(FORGET_DELAY_MS)
    const text = readFileSync(path, 'utf8')
    expect(text).not.toContain('https://a.fr/')
    expect(text).toContain('https://c.fr/')
  })

  it('n’attend pas 30 s pour un effacement fait pendant une écriture', async () => {
    const { history, path } = store()
    history.record('https://a.fr/', 'A', 1)
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    history.remove('https://a.fr/')
    await settle(history)
    vi.advanceTimersByTime(FORGET_DELAY_MS)
    await settle(history)
    expect(readFileSync(path, 'utf8')).not.toContain('https://a.fr/')
  })

  it('écrit à la fermeture une visite encore en attente, dans chaque profil', () => {
    const dir = tempDir('lucium-history-quit-')
    const book = new HistoryBook(dir, () => true, true)
    book.of('default').record('https://a.fr/', 'A', 1)
    book.of('travail').record('https://b.fr/', 'B', 2)
    saveBeforeQuit({ store: { flush: () => {} }, history: book, pageIndex: { flush: () => {} }, engine: { flushDownloadResume: () => {}, flushStrictTransport: () => {} } })
    expect(readFileSync(join(dir, 'history.json'), 'utf8')).toContain('https://a.fr/')
    expect(readFileSync(join(dir, 'history-travail.json'), 'utf8')).toContain('https://b.fr/')
  })
})
