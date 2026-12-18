// The timed write of the state does not hold the process: the text is made at once, written aside while the application goes
// on, and put in place only if nothing newer was written meanwhile. A flush (the quit, a restoration) stays synchronous and always wins.

import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { takePersistenceNotices } from './persistence-notices'
import { saveBeforeQuit } from './shell/system-quit'
import { StateStore, WindowView, loadState } from './store'
import { tempDir } from './temp-dir'

const SAVE_DELAY_MS = 300
const RETRY_DELAY_MS = 5000

/**
 * Waits for the write in flight to end (the timers are faked, the disk is not). It waits for the store to say so rather than for a time: a slow
 * runner once took longer than the 300 ms given to the disk, the next timer was advanced before it was armed, and the second write never came.
 */
const settle = (store: StateStore): Promise<void> =>
  new Promise((resolve, reject) => {
    const start = Date.now()
    const tick = (): void => {
      if (!(store as unknown as { writing: boolean }).writing) resolve()
      else if (Date.now() - start > 4000) reject(new Error('the write in flight did not end'))
      else void setImmediate(tick)
    }
    tick()
  })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  takePersistenceNotices()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  takePersistenceNotices()
})

const urlsOnDisk = (path: string): string[] => (JSON.parse(readFileSync(path, 'utf8')) as { tabs: Array<{ url: string }> }).tabs.map((tab) => tab.url)

describe('the timed write of the state', () => {
  it('leaves the process free while the disk takes the file, then puts the state on disk', async () => {
    const path = join(tempDir('lucium-store-async-'), 'state.json')
    const store = new StateStore(loadState(path), path)
    store.dispatch({ type: 'tab/open', url: 'https://a.fr/' })
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    // The timer's callback has run and nothing is in place yet: the write is in the file system's hands.
    expect(existsSync(path)).toBe(false)
    await settle(store)
    expect(urlsOnDisk(path)).toEqual(['https://a.fr/'])
    expect(existsSync(`${path}.tmp-async`)).toBe(false)
  })

  it('writes the changes that came in while a write was in flight', async () => {
    const path = join(tempDir('lucium-store-async-'), 'state.json')
    const store = new StateStore(loadState(path), path)
    store.dispatch({ type: 'tab/open', url: 'https://a.fr/' })
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    store.dispatch({ type: 'tab/open', url: 'https://b.fr/' })
    // The timer of the second change comes while the first write is still in flight: it waits for it.
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    await settle(store)
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    await settle(store)
    expect(urlsOnDisk(path).sort()).toEqual(['https://a.fr/', 'https://b.fr/'])
    expect(existsSync(`${path}.tmp-async`)).toBe(false)
  })

  it('does not replace what a flush wrote while it was in flight with an older text', async () => {
    const path = join(tempDir('lucium-store-async-'), 'state.json')
    const store = new StateStore(loadState(path), path)
    store.dispatch({ type: 'tab/open', url: 'https://a.fr/' })
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    // The quit comes while the timed write (a.fr only) is in flight: the flush writes both tabs, and the older text must not come back over it.
    store.dispatch({ type: 'tab/open', url: 'https://b.fr/' })
    expect(store.flush()).toBe(true)
    await settle(store)
    expect(urlsOnDisk(path).sort()).toEqual(['https://a.fr/', 'https://b.fr/'])
    expect(existsSync(`${path}.tmp-async`)).toBe(false)
    // Nothing is left to write: no other write is armed.
    vi.advanceTimersByTime(RETRY_DELAY_MS)
    expect(vi.getTimerCount()).toBe(0)
    await settle(store)
    expect(urlsOnDisk(path).sort()).toEqual(['https://a.fr/', 'https://b.fr/'])
  })

  it('does not throw when the disk refuses, tells the user once, leaves no temporary file, and tries again by itself', async () => {
    const folder = tempDir('lucium-store-async-')
    const parent = join(folder, 'pas-encore')
    const path = join(parent, 'state.json')
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = new StateStore(loadState(path), path)
    store.dispatch({ type: 'tab/open', url: 'https://a.fr/' })
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    await settle(store)
    expect(takePersistenceNotices()).toMatchObject([{ kind: 'save-failed', file: 'state.json', reason: expect.stringContaining('ENOENT') }])
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('cannot write'), expect.anything())
    expect(store.get().tabs.map((tab) => tab.url)).toEqual(['https://a.fr/'])
    // The folder comes back: the retry armed after the failure writes the state, and says the file can be written again.
    mkdirSync(parent)
    vi.advanceTimersByTime(RETRY_DELAY_MS)
    await settle(store)
    expect(urlsOnDisk(path)).toEqual(['https://a.fr/'])
    expect(readdirSync(parent)).toEqual(['state.json'])
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('can be written again'))
    expect(takePersistenceNotices()).toEqual([])
  })
})

describe('the other writes of the state', () => {
  it('a flush is synchronous: the file is in place when it answers', () => {
    const path = join(tempDir('lucium-store-sync-'), 'state.json')
    const store = new StateStore(loadState(path), path)
    store.dispatch({ type: 'tab/open', url: 'https://a.fr/' })
    expect(store.flush()).toBe(true)
    expect(urlsOnDisk(path)).toEqual(['https://a.fr/'])
  })

  it('the timed writes stay synchronous when asked to', () => {
    const path = join(tempDir('lucium-store-sync-'), 'state.json')
    const store = new StateStore(loadState(path), path, undefined, { asyncWrites: false })
    store.dispatch({ type: 'tab/open', url: 'https://a.fr/' })
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(urlsOnDisk(path)).toEqual(['https://a.fr/'])
  })
})

