import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Action, type Ctx } from '@shared/sidebar'

vi.mock('electron', () => ({ app: { getPath: () => '/nonexistent/lucium-test', once: () => {}, on: () => {} }, BrowserWindow: { getFocusedWindow: () => null } }))
const lock = vi.hoisted(() => ({ app: false }))
vi.mock('../lock-service', () => ({ getLockService: () => (lock.app ? { isAppLocked: () => true, view: () => undefined } : null) }))

const { readingList, readingListChanges, searchQuery } = await import('./extension-small-apis')

function world() {
  let n = 0
  const ctx: Ctx = { now: 1000, newId: () => `id-${++n}` }
  let state = createInitialState(ctx)
  const browser = { dispatch: (action: Action) => void (state = reduce(state, action, ctx)) } as never
  const ask = (method: string, info: unknown, profileId = 'default') => readingList(browser, () => state, { extensionId: 'x', profileId, method, args: [info] } as never)
  return { ask, state: () => state, set: (next: typeof state) => void (state = next) }
}

describe('chrome.readingList on the read-later list', () => {
  it('adds, finds, changes and removes a page, with the errors of the platform', () => {
    const { ask, state } = world()
    ask('addEntry', { url: 'https://a.example', title: 'A', hasBeenRead: false })
    expect(() => ask('addEntry', { url: 'https://a.example/', title: 'A', hasBeenRead: false })).toThrow('Duplicate URL.')
    ask('updateEntry', { url: 'https://a.example/', hasBeenRead: true })
    expect(ask('query', { hasBeenRead: true })).toEqual([{ url: 'https://a.example/', title: 'A', hasBeenRead: true, creationTime: 1000, lastUpdateTime: 1000 }])
    expect(() => ask('updateEntry', { url: 'https://a.example/' })).toThrow('At least one of')
    ask('removeEntry', { url: 'https://a.example/' })
    expect(state().readLater).toEqual([])
    expect(() => ask('removeEntry', { url: 'https://a.example/' })).toThrow('URL not found.')
  })

  it('keeps a profile away from what another saved, and refuses everything while the application is locked', () => {
    const { ask, state, set } = world()
    set({ ...state(), spaces: [...state().spaces, { ...state().spaces[0]!, id: 'sp-work', profileId: 'work' }] })
    ask('addEntry', { url: 'https://secret.example/', title: 'S', hasBeenRead: false }, 'work')
    expect(ask('query', {})).toEqual([])
    expect(() => ask('removeEntry', { url: 'https://secret.example/' })).toThrow('URL not found.')
    lock.app = true
    expect(() => ask('query', {}, 'work')).toThrow('while Lucium is locked')
    lock.app = false
  })

  it('tells each profile what changed in what it sees', () => {
    const { ask, state } = world()
    const empty = state()
    ask('addEntry', { url: 'https://a.example/', title: 'A', hasBeenRead: false })
    const added = state()
    ask('updateEntry', { url: 'https://a.example/', title: 'B' })
    expect(readingListChanges(empty, added).map((c) => [c.profileId, c.event])).toEqual([['default', 'onEntryAdded']])
    expect(readingListChanges(added, state()).map((c) => c.event)).toEqual(['onEntryUpdated'])
    expect(readingListChanges(state(), empty).map((c) => c.event)).toEqual(['onEntryRemoved'])
  })
})

describe('chrome.search.query', () => {
  function windows(url = 'https://page.example/') {
    const done: string[] = []
    const window = {
      ownsPage: () => true,
      isTabLocked: () => false,
      activeTabFor: (profileId: string) => (profileId === 'default' ? { id: 'p1', url } : null),
      dispatch: (action: { type: string }) => done.push(action.type),
      openTabForExtension: vi.fn(async () => 'new'),
      openWindowForExtension: vi.fn(async () => 7),
      pageFor: () => ({ loadURL: (address: string) => done.push(address) }),
      windows: () => [window],
      browserOfWindow: () => window
    }
    const state = createInitialState({ now: 1, newId: () => Math.random().toString() })
    const run = (info: unknown, profileId = 'default') => searchQuery(window as never, state, () => 'p2', 1, { profileId, args: [info] } as never)
    return { window, done, run }
  }

  it('searches in the tab the person is on, or the one named, brought to the front', async () => {
    const { done, run } = windows()
    await run({ text: 'chats' })
    expect(done[0]).toBe('tab/select')
    expect(done[1]).toContain('chats')
    await run({ text: 'chiens', tabId: 4 })
    expect(done[3]).toContain('chiens')
  })

  it('opens a tab or a window of the profile of the extension, and refuses without one', async () => {
    const { window, run } = windows()
    await run({ text: 'a', disposition: 'NEW_TAB' })
    expect(window.openTabForExtension).toHaveBeenCalledWith(expect.stringContaining('a'), true, 'default')
    await run({ text: 'a', disposition: 'NEW_WINDOW' })
    expect(window.openWindowForExtension).toHaveBeenCalledWith(expect.any(String), 'default')
    await expect(run({ text: 'a' }, 'work')).rejects.toThrow('No active browser.')
  })
})
