// The rules added for the sheets and panels (history by site, the browser proposed to the import, the word under the passphrase gauge).

import { describe, expect, it } from 'vitest'
import { historySites } from './history-days'
import { suggestedSource, type ImportSourceInfo } from './import-sources'
import { passphraseState, passphraseStrength } from './ui-logic'
import { hostOf } from './url'

const page = (url: string, lastVisitAt: number) => ({ url, title: url, visitCount: 1, lastVisitAt })

describe('the visits of a day, by site', () => {
  it('gathers the pages of one site, in the order the first came, with the first and last time', () => {
    const sites = historySites([page('https://a.example/1', 30), page('https://b.example/', 20), page('https://a.example/2', 10)], hostOf)
    expect(sites.map((site) => [site.host, site.rows.length, site.first, site.last])).toEqual([['a.example', 2, 10, 30], ['b.example', 1, 20, 20]])
  })

  it('keeps each page that has no host on its own', () => {
    expect(historySites([page('file:///one', 2), page('file:///two', 1)], hostOf)).toHaveLength(2)
  })
})

const source = (id: string, patch: Partial<ImportSourceInfo>): ImportSourceInfo => ({ id, name: id, blurb: '', categories: ['bookmarks'], profiles: [], found: true, ...patch })

describe('the browser proposed to the import', () => {
  it('is the one used last among those found', () => {
    expect(suggestedSource([source('old', { lastUsed: 1 }), source('new', { lastUsed: 2 }), source('gone', { found: false, lastUsed: 3 })])?.id).toBe('new')
  })

  it('is none when nothing says which browser was used', () => {
    expect(suggestedSource([source('safari', {}), source('html', { found: false })])).toBeUndefined()
  })
})

describe('the word under the gauge of a passphrase', () => {
  it('says nothing for an empty field, then follows the length', () => {
    const word = (length: number) => passphraseStrength(passphraseState('a'.repeat(length), '').segments)
    expect([0, 11, 12, 16, 20].map(word)).toEqual([null, 'weak', 'fair', 'strong', 'strong'])
  })
})
