// What Lucium remembers about reading: the estimated time and the progress of a « Lire plus tard » page, and the new items of a live folder.

import { describe, expect, it } from 'vitest'
import { interfaceMayDispatch } from './ipc-policy'
import { LIVE_ITEMS_MAX, afterLook, cleanLiveItems, unreadCount, type LiveFolder } from './live-folders'
import type { ReadLaterItem, SidebarState } from './model'
import { NO_PAGE_TOOLS } from './page-tools'
import { pageToolsFor } from './page-tools-for'
import { DEFAULT_READER_PREFS, readerMessage, readerPillScript } from './reader-pill'
import { parseToolMessage, toolMessageText } from './page-tools'
import { createInitialState, reduce, type Ctx } from './sidebar'
import { cleanReadLater } from './state-clean'

const ctx: Ctx = { now: 5_000, newId: () => 'new' }
const URL_A = 'https://a.example/article'
const item = (over: Partial<ReadLaterItem> = {}): ReadLaterItem => ({ id: 'a', url: URL_A, title: 'A', savedAt: 1, profileId: 'default', ...over })
const withList = (...readLater: ReadLaterItem[]): SidebarState => ({ ...createInitialState(ctx), readLater })

const canDispatchFromInterface = (action: unknown): boolean => interfaceMayDispatch(action, [])

describe('the estimated reading time of a saved page', () => {
  it('is kept on the entry and survives the state file', () => {
    const state = reduce(withList(item()), { type: 'readlater/measure', id: 'a', minutes: 6 }, ctx)
    expect(state.readLater[0]!.minutes).toBe(6)
    expect(cleanReadLater(state.readLater)[0]!.minutes).toBe(6)
  })

  it('is refused when it is not a plausible whole number of minutes, or for a page that left the list', () => {
    const before = withList(item())
    for (const minutes of [0, -1, 1.5, Number.NaN, 100_000]) expect(reduce(before, { type: 'readlater/measure', id: 'a', minutes }, ctx), String(minutes)).toBe(before)
    expect(reduce(before, { type: 'readlater/measure', id: 'gone', minutes: 3 }, ctx)).toBe(before)
    expect(cleanReadLater([{ ...item(), minutes: 'six', progress: 400 }])[0]).toEqual(item())
  })
})

describe('the progress of reading', () => {
  const at = (state: SidebarState, percent: number, profileId = 'default'): SidebarState => reduce(state, { type: 'readlater/progress', url: URL_A, profileId, percent }, ctx)

  it('keeps the furthest point reached, and survives the state file', () => {
    const state = at(at(withList(item()), 40), 10)
    expect(state.readLater[0]!.progress).toBe(40)
    expect(cleanReadLater(state.readLater)[0]!.progress).toBe(40)
  })

  it('marks the page read near its end', () => {
    expect(at(withList(item()), 96).readLater[0]).toMatchObject({ read: true, updatedAt: 5_000 })
  })

  it('does not touch another page, the entry of another profile, or a number that is no percentage', () => {
    const before = withList(item({ profileId: 'work' }))
    expect(at(before, 40)).toBe(before)
    const own = withList(item())
    expect(reduce(own, { type: 'readlater/progress', url: 'https://b.example/', profileId: 'default', percent: 40 }, ctx)).toBe(own)
    for (const percent of [0, 101, 12.5, Number.NaN]) expect(at(own, percent), String(percent)).toBe(own)
  })

  it('starts again when an extension says the page is unread', () => {
    const state = reduce(withList(item({ read: true, progress: 100 })), { type: 'readlater/update', id: 'a', read: false }, ctx)
    expect(state.readLater[0]!.read).toBeUndefined()
    expect(state.readLater[0]!.progress).toBeUndefined()
  })

  it('« Tout marquer comme lu » marks every page, and keeps them in the list', () => {
    const state = reduce(withList(item(), item({ id: 'b', url: 'https://b.example/', read: true })), { type: 'readlater/mark-all-read' }, ctx)
    expect(state.readLater.map((i) => i.read)).toEqual([true, true])
    expect(reduce(state, { type: 'readlater/mark-all-read' }, ctx)).toBe(state)
  })

  it('is written by the main process only: the interface may mark as read, not invent a measure', () => {
    expect(canDispatchFromInterface({ type: 'readlater/mark-all-read' })).toBe(true)
    expect(canDispatchFromInterface({ type: 'livefolder/read', id: 'f', url: URL_A })).toBe(true)
    expect(canDispatchFromInterface({ type: 'readlater/measure', id: 'a', minutes: 2 })).toBe(false)
    expect(canDispatchFromInterface({ type: 'readlater/progress', url: URL_A, profileId: 'default', percent: 2 })).toBe(false)
  })

  it('is followed by the page tool of the scroll, even with the scroll memory off, never in a private tab', () => {
    const settings = { ...createInitialState(ctx).settings, rememberScroll: false, videoPill: false }
    expect(pageToolsFor(settings, URL_A, false, true, false, true).scrollMemory).toBe(true)
    expect(pageToolsFor(settings, URL_A, false, false, true, true).scrollMemory).toBe(false)
    expect(pageToolsFor(settings, URL_A, false).scrollMemory).toBe(false)
    // With every tool off, a private tab or window carries nothing at all.
    expect(pageToolsFor(settings, URL_A, false, false, true, true)).toBe(NO_PAGE_TOOLS)
  })

  it('reads the share of the page a report gives, and refuses one that is out of bounds', () => {
    const nonce = 'n'.repeat(20)
    expect(parseToolMessage(toolMessageText(nonce, { tool: 'scrollpos', y: 300, share: 0.4 }), nonce)).toEqual({ tool: 'scrollpos', y: 300, share: 0.4 })
    expect(parseToolMessage(toolMessageText(nonce, { tool: 'scrollpos', y: 300, share: 2 }), nonce)).toBe('invalid')
  })
})