describe('un changement de titre ou d’icône seul', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }))

  const savedTabs = (path: string): Array<{ title: string; faviconUrl?: string }> => (JSON.parse(readFileSync(path, 'utf8')) as { tabs: Array<{ title: string; faviconUrl?: string }> }).tabs

  /** A store with one tab already on disk, its writes synchronous so that the file tells when the timer ran. */
  const saved = (): { path: string; store: StateStore; id: string } => {
    const path = join(tempDir('lucium-store-labels-'), 'state.json')
    const store = new StateStore(loadState(path), path, undefined, { asyncWrites: false })
    store.dispatch({ type: 'tab/open', url: 'https://a.fr/' })
    store.flush()
    return { path, store, id: store.get().tabs[0]!.id }
  }
  const retitle = (store: StateStore, id: string, title: string): void => store.dispatch({ type: 'tab/update', id, patch: { title } })

  it('n’écrit pas à 300 ms mais après 10 s de calme', () => {
    const { path, store, id } = saved()
    retitle(store, id, 'un')
    vi.advanceTimersByTime(9_999)
    expect(savedTabs(path)[0]!.title).not.toBe('un')
    vi.advanceTimersByTime(1)
    expect(savedTabs(path)[0]!.title).toBe('un')
  })

  it('écrit une icône seule après 10 s de calme', () => {
    const { path, store, id } = saved()
    store.dispatch({ type: 'tab/update', id, patch: { faviconUrl: 'https://a.fr/icone.png' } })
    vi.advanceTimersByTime(9_999)
    expect(savedTabs(path)[0]!.faviconUrl).toBeUndefined()
    vi.advanceTimersByTime(1)
    expect(savedTabs(path)[0]!.faviconUrl).toBe('https://a.fr/icone.png')
  })

  it('écrit au plus tard 15 s après le premier changement quand le titre ne cesse de changer', () => {
    const { path, store, id } = saved()
    for (let second = 0; second < 15; second++) {
      retitle(store, id, `titre ${second}`)
      vi.advanceTimersByTime(999)
      expect(savedTabs(path)[0]!.title).not.toContain('titre')
      vi.advanceTimersByTime(1)
    }
    expect(savedTabs(path)[0]!.title).toBe('titre 14')
  })

  it('reste lent quand le changement vient d’une fenêtre', () => {
    const { path, store, id } = saved()
    const window = new WindowView(store, { spaceId: store.get().activeSpaceId, tabs: store.get().activeTabBySpace, layout: {} as never }, new Set(), true)
    retitle(window, id, 'un')
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(savedTabs(path)[0]!.title).not.toBe('un')
  })

  it('un autre changement est toujours écrit à 300 ms', () => {
    const { path, store } = saved()
    store.dispatch({ type: 'tab/open', url: 'https://b.fr/' })
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(savedTabs(path)).toHaveLength(2)
  })

  it('une adresse qui change avec son titre est écrite à 300 ms', () => {
    const { path, store, id } = saved()
    store.dispatch({ type: 'tab/update', id, patch: { url: 'https://a.fr/page', title: 'un' } })
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(urlsOnDisk(path)).toEqual(['https://a.fr/page'])
  })

  it('un nom d’espace changé par replace, sans toucher aux onglets, est écrit à 300 ms', () => {
    const { path, store } = saved()
    const state = store.get()
    store.replace({ ...state, spaces: state.spaces.map((space) => ({ ...space, name: 'Travail' })) })
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect((JSON.parse(readFileSync(path, 'utf8')) as { spaces: Array<{ name: string }> }).spaces[0]!.name).toBe('Travail')
  })

  it('un titre puis un autre changement sont écrits à 300 ms, et un titre ensuite ne les retarde pas', () => {
    const { path, store, id } = saved()
    retitle(store, id, 'un')
    vi.advanceTimersByTime(1_000)
    store.dispatch({ type: 'tab/open', url: 'https://b.fr/' })
    retitle(store, id, 'deux')
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(savedTabs(path)).toHaveLength(2)
    expect(savedTabs(path)[0]!.title).toBe('deux')
  })

  it('écrit à 300 ms une navigation, qui change l’adresse avec le titre', () => {
    const { path, store, id } = saved()
    store.dispatch({ type: 'tab/update', id, patch: { url: 'https://b.fr/', title: 'un' } })
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(urlsOnDisk(path)).toEqual(['https://b.fr/'])
  })

  it('écrit à 300 ms un réglage changé depuis une fenêtre, sans action', () => {
    const { path, store } = saved()
    const window = new WindowView(store, { spaceId: store.get().activeSpaceId, tabs: store.get().activeTabBySpace, layout: {} as never }, new Set(), true)
    const hoverCards = !window.get().settings.hoverCards
    window.replace({ ...window.get(), settings: { ...window.get().settings, hoverCards } })
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect((JSON.parse(readFileSync(path, 'utf8')) as { settings: { hoverCards: boolean } }).settings.hoverCards).toBe(hoverCards)
  })

  it('après une écriture, un titre seul est de nouveau lent', () => {
    const { path, store, id } = saved()
    store.dispatch({ type: 'tab/open', url: 'https://b.fr/' })
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    retitle(store, id, 'un')
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(savedTabs(path)[0]!.title).not.toBe('un')
  })

  it('un titre encore en attente est écrit à la fermeture', () => {
    const { path, store, id } = saved()
    retitle(store, id, 'un')
    saveBeforeQuit({ store, history: { flush: () => {} }, pageIndex: { flush: () => {} }, engine: { flushDownloadResume: () => {}, flushStrictTransport: () => {} } })
    expect(savedTabs(path)[0]!.title).toBe('un')
  })
})
