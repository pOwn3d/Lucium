import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings, type HistoryEntry, type Settings, type SidebarState, type TabItem } from '@shared/model'
import { createInitialState } from '@shared/sidebar-state'
import { HistoryStore } from '../history'
import { openSpotlightTarget, SpotlightClicks, SpotlightService, SPOTLIGHT_ACTIVITY, SPOTLIGHT_IDENTIFIER_KEY, SPOTLIGHT_RETRY_MS, SPOTLIGHT_SETTLE_MS, type SpotlightAddon } from './spotlight'

const base = createInitialState({ newId: () => 'space-1', now: 0 })
const tab = (id: string, extra: Partial<TabItem> = {}): TabItem => ({ id, spaceId: 'space-1', url: `https://${id}.example/`, title: id, pinned: false, createdAt: 0, lastActiveAt: 0, ...extra })

let dir: string
let state: SidebarState
let listeners: Set<() => void>
let calls: string[]
let index: Set<string>
let failClear: boolean
let failRemove: boolean
/** The next call of this operation fails, then the addon answers again. */
let failOnce: 'clear' | 'remove' | null
const once = (operation: 'clear' | 'remove') => {
  if (failOnce !== operation) return
  failOnce = null
  throw new Error('CSIndexErrorDomain -1003')
}
const report = vi.fn()
const indexable = vi.fn((profileId: string, _locked: ReadonlySet<string>, _taggedOnly: boolean, _limit: number): HistoryEntry[] => [{ url: `https://${profileId}.seen.example/`, title: profileId, visitCount: 1, lastVisitAt: 1 }])

const addon: SpotlightAddon = {
  available: () => true,
  put: async (_domain, json) => {
    for (const item of JSON.parse(json) as Array<{ id: string }>) index.add(item.id)
    calls.push('put')
  },
  remove: async (json) => {
    once('remove')
    if (failRemove) throw new Error('CSIndexErrorDomain -1001')
    for (const id of JSON.parse(json) as string[]) index.delete(id)
    calls.push('remove')
  },
  clear: async () => {
    once('clear')
    if (failClear) throw new Error('CSIndexErrorDomain -1000')
    index.clear()
    calls.push('clear')
  }
}

const service = (available: SpotlightAddon | null = addon) =>
  new SpotlightService({
    addon: () => available,
    domain: 'lucium.test',
    marker: join(dir, 'spotlight'),
    state: () => state,
    subscribe: (listener) => (listeners.add(listener), () => listeners.delete(listener)),
    history: { profiles: () => ['default', 'work'], indexable },
    report
  })

const set = (settings: Partial<Settings>, tabs?: TabItem[]) => {
  state = { ...state, settings: { ...state.settings, ...settings }, ...(tabs ? { tabs } : {}) }
  for (const listener of listeners) listener()
}
const settle = async (s: SpotlightService) => {
  await vi.advanceTimersByTimeAsync(SPOTLIGHT_SETTLE_MS)
  await s.idle()
}

beforeEach(() => {
  vi.useFakeTimers()
  dir = mkdtempSync(join(tmpdir(), 'lucium-spotlight-'))
  state = { ...base, settings: { ...defaultSettings(), spotlightIndex: true }, tabs: [tab('a'), tab('b')] }
  listeners = new Set()
  calls = []
  index = new Set()
  failClear = false
  failRemove = false
  failOnce = null
  report.mockReset()
  indexable.mockClear()
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(dir, { recursive: true, force: true })
})

