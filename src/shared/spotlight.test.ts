import { describe, expect, it } from 'vitest'
import { defaultSettings, type Settings, type SidebarState, type TabItem } from './model'
import { createInitialState } from './sidebar-state'
import { profilesSharedWithLocked, spotlightDiff, spotlightEntries, spotlightStateIds, spotlightTitle, SPOTLIGHT_HISTORY_MAX, type SpotlightHistory } from './spotlight'

let ids = 0
const base = createInitialState({ newId: () => `id-${++ids}`, now: 0 })
const perso = base.spaces[0]!
const secret = { ...perso, id: 'secret', name: 'Secret', profileId: 'work' }

const tab = (id: string, extra: Partial<TabItem> = {}): TabItem => ({ id, spaceId: perso.id, url: `https://${id}.example/page?token=abc123`, title: `Title ${id}`, pinned: false, createdAt: 0, lastActiveAt: 0, ...extra })

const state = (settings: Partial<Settings> = {}, extra: Partial<SidebarState> = {}): SidebarState => ({
  ...base,
  spaces: [perso, secret],
  settings: { ...defaultSettings(), spotlightIndex: true, bookmarkManager: true, ...settings },
  ...extra
})

const bookmark = { id: 'b1', url: 'https://kept.example/a', title: 'Kept page', tags: [], addedAt: 1 }
const page = (url: string, lastVisitAt = 1) => ({ url, title: `Seen ${url}`, visitCount: 1, lastVisitAt })
const history: SpotlightHistory[] = [{ profileId: 'default', pages: [page('https://seen.example/x')] }]
const ids_ = (s: SidebarState, h: SpotlightHistory[] = history): string[] => spotlightEntries(s, h).map((e) => e.id)

describe('what is indexed', () => {
  it('is off until the person turns it on', () => {
    expect(defaultSettings().spotlightIndex).toBe(false)
    expect(defaultSettings().spotlightHistory).toBe(false)
    expect(ids_(state({ spotlightIndex: false, spotlightHistory: true }, { tabs: [tab('a')], bookmarks: [bookmark] }))).toEqual([])
  })

  it('holds the tabs and the bookmarks, with a title and the name of the site, never the address', () => {
    const entries = spotlightEntries(state({}, { tabs: [tab('a')], bookmarks: [bookmark] }))
    expect(entries.map(({ id, title, host }) => ({ id, title, host }))).toEqual([
      { id: 'tab:a', title: 'Title a', host: 'a.example' },
      { id: 'bookmark:b1', title: 'Kept page', host: 'kept.example' }
    ])
  })

  it('never holds a private tab', () => {
    expect(ids_(state({}, { tabs: [tab('a'), tab('hidden', { private: true })] }))).toEqual(['tab:a'])
  })

  it('never holds a tab opened from a favourite of the sidebar', () => {
    const tabs = [tab('a'), tab('fav', { favoriteId: 'f1' })]
    expect(ids_(state({}, { tabs }))).toEqual(['tab:a'])
    expect([...spotlightStateIds(state({}, { tabs }))]).toEqual(['tab:a'])
  })

  it('never holds a tab of a space set to be locked, unlocked or not', () => {
    const tabs = [tab('a'), tab('s', { spaceId: 'secret' })]
    expect(ids_(state({ lockEnabled: true, lockedSpaces: ['secret'] }, { tabs }))).toEqual(['tab:a'])
    expect(ids_(state({ lockEnabled: false, lockedSpaces: ['secret'] }, { tabs }))).toEqual(['tab:a', 'tab:s'])
  })

  it('holds nothing at all while the application is set to be locked', () => {
    const full = { tabs: [tab('a')], bookmarks: [bookmark] }
    expect(ids_(state({ lockEnabled: true, lockApp: true, spotlightHistory: true }, full))).toEqual([])
  })

  it('leaves out pages that are not of the web, and bookmarks while the library is off', () => {
    expect(ids_(state({}, { tabs: [tab('f', { url: 'file:///Users/x/secret.pdf' }), tab('i', { url: 'lucium://settings' })] }))).toEqual([])
    expect(ids_(state({ bookmarkManager: false }, { bookmarks: [bookmark] }))).toEqual([])
  })

  it('holds the history only on its own switch, without what is already listed, the private profile or more than the limit', () => {
    expect(ids_(state())).toEqual([])
    const found = spotlightEntries(state({ spotlightHistory: true }), history)
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ host: 'seen.example', target: { kind: 'history', url: 'https://seen.example/x', profileId: 'default' } })
    expect(found[0]!.id).toMatch(/^history:[0-9a-f]{16}$/)

    const twice: SpotlightHistory[] = [{ profileId: 'default', pages: [page(bookmark.url)] }, { profileId: 'private', pages: [page('https://p.example/')] }]
    expect(ids_(state({ spotlightHistory: true }, { bookmarks: [bookmark] }), twice)).toEqual(['bookmark:b1'])

    const many = [{ profileId: 'default', pages: Array.from({ length: SPOTLIGHT_HISTORY_MAX + 5 }, (_, i) => page(`https://m.example/${i}`, i)) }]
    const taken = spotlightEntries(state({ spotlightHistory: true }), many)
    expect(taken).toHaveLength(SPOTLIGHT_HISTORY_MAX)
    expect(taken[0]!.target).toMatchObject({ url: `https://m.example/${SPOTLIGHT_HISTORY_MAX + 4}` })
  })

  it('names the profiles that share their history with a locked space', () => {
    expect([...profilesSharedWithLocked(state({ lockEnabled: true, lockedSpaces: ['secret'] }))]).toEqual(['work'])
    expect([...profilesSharedWithLocked(state())]).toEqual([])
  })
})

describe('the title', () => {
  const url = 'https://www.bank.example/reset/8f3a?token=abc'

  it('is the name of the site when the page has none but its address', () => {
    for (const title of ['', url, 'https://other.example/x?token=abc', 'www.bank.example/reset/8f3a', 'bank.example?x', 'Reset /reset/8f3a?token=abc']) {
      expect(spotlightTitle(title, url)).toBe('bank.example')
    }
    expect(spotlightTitle('My bank', url)).toBe('My bank')
  })

  it('is one line, and bounded', () => {
    expect(spotlightTitle('a\nb\u202ec', url)).toBe('a b c')
    expect(spotlightTitle('x'.repeat(500), url)).toHaveLength(200)
  })
})

describe('what changes in the index', () => {
  it('writes what is new or renamed and takes out what is gone', () => {
    const first = spotlightDiff(new Map(), spotlightEntries(state({}, { tabs: [tab('a'), tab('b')] })))
    expect(first.put.map((i) => i.id)).toEqual(['tab:a', 'tab:b'])
    expect(Object.keys(first.put[0]!)).toEqual(['id', 'title', 'host'])
    const second = spotlightDiff(first.written, spotlightEntries(state({}, { tabs: [tab('a', { title: 'Renamed' })] })))
    expect(second.put).toEqual([{ id: 'tab:a', title: 'Renamed', host: 'a.example' }])
    expect(second.remove).toEqual(['tab:b'])
  })
})
