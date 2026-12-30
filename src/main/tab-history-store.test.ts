// The file of the Back / Forward lists: what a relaunch gets back, what a damaged file does, and what forgetting takes from it.

import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TAB_HISTORY_MAX, TAB_HISTORY_SAVE_DELAY_MS, TabHistoryStore } from './tab-history-store'

let dir: string
let path: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lucium-tab-history-'))
  path = join(dir, 'tab-history.json')
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  rmSync(dir, { recursive: true, force: true })
})

const page = (url: string) => ({ url, title: url })
const A = 'https://a.example/'
const B = 'https://b.example/'
const C = 'https://c.example/'
const tab = { id: 't', url: C }
const where = { profileId: 'default', session: 'profile:default' }
const read = (urls: string[], index = urls.length - 1) => () => ({ entries: urls.map(page), index })
const urlsOf = (history: { entries: Array<{ url: string }> } | undefined) => history?.entries.map((entry) => entry.url)
/** What the next launch finds. */
const relaunch = () => new TabHistoryStore(path)
const written = () => readFileSync(path, 'utf8')

function recorded(urls = [A, B, C]) {
  const store = new TabHistoryStore(path)
  store.record(tab, where, read(urls))
  store.flush()
  return store
}

describe('the Back / Forward lists across a relaunch', () => {
  it('gives the next launch the list and the place in it, once, in a file of the person alone', () => {
    const store = new TabHistoryStore(path)
    store.record({ id: 't', url: B }, where, read([A, B, C], 1))
    store.flush()
    const next = relaunch()
    expect(next.take({ id: 't', url: B }, where.session)).toEqual({ entries: [page(A), page(B), page(C)], index: 1 })
    expect(next.take({ id: 't', url: B }, where.session)).toBeUndefined()
    expect(statSync(path).mode & 0o777).toBe(process.platform === 'win32' ? statSync(path).mode & 0o777 : 0o600)
  })

  it('gives nothing to a tab that is at another address, or in another session', () => {
    recorded()
    expect(relaunch().take({ id: 't', url: A }, where.session)).toBeUndefined()
    expect(relaunch().take(tab, 'container:shop')).toBeUndefined()
  })

  it('keeps the list of a tab that was not opened during a run', () => {
    recorded()
    const idle = relaunch()
    idle.prune(new Set(['t']), () => true)
    idle.flush()
    expect(urlsOf(relaunch().take(tab, where.session))).toEqual([A, B, C])
  })

  it('writes a few seconds after a change, without waiting for the quit', () => {
    vi.useFakeTimers()
    new TabHistoryStore(path).record(tab, where, read([A, C]))
    expect(readdirSync(dir)).toEqual([])
    vi.advanceTimersByTime(TAB_HISTORY_SAVE_DELAY_MS)
    expect(written()).toContain(A)
  })

  it('loses the list with its tab, with a profile that keeps no history, and when the page ends for good', () => {
    for (const end of [(s: TabHistoryStore) => s.prune(new Set(), () => true), (s: TabHistoryStore) => s.prune(new Set(['t']), () => false), (s: TabHistoryStore) => s.drop('t')]) {
      const store = recorded()
      end(store)
      store.flush()
      expect(written()).not.toContain(A)
    }
  })

  it('has a ceiling', () => {
    const store = new TabHistoryStore(path)
    for (let n = 0; n <= TAB_HISTORY_MAX; n++) store.record({ ...tab, id: `t${n}` }, where, read([A, C]))
    store.flush()
    expect(Object.keys((JSON.parse(written()) as { tabs: object }).tabs)).toHaveLength(TAB_HISTORY_MAX)
    const next = relaunch()
    expect(next.take({ ...tab, id: 't0' }, where.session)).toBeUndefined()
    expect(next.take({ ...tab, id: `t${TAB_HISTORY_MAX}` }, where.session)).toBeDefined()
  })

  it('logs a page that cannot be read and keeps what it had', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const store = recorded()
    store.record(tab, where, () => {
      throw new Error('page gone')
    })
    store.flush()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('tab t'), 'page gone')
    expect(written()).toContain(A)
  })

  it('logs a file it cannot read and writes over it, leaving no copy of it aside', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    writeFileSync(path, `{ "tabs": { "t": "${A}`)
    const store = new TabHistoryStore(path)
    expect(store.take(tab, where.session)).toBeUndefined()
    store.flush()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('cannot be read'), expect.any(String))
    expect(readdirSync(dir)).toEqual(['tab-history.json'])
    expect(written()).not.toContain(A)
  })

  it('takes nothing but web pages from a file', () => {
    const history = { entries: [page('file:///etc/hosts'), page(C)], index: 1 }
    writeFileSync(path, JSON.stringify({ version: 1, tabs: { t: { ...where, url: C, history } } }))
    expect(relaunch().take(tab, where.session)).toBeUndefined()
  })

  it('logs a write that fails, and tries again at the next flush', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const lost = join(dir, 'missing', 'tab-history.json')
    const store = new TabHistoryStore(lost)
    store.record(tab, where, read([A, C]))
    store.flush()
    store.flush()
    expect(error).toHaveBeenCalledTimes(2)
    expect(error).toHaveBeenCalledWith(expect.stringContaining(lost), expect.anything())
  })
})