describe('the index of Spotlight', () => {
  it('is emptied, then written with what may be found', async () => {
    const s = service()
    s.start()
    await s.idle()
    expect(calls).toEqual(['clear', 'put'])
    expect([...index]).toEqual(['tab:a', 'tab:b'])
    expect(existsSync(join(dir, 'spotlight'))).toBe(true)
  })

  it('follows a tab that closes and a space that is locked', async () => {
    const s = service()
    s.start()
    await s.idle()
    set({}, [tab('a')])
    await settle(s)
    expect([...index]).toEqual(['tab:a'])
    set({ lockEnabled: true, lockedSpaces: ['space-1'] })
    await settle(s)
    expect([...index]).toEqual([])
  })

  it('is emptied when the switch is turned off, and no late write fills it again', async () => {
    const s = service()
    const stop = s.start()
    await s.idle()
    set({}, [tab('c')])
    set({ spotlightIndex: false })
    stop()
    await settle(s)
    expect([...index]).toEqual([])
    expect(existsSync(join(dir, 'spotlight'))).toBe(false)
    expect(listeners.size).toBe(0)
  })

  it('stays at the quit, the switch being on', async () => {
    const s = service()
    const stop = s.start()
    await s.idle()
    stop()
    await s.idle()
    expect([...index]).toEqual(['tab:a', 'tab:b'])
  })

  it('says that an erasure failed, and takes it up at the next launch', async () => {
    const s = service()
    const stop = s.start()
    await s.idle()
    failClear = true
    set({ spotlightIndex: false })
    stop()
    await s.idle()
    expect(report).toHaveBeenCalledWith('failed', expect.any(Error))
    expect(existsSync(join(dir, 'spotlight'))).toBe(true)
    failClear = false
    const next = service()
    next.recover()
    await next.idle()
    expect([...index]).toEqual([])
    expect(existsSync(join(dir, 'spotlight'))).toBe(false)
  })

  it('touches nothing at launch while the switch is off and nothing was written', async () => {
    state = { ...state, settings: { ...state.settings, spotlightIndex: false } }
    const s = service()
    s.recover()
    await s.idle()
    expect(calls).toEqual([])
    writeFileSync(join(dir, 'spotlight'), '1')
    s.recover()
    await s.idle()
    expect(calls).toEqual(['clear'])
  })

  it('writes again from nothing when history was erased', async () => {
    const s = service()
    s.start()
    await s.idle()
    calls = []
    s.reset()
    await s.idle()
    expect(calls).toEqual(['clear', 'put'])
  })

  it('says it is unavailable rather than doing nothing silently', () => {
    service(null).start()
    expect(report).toHaveBeenCalledWith('unavailable')
  })

  it('reads the history only on its switch, telling it what a locked space keeps', async () => {
    const s = service()
    s.start()
    await s.idle()
    expect(indexable).not.toHaveBeenCalled()
    const space = state.spaces[0]!
    state = { ...state, spaces: [space, { ...space, id: 'secret', profileId: 'work' }] }
    set({ spotlightHistory: true, lockEnabled: true, lockedSpaces: ['secret'] })
    await settle(s)
    expect(indexable.mock.calls.map(([profile, locked, taggedOnly]) => [profile, [...locked], taggedOnly])).toEqual([['default', ['secret'], false], ['work', ['secret'], true]])
    expect([...index].filter((id) => id.startsWith('history:'))).toHaveLength(2)
  })

  it('opens only what may still be found', async () => {
    const s = service()
    s.start()
    await s.idle()
    expect(s.find('tab:a')).toEqual({ kind: 'tab', tabId: 'a' })
    set({ lockEnabled: true, lockedSpaces: ['space-1'] })
    expect(s.find('tab:a')).toBeNull()
    expect(s.find(42)).toBeNull()
  })
})

