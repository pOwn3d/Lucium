import { describe, expect, it } from 'vitest'
import { rankCandidates, scopeSiteFor, siteHomeFor, siteSearchFor } from './command-bar'
import { DEFAULT_SITE_SEARCHES } from './model'
import { createInitialState, parseSavedState, persistableState, reduce, type Ctx } from './sidebar'
import { restoreDefaultSiteSearches, siteSearchProblem, siteSearchProblemText, SITE_SEARCHES_MAX } from './site-search'

let id = 0
const ctx: Ctx = { now: 1, newId: () => `id${++id}` }

const netflix = { keyword: 'net', name: 'Netflix', url: 'https://www.netflix.com/search?q=%s' }
const comma = { ...netflix, keyword: ',net' }

/** The state after the Settings sent the list over IPC (`settings/update`), saved and read back. */
function saved(siteSearches: (typeof netflix)[]) {
  const state = reduce(createInitialState(ctx), { type: 'settings/update', patch: { siteSearches } }, ctx)
  return parseSavedState(JSON.stringify(persistableState(state)))
}

describe('several keywords for one site', () => {
  it('accepts a second keyword, with a comma in front, for the same address', () => {
    expect(siteSearchProblem(comma, [netflix])).toBeNull()
    expect(siteSearchProblem({ ...netflix, keyword: ',abcdefghijkl' }, [])).toBeNull()
  })

  it('refuses an empty, too long or spaced keyword, and a comma anywhere but once in front', () => {
    for (const keyword of ['', ',', ',,net', 'net,', 'n,et', 'abcdefghijklm', ',abcdefghijklm', ', net', 'ne t', ' net']) {
      expect(siteSearchProblem({ ...netflix, keyword }, []), JSON.stringify(keyword)).toBe('keyword')
    }
  })

  it('still refuses a keyword another site has', () => {
    const other = { keyword: ',net', name: 'Other', url: 'https://other.example' }
    expect(siteSearchProblem(comma, [other])).toBe('taken')
    expect(siteSearchProblem({ ...comma, keyword: ',NET' }, [other])).toBe('taken')
  })

  it('keeps both through the update and a save and load', () => {
    expect(saved([netflix, comma]).settings.siteSearches).toEqual([netflix, comma])
  })

  it('reads an existing list, gm and maps included, exactly as it was', () => {
    const own = [...DEFAULT_SITE_SEARCHES]
    expect(own.map((s) => s.keyword)).toEqual(expect.arrayContaining(['gm', 'maps']))
    expect(saved(own).settings.siteSearches).toEqual(own)
  })

  it('opens the site from the bar with either keyword', () => {
    const state = saved([netflix, comma])
    for (const keyword of ['net', ',net']) {
      expect(siteHomeFor(keyword, state), keyword).toEqual({ name: 'Netflix', url: 'https://www.netflix.com/' })
      expect(siteSearchFor(`${keyword} dark`, state), keyword).toEqual({ name: 'Netflix', url: 'https://www.netflix.com/search?q=dark' })
      expect(scopeSiteFor(keyword, state)?.keyword).toBe(keyword)
      expect(rankCandidates(keyword, state)[0], keyword).toMatchObject({ kind: 'open', url: 'https://www.netflix.com/' })
    }
  })
})

describe('a full list', () => {
  const list = (length: number) => Array.from({ length }, (_, i) => ({ keyword: `k${i}`, name: 'Netflix', url: netflix.url }))

  it('holds 200 entries through the update and a save and load', () => {
    expect(SITE_SEARCHES_MAX).toBe(200)
    expect(siteSearchProblem(comma, list(199))).toBeNull()
    expect(saved([...list(199), comma]).settings.siteSearches).toHaveLength(200)
  })

  it('refuses one more, and says so', () => {
    expect(siteSearchProblem(comma, list(200))).toBe('full')
    expect(siteSearchProblemText('full')).toContain('200')
  })

  it('restores only the defaults that fit', () => {
    const one = restoreDefaultSiteSearches(list(199))
    expect(one.list).toHaveLength(200)
    expect(one.added).toBe(1)
    expect(restoreDefaultSiteSearches(list(200))).toMatchObject({ added: 0 })
  })
})