describe('forgetting history', () => {
  it('writes at once, and a later reading of the live page does not bring the pages back', () => {
    const store = recorded()
    store.forgetPages({ profileId: 'default' })
    expect(written()).not.toContain('example')
    // The engine still lists them; the tab then goes on to two other pages.
    const [d, e] = ['https://d.example/', 'https://e.example/']
    store.record({ id: 't', url: e! }, where, read([A, B, C, d!, e!]))
    store.flush()
    expect(urlsOf(relaunch().take({ id: 't', url: e! }, where.session))).toEqual([d, e])
  })

  it('takes the pages of one site only, and leaves the other profiles', () => {
    const store = recorded()
    store.forgetPages({ profileId: 'work' })
    store.forgetPages({ profileId: 'default', site: { host: 'a.example', subdomains: false } })
    expect(written()).not.toContain(A)
    expect(urlsOf(relaunch().take(tab, where.session))).toEqual([B, C])
  })

  it('takes the addresses of a span, from the file too before anything was read from it', () => {
    recorded()
    relaunch().forgetUrls('default', [B])
    expect(urlsOf(relaunch().take(tab, where.session))).toEqual([A, C])
  })

  it('records again an address that is visited again', () => {
    const store = recorded()
    store.forgetUrls('default', [A])
    store.record({ id: 't', url: A }, where, read([A, B, C], 0))
    // Then forward again: the address visited again stays in the list.
    store.record(tab, where, read([A, B, C]))
    store.flush()
    expect(urlsOf(relaunch().take(tab, where.session))).toEqual([A, B, C])
  })
})

describe('forgetting history reaches what the live page lists beyond the file', () => {
  const many = Array.from({ length: 30 }, (_, n) => `https://p${n}.example/`)
  const last = { id: 't', url: many[29]! }

  it('does not write back the oldest pages of a list longer than the file keeps', () => {
    const store = new TabHistoryStore(path)
    store.record(last, where, read(many))
    store.forgetPages({ profileId: 'default' })
    store.record(last, where, read(many))
    const next = 'https://next.example/'
    store.record({ id: 't', url: next }, where, read([...many, next]))
    store.flush()
    // The page on screen at the erasure is visited again by staying on it; none of the others comes back.
    expect(written().match(/p\d+\.example/g)?.filter((host) => host !== 'p29.example')).toEqual([])
  })

  it('does the same for a span of addresses, and for a tab that had no list written', () => {
    const early = { id: 't', url: many[2]! }
    const store = new TabHistoryStore(path)
    store.record(early, where, read(many, 2))
    store.forgetUrls('default', [many[0]!])
    // A page outside the web: nothing is written, the live page still lists the others.
    store.record({ id: 't', url: 'about:blank' }, where, read([...many, 'about:blank']))
    store.forgetPages({ profileId: 'default', site: { host: 'p1.example', subdomains: false } })
    store.record(early, where, read(many, 2))
    store.flush()
    expect(written()).toContain(many[3]!)
    expect(written()).not.toContain(many[0]!)
    expect(written()).not.toContain(many[1]!)
  })

  it('writes an address again when its erasure was undone', () => {
    const store = recorded()
    store.forgetUrls('default', [A])
    store.recallUrl('default', A)
    store.record(tab, where, read([A, B, C]))
    store.flush()
    expect(urlsOf(relaunch().take(tab, where.session))).toEqual([A, B, C])
  })
})