describe('what was taken away from Lucium leaves the index at once', () => {
  const started = async (settings: Partial<Settings> = {}) => {
    state = { ...state, settings: { ...state.settings, ...settings } }
    const s = service()
    const stop = s.start()
    await s.idle()
    return { s, stop }
  }

  it('takes out a closed tab without waiting for the changes to settle', async () => {
    const { s } = await started()
    set({}, [tab('a')])
    await s.idle()
    expect([...index]).toEqual(['tab:a'])
  })

  it('takes out the titles of a space the moment it is set to be locked', async () => {
    const { s } = await started()
    set({ lockEnabled: true, lockedSpaces: ['space-1'] })
    await s.idle()
    expect([...index]).toEqual([])
  })

  it('takes out the history the moment its switch is turned off', async () => {
    const { s } = await started({ spotlightHistory: true })
    set({ spotlightHistory: false })
    await s.idle()
    expect([...index]).toEqual(['tab:a', 'tab:b'])
  })

  it('takes out erased pages at once', async () => {
    const { s } = await started({ spotlightHistory: true })
    indexable.mockImplementationOnce(() => []).mockImplementationOnce(() => [])
    s.withdraw()
    await s.idle()
    expect([...index]).toEqual(['tab:a', 'tab:b'])
  })

  it('writes what still waits when it stops at the quit', async () => {
    const { s, stop } = await started()
    // An added tab only: nothing is taken away, so the write waits for the changes to settle.
    set({}, [tab('a'), tab('b'), tab('c')])
    stop()
    await s.idle()
    expect([...index]).toEqual(['tab:a', 'tab:b', 'tab:c'])
  })

  it('has nothing to hold the quit for when the index is up to date, and writes before it is over otherwise', async () => {
    const { s } = await started()
    expect(s.pending()).toBe(false)
    set({}, [tab('a'), tab('b'), tab('c')])
    expect(s.pending()).toBe(true)
    await s.drain(1000)
    expect([...index]).toEqual(['tab:a', 'tab:b', 'tab:c'])
    expect(s.pending()).toBe(false)
  })

  it('holds the quit for an erasure still under way', async () => {
    const { s, stop } = await started()
    set({ spotlightIndex: false })
    stop()
    expect(s.pending()).toBe(true)
    await s.drain(1000)
    expect([...index]).toEqual([])
  })

  it('does not hold the quit past its limit when the system never answers', async () => {
    const s = service({ ...addon, clear: () => new Promise<void>(() => {}) })
    s.start()
    const done = vi.fn()
    void s.drain(1000).then(done)
    await vi.advanceTimersByTimeAsync(999)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toHaveBeenCalled()
  })

  it('empties the index before writing again after a removal that failed', async () => {
    const { s } = await started()
    failRemove = true
    set({}, [tab('a')])
    await s.idle()
    expect(report).toHaveBeenCalledWith('failed', expect.any(Error))
    expect(s.pending()).toBe(true)
    failRemove = false
    calls = []
    await s.drain(1000)
    expect(calls).toEqual(['clear', 'put'])
    expect([...index]).toEqual(['tab:a'])
  })

  it('empties the index before writing again after an erasure that failed', async () => {
    const { s } = await started()
    failClear = true
    state = { ...state, tabs: [tab('z')] }
    s.reset()
    await s.idle()
    failClear = false
    set({})
    await settle(s)
    expect([...index]).toEqual(['tab:z'])
  })

  /** As in the application: the gate of the feature hears the switch first and stops the service, which is then told nothing. */
  const switchOff = (stop: () => void) => {
    state = { ...state, settings: { ...state.settings, spotlightIndex: false } }
    stop()
  }

  it('takes up at the quit an erasure that failed when the switch was turned off', async () => {
    const { s, stop } = await started()
    failOnce = 'clear'
    switchOff(stop)
    expect(s.pending()).toBe(true)
    await s.drain(1000)
    expect([...index]).toEqual([])
    expect(existsSync(join(dir, 'spotlight'))).toBe(false)
    expect(s.pending()).toBe(false)
  })

  it('takes up at the quit a removal that failed while the quit waits for it', async () => {
    const { s } = await started()
    failOnce = 'remove'
    set({}, [tab('a')])
    await s.drain(1000)
    expect([...index]).toEqual(['tab:a'])
  })

  it('tries a failed erasure again shortly after, once', async () => {
    const { s, stop } = await started()
    failOnce = 'clear'
    switchOff(stop)
    await s.idle()
    expect([...index]).toEqual(['tab:a', 'tab:b'])
    await vi.advanceTimersByTimeAsync(SPOTLIGHT_RETRY_MS)
    await s.idle()
    expect([...index]).toEqual([])
    expect(existsSync(join(dir, 'spotlight'))).toBe(false)
  })

  it('does not try an erasure that keeps failing for ever', async () => {
    const { s, stop } = await started()
    failClear = true
    switchOff(stop)
    await vi.advanceTimersByTimeAsync(SPOTLIGHT_RETRY_MS * 5)
    await s.idle()
    expect(report).toHaveBeenCalledTimes(2)
  })
})

