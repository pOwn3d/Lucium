// What the search in the text of the pages keeps out, what it finds, and how its lines join the command bar.

// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { PAGE_INDEX_SCRIPT, cleanIndex, cleanSearchFilters, excludedFromIndex, indexableUrl, searchIndex, searchWords, withPage, type IndexedPage, type PageMatch } from './page-index'
import { PAGE_TEXT_ROWS, candidateGroup, withPageText } from './command-bar-groups'
import type { Candidate } from './command-bar-types'

const page = (url: string, text: string, at = 1, spaceId?: string): IndexedPage => ({ url, title: 'T', text: `${text} ${'lorem ipsum dolor sit amet '.repeat(3)}`, at, ...(spaceId ? { spaceId } : {}) })

describe('what never enters the index', () => {
  it('leaves out a page served without HTTPS, at the write and at the reading of a file', () => {
    expect(indexableUrl('http://a.example/')).toBe(false)
    expect(withPage([], page('http://a.example/', 'alpha'))).toEqual([])
    expect(cleanIndex([page('http://a.example/', 'alpha'), page('https://b.example/', 'beta')]).map((p) => p.url)).toEqual(['https://b.example/'])
  })

  it('leaves out the sites of the list (their subdomains with them) and the spaces turned off', () => {
    const rules = { hosts: ['bank.example'], spaces: ['work'] }
    expect(excludedFromIndex('https://bank.example/a', 'home', rules)).toBe(true)
    expect(excludedFromIndex('https://app.bank.example/a', undefined, rules)).toBe(true)
    expect(excludedFromIndex('https://other.example/a', 'work', rules)).toBe(true)
    expect(excludedFromIndex('https://other.example/a', 'home', rules)).toBe(false)
  })

  it('reads nothing of what is typed in a form or an editor', () => {
    const read = (body: string): unknown => {
      document.body.innerHTML = body
      return new Function(`return ${PAGE_INDEX_SCRIPT}`)()
    }
    for (const field of ['<textarea>secret</textarea>', '<select><option>secret</option></select>', '<div contenteditable>secret</div>', '<div role="textbox">secret</div>', '<div role="searchbox">secret</div>', '<div role="combobox">secret</div>', '<datalist><option>secret</option></datalist>']) {
      expect(read(`<p>read</p>${field}`), field).toBe('read')
    }
    expect(read('<p>read</p><input type="password">')).toBeNull()
    document.designMode = 'on'
    expect(read('<p>written by the person</p>')).toBeNull()
    document.designMode = 'off'
  })
})

describe('the search', () => {
  const pages = [page('https://a.example/', 'Rincez les lentilles corail puis ajoutez le cumin', 1), page('https://b.example/', 'Les phares de la côte bretonne', 2, 'locked')]

  it('ignores plurals, accents and the order of the words', () => {
    expect(searchWords('lentilles bus')).toEqual(['lentille', 'bus'])
    for (const query of ['lentille corail', 'corail lentilles', 'CUMIN lentille']) expect(searchIndex(pages, query).map((m) => m.url), query).toEqual(['https://a.example/'])
    expect(searchIndex(pages, 'phare cote').map((m) => m.url)).toEqual(['https://b.example/'])
  })

  it('says where the words are in the snippet, a plural ending included, words side by side as one', () => {
    const [match] = searchIndex(pages, 'lentille cumin')
    expect(match!.marks.map(([from, to]) => match!.snippet.slice(from, to))).toEqual(['lentilles', 'cumin'])
  })

  it('leaves out what is not accepted before the limit applies, and keeps the space a page was read in', () => {
    const many = [page('https://x.example/', 'commun', 3), page('https://y.example/', 'commun', 2, 'home')]
    expect(searchIndex(many, 'commun', 1, (p) => p.spaceId === 'home')).toEqual([expect.objectContaining({ url: 'https://y.example/', spaceId: 'home' })])
    expect(cleanIndex(many)[1]!.spaceId).toBe('home')
    expect(cleanIndex([{ ...many[1]!, spaceId: 7 }])[0]).not.toHaveProperty('spaceId')
  })

  it('takes only the filters it knows from the interface', () => {
    expect(cleanSearchFilters({ spaceId: 's', since: 5, limit: 500, url: 'x' })).toEqual({ spaceId: 's', since: 5, limit: 50 })
    expect(cleanSearchFilters({ spaceId: 3, since: -1, limit: 1.5 })).toEqual({})
    expect(cleanSearchFilters('x')).toEqual({})
  })
})

describe('the lines of the command bar', () => {
  const match = (n: number): PageMatch => ({ url: `https://m${n}.example/`, title: `M${n}`, snippet: 's', marks: [], at: n })
  const tab: Candidate = { kind: 'tab', id: 'tab:1', label: 'open', detail: '', tabId: '1', url: 'https://m1.example/' } as Candidate
  const web: Candidate = { kind: 'suggestion', id: 'q', label: 'q', detail: '', query: 'q' }

  it('puts three pages after the tabs and before the web search, then « Tout l’historique », without listing a page twice', () => {
    const rows = withPageText([tab, web], [1, 2, 3, 4, 5].map(match), 'mots')
    expect(rows.map((row) => row.id)).toEqual(['tab:1', 'pagetext:https://m2.example/', 'pagetext:https://m3.example/', 'pagetext:https://m4.example/', 'pagetext:all', 'q'])
    expect(rows.filter((row) => candidateGroup(row) === 'pagetext')).toHaveLength(PAGE_TEXT_ROWS + 1)
    expect(rows.at(-2)).toMatchObject({ action: 'history-text', text: 'mots' })
  })

  it('never takes the first line, which is what Enter opens, and adds nothing when nothing is new', () => {
    expect(withPageText([web], [match(2)], 'q')[0]).toBe(web)
    expect(withPageText([tab], [match(1)], 'q')).toEqual([tab])
  })
})
