// The timed write of the page index does not hold the process (it is made piece by piece and written aside), and never lets an older index
// replace a newer one nor bring back an erased one: the flush at quit and an erasure that come while it is in flight win.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IndexedPage } from '@shared/page-index'
import { PAGE_INDEX_SAVE_DELAY_MS, PageIndexBook } from './page-index'
import { tempDir } from './temp-dir'

/** `length` characters of page text, with letters of more than one byte: the size check of the write counts bytes. */
const page = (name: string, length = 100): IndexedPage => ({ url: `https://${name}.org/`, title: `Été ${name} 😀`, text: `${name} ${'déjà vu '.repeat(length / 8)}`.trim(), at: 1 })

type Index = ReturnType<PageIndexBook['of']>
const isWriting = (index: Index): boolean => (index as unknown as { writing: boolean }).writing

/** Waits for the write in flight to end (the timers are faked, the disk is not): see history-async-writes.test.ts. */
const settle = (index: Index): Promise<void> =>
  new Promise((resolve, reject) => {
    const start = Date.now()
    const tick = (): void => {
      if (!isWriting(index)) resolve()
      else if (Date.now() - start > 4000) reject(new Error('the write in flight did not end'))
      else void setImmediate(tick)
    }
    tick()
  })

/** Counts the pages turned into text, whether one at a time or as a whole list. */
function countSerialized(): { pages: () => number } {
  const real = JSON.stringify
  let pages = 0
  vi.spyOn(JSON, 'stringify').mockImplementation((value: unknown, ...rest) => {
    pages += Array.isArray(value) ? value.length : typeof value === 'object' && value !== null && 'url' in value ? 1 : 0
    return real(value, ...(rest as []))
  })
  return { pages: () => pages }
}

const onDisk = (dir: string): string[] => (JSON.parse(readFileSync(join(dir, 'page-index.json'), 'utf8')) as IndexedPage[]).map((p) => p.url)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('the timed write of the page index', () => {
  it('lets the process go on between the pieces of a large index, and writes the same text', async () => {
    const dir = tempDir('lucium-page-index-')
    const book = new PageIndexBook(dir)
    const index = book.of('default')
    const pages = Array.from({ length: 80 }, (_, i) => page(`p${i}`, 16_000))
    for (const each of pages) index.add(each)
    const serialized = countSerialized()

    // The most pages made into text between two turns of the event loop.
    let seen = 0
    let most = 0
    let watching = true
    const watch = (): void => {
      most = Math.max(most, serialized.pages() - seen)
      seen = serialized.pages()
      if (watching) setImmediate(watch)
    }
    setImmediate(watch)

    vi.advanceTimersByTime(PAGE_INDEX_SAVE_DELAY_MS)
    expect(existsSync(join(dir, 'page-index.json'))).toBe(false)
    await settle(index)
    watching = false
    most = Math.max(most, serialized.pages() - seen)

    expect(serialized.pages()).toBe(80)
    expect(most).toBeLessThan(40)
    vi.restoreAllMocks()
    expect(readFileSync(join(dir, 'page-index.json'), 'utf8')).toBe(JSON.stringify([...pages].reverse()))
  })

  it('is written at once by the flush of the quit while it is still in flight, and the older text does not replace it', async () => {
    const dir = tempDir('lucium-page-index-')
    const book = new PageIndexBook(dir)
    const index = book.of('default')
    index.add(page('a'))
    vi.advanceTimersByTime(PAGE_INDEX_SAVE_DELAY_MS)
    expect(isWriting(index)).toBe(true)
    expect(book.flush()).toBe(true)
    expect(onDisk(dir)).toEqual(['https://a.org/'])

    await settle(index)
    vi.advanceTimersByTime(PAGE_INDEX_SAVE_DELAY_MS)
    index.add(page('b'))
    vi.advanceTimersByTime(PAGE_INDEX_SAVE_DELAY_MS)
    index.add(page('c'))
    expect(book.flush()).toBe(true)
    await settle(index)
    expect(onDisk(dir)).toEqual(['https://c.org/', 'https://b.org/', 'https://a.org/'])
    expect(readdirSync(dir)).toEqual(['page-index.json'])
  })

  it('writes again what changed while it was in flight', async () => {
    const dir = tempDir('lucium-page-index-')
    const index = new PageIndexBook(dir).of('default')
    index.add(page('a'))
    vi.advanceTimersByTime(PAGE_INDEX_SAVE_DELAY_MS)
    index.add(page('b'))
    // The timer of this change comes while the first write runs: one write at a time, they share a temporary file.
    vi.advanceTimersByTime(PAGE_INDEX_SAVE_DELAY_MS)
    await settle(index)
    expect(onDisk(dir)).toEqual(['https://a.org/'])

    vi.advanceTimersByTime(PAGE_INDEX_SAVE_DELAY_MS)
    await settle(index)
    expect(onDisk(dir)).toEqual(['https://b.org/', 'https://a.org/'])
  })

  it('does not bring back an erased index, nor go on making its text', async () => {
    const dir = tempDir('lucium-page-index-')
    const book = new PageIndexBook(dir)
    const index = book.of('default')
    index.add(page('secret'))
    vi.advanceTimersByTime(PAGE_INDEX_SAVE_DELAY_MS)
    const serialized = countSerialized()
    expect(book.eraseAll()).toBe(true)
    await settle(index)
    expect(serialized.pages()).toBe(0)
    expect(readdirSync(dir)).toEqual([])
  })

  it('says a write that failed, and tries again at the next change', async () => {
    const dir = tempDir('lucium-page-index-')
    // A folder where the temporary file goes: the write cannot open it.
    mkdirSync(join(dir, 'page-index.json.tmp-async'))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const index = new PageIndexBook(dir).of('default')
    index.add(page('a'))
    vi.advanceTimersByTime(PAGE_INDEX_SAVE_DELAY_MS)
    await settle(index)
    expect(error).toHaveBeenCalledWith('[page-index] page-index.json could not be written:', expect.anything())
    expect(vi.getTimerCount()).toBe(0)

    rmdirSync(join(dir, 'page-index.json.tmp-async'))
    index.add(page('b'))
    vi.advanceTimersByTime(PAGE_INDEX_SAVE_DELAY_MS)
    await settle(index)
    expect(onDisk(dir)).toEqual(['https://b.org/', 'https://a.org/'])
  })
})