describe('a result whose tab the launch archived', () => {
  const archived = (extra: Record<string, unknown> = {}) => ({ id: 'old', spaceId: 'space-1', url: 'https://old.example/', title: 'old', archivedAt: 1, source: 'auto' as const, ...extra })
  const found = (entry: ReturnType<typeof archived>, settings: Partial<Settings> = {}) => {
    state = { ...state, archive: [entry], settings: { ...defaultSettings(), spotlightIndex: true, ...settings } }
    return service().find('tab:old')
  }

  it('brings the tab back from the archive', () => {
    expect(found(archived())).toEqual({ kind: 'archived', id: 'old' })
    const dispatch = vi.fn()
    openSpotlightTarget({ kind: 'archived', id: 'old' }, { state: () => state, dispatch, focusMain: vi.fn() })
    expect(dispatch.mock.calls).toEqual([[{ type: 'archive/restore', id: 'old' }]])
  })

  it('brings back nothing that may not be found', () => {
    expect(found(archived({ source: 'manual' }))).toBeNull()
    expect(found(archived({ spaceId: 'gone' }))).toBeNull()
    expect(found(archived(), { lockEnabled: true, lockedSpaces: ['space-1'] })).toBeNull()
    expect(found(archived(), { lockEnabled: true, lockApp: true })).toBeNull()
    expect(found(archived(), { spotlightIndex: false })).toBeNull()
  })
})

describe('the pages of the history that may leave for the index', () => {
  it('leaves out what a locked space visited, even beside another, and untagged pages of a shared profile', () => {
    const history = new HistoryStore(join(dir, 'history.json'), { load: false })
    history.record('https://open.example/', 'open', 3, 'free')
    history.record('https://both.example/', 'both', 2, 'free')
    history.record('https://both.example/', 'both', 4, 'secret')
    history.record('https://old.example/', 'old', 1)
    const urls = (locked: string[], taggedOnly: boolean, limit = 10) => history.indexable(new Set(locked), taggedOnly, limit).map((e) => e.url)
    expect(urls(['secret'], true)).toEqual(['https://open.example/'])
    expect(urls(['secret'], false)).toEqual(['https://open.example/', 'https://old.example/'])
    expect(urls([], false, 1)).toEqual(['https://both.example/'])
  })
})

describe('a click on a result', () => {
  it('waits for the browser when it starts Lucium, and leaves other activities alone', () => {
    const clicks = new SpotlightClicks()
    const open = vi.fn()
    expect(clicks.heard('NSUserActivityTypeBrowsingWeb', {})).toBe(false)
    expect(clicks.heard(SPOTLIGHT_ACTIVITY, { [SPOTLIGHT_IDENTIFIER_KEY]: 'tab:a' })).toBe(true)
    expect(open).not.toHaveBeenCalled()
    clicks.connect(open)
    clicks.heard(SPOTLIGHT_ACTIVITY, { [SPOTLIGHT_IDENTIFIER_KEY]: 'tab:b' })
    expect(open.mock.calls).toEqual([['tab:a'], ['tab:b']])
  })

  it('selects a tab, opens a bookmark, and opens a page of the history in a space of its profile that is not locked', () => {
    const dispatch = vi.fn()
    const focusMain = vi.fn()
    const space = base.spaces[0]!
    state = { ...state, spaces: [space, { ...space, id: 'locked', profileId: 'work' }, { ...space, id: 'work', profileId: 'work' }] }
    state.settings = { ...state.settings, lockEnabled: true, lockedSpaces: ['locked'] }
    const deps = { state: () => state, dispatch, focusMain }
    openSpotlightTarget({ kind: 'tab', tabId: 'a' }, deps)
    openSpotlightTarget({ kind: 'bookmark', url: 'https://kept.example/' }, deps)
    openSpotlightTarget({ kind: 'history', url: 'https://seen.example/', profileId: 'work' }, deps)
    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([
      { type: 'tab/select', id: 'a' },
      { type: 'tab/open', url: 'https://kept.example/' },
      { type: 'tab/open', url: 'https://seen.example/', spaceId: 'work' }
    ])
    expect(focusMain).toHaveBeenCalledTimes(3)
  })

  it('never opens a bookmark in the space on screen when that one is set to be locked', () => {
    const dispatch = vi.fn()
    const space = base.spaces[0]!
    state = { ...state, spaces: [{ ...space, id: 'locked' }, space], activeSpaceId: 'locked' }
    state.settings = { ...state.settings, lockEnabled: true, lockedSpaces: ['locked'] }
    openSpotlightTarget({ kind: 'bookmark', url: 'https://kept.example/' }, { state: () => state, dispatch, focusMain: vi.fn() })
    expect(dispatch.mock.calls).toEqual([[{ type: 'tab/open', url: 'https://kept.example/', spaceId: 'space-1' }]])
  })
})
