// What a watcher of the histories is told (`chrome.history.onVisited`, `onVisitRemoved`), and what the lock keeps from it.

import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/nonexistent/lucium-test', on: () => {} } }))

const { HistoryBook } = await import('./history')

function rig() {
  const veil = { all: false, spaces: new Set<string>() }
  const book = new HistoryBook(mkdtempSync(join(tmpdir(), 'lucium-history-watch-')), () => true, false, () => veil)
  const told: Array<[string, unknown]> = []
  book.watch((profileId, change) => told.push([profileId, change.kind === 'visited' ? change.entry.url : change]))
  return { book, told, veil }
}

const gone = (urls: string[], all = false) => ({ kind: 'removed', all, urls })

describe('a watcher of the histories', () => {
  it('hears each visit and each forgetting, with the profile', () => {
    const { book, told } = rig()
    const log = book.of('default')
    for (const url of ['https://a.example/', 'https://b.example/', 'https://c.example/', 'https://d.example/']) log.record(url, 'T', 10)
    expect(told).toHaveLength(4)
    told.length = 0
    log.remove('https://a.example/')
    log.remove('https://nowhere.example/')
    log.removeKept('https://b.example/')
    log.removeSite('c.example')
    log.removeBetween(0, 100)
    book.erase('default')
    expect(told.map(([, change]) => change)).toEqual([gone(['https://a.example/']), gone(['https://b.example/']), gone(['https://c.example/']), gone(['https://d.example/']), gone([], true)])
    told.length = 0
    book.of('work').record('https://w.example/', 'W')
    expect(told).toEqual([['work', 'https://w.example/']])
  })

  it('hears nothing of a locked space, nor anything while the application is locked', () => {
    const { book, told, veil } = rig()
    book.of('default', 'secret').record('https://s.example/', 'S')
    told.length = 0
    veil.spaces.add('secret')
    book.of('default', 'secret').record('https://s.example/', 'S')
    book.of('default').removeSite('s.example')
    veil.all = true
    book.of('default').record('https://a.example/', 'A')
    book.erase('default')
    expect(told).toEqual([])
  })

  it('does not lose the visit when a watcher fails', () => {
    const { book } = rig()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    book.watch(() => {
      throw new Error('broken')
    })
    book.of('default').record('https://a.example/', 'A')
    expect(book.of('default').get('https://a.example/')).toBeDefined()
    expect(error).toHaveBeenCalledWith(expect.stringContaining('a watcher'), expect.any(Error))
    error.mockRestore()
  })
})
