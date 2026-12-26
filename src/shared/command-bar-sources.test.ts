import { describe, expect, it } from 'vitest'
import { inlineCompletion, rankCandidates } from './command-bar'
import { bookmarkCandidates } from './command-bar-sources'
import type { Bookmark, SiteSearch } from './model'
import { createInitialState, type Ctx } from './sidebar'

let n = 0
const ctx: Ctx = { now: 1000, newId: () => `id${++n}` }

const bookmark = (id: string, url: string, title: string, keyword?: string): Bookmark => ({ id, url, title, tags: [], addedAt: 1, ...(keyword ? { keyword } : {}) })

function stateWith(bookmarks: Bookmark[], siteSearches?: SiteSearch[]) {
  const base = createInitialState(ctx)
  return { ...base, bookmarks, settings: { ...base.settings, bookmarkManager: true, ...(siteSearches ? { siteSearches } : {}) } }
}

const repo = bookmark('a', 'https://code.example/me', 'Mon code', 'depot')
const named = bookmark('b', 'https://depot.example/', 'depot')

describe('a bookmark keyword typed in the command bar', () => {
  const state = stateWith([named, repo])
  const history = [{ url: 'https://depot.example/', title: 'depot', visitCount: 9, lastVisitAt: 1 }]

  it('leads the list when it is all that was typed, whatever its title, so that Enter opens it', () => {
    for (const typed of ['depot', ' DEPOT ']) expect(rankCandidates(typed, state, history)[0]).toMatchObject({ kind: 'bookmark', bookmarkId: 'a' })
  })

  it('is listed once, and first among the bookmarks alone', () => {
    expect(rankCandidates('depot', state).filter((c) => c.kind === 'bookmark' && c.bookmarkId === 'a')).toHaveLength(1)
    expect(bookmarkCandidates('depot', state, false).map((c) => c.id)).toEqual(['bookmark:a', 'bookmark:b'])
  })

  it('stays an ordinary search once something follows it', () => {
    const [first] = rankCandidates('depot lofi', state)
    expect(first).toMatchObject({ kind: 'open', search: true, label: 'depot lofi' })
  })

  it('completes no address over the keyword: the field shows what Enter opens', () => {
    expect(inlineCompletion('depot', rankCandidates('depot', state, history))).toBeNull()
  })

  it('opens nothing in a private window, nor with the library off', () => {
    expect(bookmarkCandidates('depot', state, true)).toEqual([])
    expect(rankCandidates('depot', state, [], [], [], { private: true }).some((c) => c.kind === 'bookmark')).toBe(false)
    expect(bookmarkCandidates('depot', { ...state, settings: { ...state.settings, bookmarkManager: false } }, false)).toEqual([])
  })

  it('leaves the line of a shortcut given the same word later', () => {
    const taken = stateWith([repo], [{ keyword: 'depot', name: 'Raccourci', url: 'https://short.example/' }])
    expect(rankCandidates('depot', taken)[0]).toMatchObject({ kind: 'open', id: 'open:site-home' })
  })
})