describe('the new items of a live folder', () => {
  const source = { kind: 'feed' as const, url: 'https://a.example/feed' }
  const one = { title: 'Un', url: 'https://a.example/1' }
  const two = { title: 'Deux', url: 'https://a.example/2' }

  it('are the ones the last look had not, until they are opened', () => {
    const first = afterLook({ source, items: [] }, [one], 1_000)
    expect(first.items[0]!.unread).toBe(true)
    const second = afterLook({ ...first, items: [one] }, [two, one], 2_000)
    expect(second.items.map((i) => i.unread === true)).toEqual([true, false])
    expect(unreadCount(second)).toBe(1)
  })

  it('stay new from one look to the next, survive the state file, and an old file has none', () => {
    const first = afterLook({ source, items: [] }, [one], 1_000)
    expect(afterLook(first, [one], 2_000).items[0]!.unread).toBe(true)
    expect(cleanLiveItems(first.items)[0]!.unread).toBe(true)
    // A folder from before: looked at, no mark. Nothing turns new by itself.
    expect(unreadCount(afterLook({ source, items: [one], checkedAt: 1 }, [one], 2_000))).toBe(0)
    expect(cleanLiveItems(Array.from({ length: 40 }, (_, i) => ({ ...one, url: `https://a.example/${i}`, unread: true })))).toHaveLength(LIVE_ITEMS_MAX)
  })

  it('are marked read one at a time', () => {
    const live: LiveFolder = afterLook({ source, items: [] }, [one, two], 1_000)
    const base = createInitialState(ctx)
    const state = { ...base, settings: { ...base.settings, liveFolders: true }, folders: [{ id: 'f', spaceId: base.activeSpaceId, name: 'F', collapsed: false, live }] }
    const next = reduce(state, { type: 'livefolder/read', id: 'f', url: one.url }, ctx)
    expect(next.folders[0]!.live!.items.map((i) => i.unread === true)).toEqual([false, true])
    expect(reduce(next, { type: 'livefolder/read', id: 'f', url: one.url }, ctx)).toBe(next)
    expect(reduce(next, { type: 'livefolder/read', id: 'gone', url: two.url }, ctx)).toBe(next)
  })
})

describe('the progress in reader mode, which « Lire » opens', () => {
  const nonce = 'n'.repeat(24)

  it('is told by the reader, and nothing else in its title is believed', () => {
    expect(readerMessage(`${nonce}:read:0.42`, nonce)).toEqual({ kind: 'read', share: 0.42 })
    for (const body of ['read:2', 'read:-1', 'read:', 'read:x']) expect(readerMessage(`${nonce}:${body}`, nonce), body).toBeNull()
  })

  it('is sent by the script of the reader once the scrolling stops', () => {
    expect(readerPillScript(nonce, DEFAULT_READER_PREFS, '{percent}')).toContain("send('read:' + done)")
  })
})
