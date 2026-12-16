import { describe, expect, it } from 'vitest'
import { PAGE_INDEX_PAGES_MAX, PAGE_INDEX_SCRIPT, PAGE_INDEX_TEXT_MAX, PAGE_INDEX_TITLE_MAX, PAGE_INDEX_TOTAL_MAX, cleanIndex, cleanIndexText, foldSameLength, indexableUrl, searchIndex, withPage, type IndexedPage } from './page-index'
import { foldAccentsAndQuotes } from './fold'

const text = (s: string): string => `${s} ${'lorem ipsum dolor sit amet '.repeat(3)}`
const page = (url: string, body: string, at = 1, title = 'T'): IndexedPage => ({ url, title, text: text(body), at })

describe('indexableUrl', () => {
  it('accepts web pages only, without a login in the address', () => {
    expect(indexableUrl('https://example.org/a')).toBe(true)
    // Sent in clear: not kept.
    expect(indexableUrl('http://example.org/')).toBe(false)
    expect(indexableUrl('https://user:pw@example.org/')).toBe(false)
    expect(indexableUrl('file:///etc/passwd')).toBe(false)
    expect(indexableUrl('lucium://settings')).toBe(false)
    expect(indexableUrl('not a url')).toBe(false)
    expect(indexableUrl(`https://example.org/${'a'.repeat(3000)}`)).toBe(false)
  })
})

describe('cleanIndexText', () => {
  it('folds whitespace and control characters and cuts at the bound', () => {
    expect(cleanIndexText('a \n\t b\u0000c')).toBe('a b c')
    expect(cleanIndexText('x'.repeat(PAGE_INDEX_TEXT_MAX + 50))).toHaveLength(PAGE_INDEX_TEXT_MAX)
    expect(cleanIndexText(42)).toBe('')
  })
})

describe('withPage', () => {
  it('puts the page first and replaces the one at the same address', () => {
    const first = withPage([], page('https://a.org/', 'alpha', 1))
    const second = withPage(first, page('https://b.org/', 'beta', 2))
    const again = withPage(second, page('https://a.org/', 'gamma', 3))
    expect(again.map((p) => p.url)).toEqual(['https://a.org/', 'https://b.org/'])
    expect(again[0]!.text).toContain('gamma')
  })
  it('leaves out a page with almost no text and an address that is not indexable', () => {
    expect(withPage([], { url: 'https://a.org/', title: '', text: 'ok', at: 1 })).toEqual([])
    expect(withPage([], page('file:///x', 'alpha'))).toEqual([])
  })
  it('drops the oldest pages past the count bound', () => {
    let pages: IndexedPage[] = []
    for (let i = 0; i < PAGE_INDEX_PAGES_MAX + 5; i++) pages = withPage(pages, page(`https://a.org/${i}`, `p${i}`, i))
    expect(pages).toHaveLength(PAGE_INDEX_PAGES_MAX)
    expect(pages[0]!.url).toBe(`https://a.org/${PAGE_INDEX_PAGES_MAX + 4}`)
    expect(pages.some((p) => p.url === 'https://a.org/0')).toBe(false)
  })
  it('drops the oldest pages past the size bound', () => {
    const big = 'x'.repeat(PAGE_INDEX_TEXT_MAX - 10)
    let pages: IndexedPage[] = []
    const count = Math.ceil(PAGE_INDEX_TOTAL_MAX / PAGE_INDEX_TEXT_MAX) + 20
    for (let i = 0; i < count; i++) pages = withPage(pages, { url: `https://a.org/${i}`, title: '', text: big, at: i })
    expect(pages.reduce((n, p) => n + p.text.length, 0)).toBeLessThanOrEqual(PAGE_INDEX_TOTAL_MAX)
    expect(pages.length).toBeLessThan(count)
    expect(pages[0]!.url).toBe(`https://a.org/${count - 1}`)
  })
})

describe('cleanIndex', () => {
  it('rebuilds each page and leaves out the invalid ones and the duplicates', () => {
    const raw = page('https://a.org/', 'alpha')
    const good = { ...raw, text: cleanIndexText(raw.text) }
    expect(cleanIndex([good, good, { url: 'file:///x', text: good.text, at: 1 }, null, 'x', { url: 'https://b.org/', text: 'short', at: 1 }])).toEqual([good])
    expect(cleanIndex({ not: 'a list' })).toEqual([])
  })
  // A file on the disk is read back as hostile: the bounds the writes keep are applied again, whatever the file says.
  it('keeps at most PAGE_INDEX_PAGES_MAX pages of a file that holds more, the first ones', () => {
    const raw = Array.from({ length: PAGE_INDEX_PAGES_MAX + 25 }, (_, i) => ({ url: `https://a.org/${i}`, title: '', text: `page number ${i} with enough text to be kept`, at: i }))
    const pages = cleanIndex(raw)
    expect(pages).toHaveLength(PAGE_INDEX_PAGES_MAX)
    expect(pages[0]!.url).toBe('https://a.org/0')
    expect(pages.at(-1)!.url).toBe(`https://a.org/${PAGE_INDEX_PAGES_MAX - 1}`)
  })
  it('drops the oldest pages of a file whose text is past PAGE_INDEX_TOTAL_MAX characters in all', () => {
    const text = 'x'.repeat(PAGE_INDEX_TEXT_MAX)
    const count = Math.ceil(PAGE_INDEX_TOTAL_MAX / PAGE_INDEX_TEXT_MAX) + 20
    const pages = cleanIndex(Array.from({ length: count }, (_, i) => ({ url: `https://a.org/${i}`, title: '', text, at: i })))
    expect(pages.length).toBeLessThan(count)
    expect(pages.reduce((n, p) => n + p.text.length + p.url.length + p.title.length, 0)).toBeLessThanOrEqual(PAGE_INDEX_TOTAL_MAX)
    expect(pages[0]!.url).toBe('https://a.org/0')
  })
  it('cuts the text of one page of a file at PAGE_INDEX_TEXT_MAX characters, and its title at PAGE_INDEX_TITLE_MAX', () => {
    const [only] = cleanIndex([{ url: 'https://a.org/', title: 't'.repeat(PAGE_INDEX_TITLE_MAX * 3), text: 'y'.repeat(PAGE_INDEX_TEXT_MAX * 5), at: 1 }])
    expect(only!.text).toHaveLength(PAGE_INDEX_TEXT_MAX)
    expect(only!.title).toHaveLength(PAGE_INDEX_TITLE_MAX)
  })
})

describe('searchIndex', () => {
  const pages = [page('https://a.org/', 'Le château de Chambord au bord de la Loire', 1, 'Voyage'), page('https://b.org/', 'Recette de la tarte Tatin aux pommes', 2, 'Cuisine'), page('https://c.org/', 'Loire et château: pas la même phrase', 3, 'Autre')]
  it('finds a page by a phrase it holds, accents and case ignored', () => {
    expect(searchIndex(pages, 'CHATEAU chambord').map((m) => m.url)).toEqual(['https://a.org/'])
    expect(searchIndex(pages, 'tarte tatin')[0]!.snippet).toContain('tarte Tatin')
  })
  it('asks for every word, ranks the exact phrase first then the most recent', () => {
    expect(searchIndex(pages, 'loire château').map((m) => m.url)).toEqual(['https://c.org/', 'https://a.org/'])
    expect(searchIndex(pages, 'château de chambord')[0]!.url).toBe('https://a.org/')
  })
  it('lists nothing for an empty search or a word nobody holds', () => {
    expect(searchIndex(pages, '   ')).toEqual([])
    expect(searchIndex(pages, 'zzzz')).toEqual([])
  })
  it('honours the limit', () => {
    expect(searchIndex(pages, 'loire', 1)).toHaveLength(1)
  })
})

describe('PAGE_INDEX_SCRIPT', () => {
  it('skips password pages and takes fields out of the text', () => {
    expect(PAGE_INDEX_SCRIPT).toContain('input[type="password"]')
    expect(PAGE_INDEX_SCRIPT).toContain('textarea')
    expect(PAGE_INDEX_SCRIPT).toContain('[contenteditable]')
  })
})

describe('snippets', () => {
  it('are cut where the words are, even after many accented letters', () => {
    const lead = 'été éléphant à côté '.repeat(400)
    const [match] = searchIndex([page('https://a.org/', `${lead}la tarte Tatin finale`)], 'tatin')
    expect(match!.snippet).toContain('tarte Tatin')
    const [decomposed] = searchIndex([page('https://b.org/', `${'été '.repeat(500)}la tarte Tatin finale`)], 'tatin')
    expect(decomposed!.snippet).toContain('tarte Tatin')
  })
  it('finds an accented word by its plain spelling and the reverse', () => {
    expect(searchIndex([page('https://a.org/', 'Un été à Besançon')], 'besancon')).toHaveLength(1)
    expect(searchIndex([page('https://a.org/', 'Un ete a Besancon')], 'été')).toHaveLength(1)
  })
})

// The two faster ways below (a table for the fold, a narrower expression for the cleaning) must change nothing: the former code is written out here as the reference.
const seeded = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** What folding and cleaning treat apart: white space of every kind, controls, lone surrogates, pairs, accents written apart, apostrophes, characters whose length changes. */
const TRICKY = [' ', '  ', '\t', '\n', '\r\n', '\u000b', '\f', '\u0000', '\u001f', '\u007f', '\u0085', ' ', ' ', '᠎', ' ', ' ', ' ', '​', ' ', ' ', ' ', ' ', '　', '﻿', '\ud800', '\udbff', '\udc00', '\udfff', '😀', '𝐀', '𐐀', 'é', '́', 'é', 'É', 'ç', 'İ', 'ß', 'Σ', 'ǅ', 'Å', '’', '‘', '가', 'ﬁ', 'a', 'B', 'z', '7', '.']

function randomStrings(count: number, seed: number): string[] {
  const rnd = seeded(seed)
  return Array.from({ length: count }, () => {
    let out = ''
    for (let n = Math.floor(rnd() * 24); n > 0; n--) out += rnd() < 0.8 ? TRICKY[Math.floor(rnd() * TRICKY.length)]! : String.fromCharCode(Math.floor(rnd() * 0x10000))
    return out
  })
}

/** Every code point alone, the surrogates (which are then lone) included. */
function* codePoints(): Generator<string> {
  for (let code = 0; code <= 0x10ffff; code++) yield String.fromCodePoint(code)
}

/** The first inputs on which two functions differ, as code units: comparing a million results one `expect` at a time takes too long. */
function differences(inputs: Iterable<string>, actual: (s: string) => string, expected: (s: string) => string): number[][] {
  const out: number[][] = []
  for (const input of inputs) {
    if (actual(input) === expected(input)) continue
    out.push([...input.slice(0, 40)].map((c) => c.codePointAt(0)!))
    if (out.length === 5) break
  }
  return out
}

function formerFold(text: string): string {
  let out = ''
  for (const character of text) {
    const one = foldAccentsAndQuotes(character)
    out += one.length === character.length ? one : character
  }
  return out
}

const formerClean = (raw: string): string => raw.normalize('NFC').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, PAGE_INDEX_TEXT_MAX)

describe('same results as the former code', () => {
  it('folds every code point alone as before', () => {
    expect(differences(codePoints(), foldSameLength, formerFold)).toEqual([])
  }, 60_000)

  it('folds random strings, lone surrogates and pairs among them, as before', () => {
    expect(differences(randomStrings(200_000, 11), foldSameLength, formerFold)).toEqual([])
  }, 60_000)

  it('folds a text longer than one block as before, whatever falls on the edge of a block', () => {
    const long = [8190, 8191, 8192, 8193].map((n) => `${'É'.repeat(n)}😀\ud800 fin ${'à'.repeat(20_000)}`)
    expect(differences(['', ...long, randomStrings(5_000, 12).join('')], foldSameLength, formerFold)).toEqual([])
  })

  it('cleans every code point, alone and in a run, as before', () => {
    function* inputs(): Generator<string> {
      for (const c of codePoints()) yield* [c, `a${c}b`, `a ${c}${c} b`]
    }
    expect(differences(inputs(), cleanIndexText, formerClean)).toEqual([])
  }, 120_000)

  it('cleans random strings of white space and controls as before', () => {
    expect(differences(randomStrings(200_000, 13), cleanIndexText, formerClean)).toEqual([])
  }, 60_000)

  // Recorded on the former code, before either change.
  it.each([
    ['fr', 'le la les de des un une et à est été très déjà après où ça façon modèle réseau sécurité données navigateur l’onglet l’espace d’abord œuvre Élise français page recherche', 'FR'],
    ['en', 'the of and a to in is you that it browser tab space page search system data network security model create event problem today Window Setting l’onglet', 'EN']
  ])('finds the same pages, snippets and order in 1 000 pages (%s)', (_language, vocabulary, key) => {
    const words = vocabulary.split(' ')
    const rnd = seeded(key === 'FR' ? 21 : 22)
    const sentence = (length: number): string => {
      let out = ''
      while (out.length < length) out += words[Math.floor(rnd() * words.length)]! + (rnd() < 0.08 ? '. \n ' : ' ')
      return out
    }
    const pages = cleanIndex(Array.from({ length: 1_000 }, (_, i) => ({ url: `https://a.org/${i}`, title: `${sentence(40)}${i}`, text: `${sentence(600)}${i === 999 ? ' zyzomys' : ''}`, at: i % 37 })))
    expect(pages).toHaveLength(1_000)
    const queries = ['page', 'tarte', 'l’onglet', "l'onglet", 'sécurité réseau', 'securite reseau', 'THE browser', 'zyzomys', 'absentword', '   ']
    // Where the words are (`marks`) came after the figures below were recorded: it is left out of them.
    const results = queries.map((query) => searchIndex(pages, query).map(({ marks: _marks, ...match }) => match))
    expect(results.at(-1)).toEqual([])
    expect([results.map((r) => r.length), fingerprint(JSON.stringify([pages, results]))]).toEqual(RECORDED[key as 'FR' | 'EN'])
  })
})

/** FNV-1a: short enough to write here, and `src/shared` has no Node `crypto`. */
function fingerprint(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  return hash >>> 0
}

const RECORDED = { FR: [[50, 0, 50, 50, 50, 50, 0, 1, 0, 0], 2671662690], EN: [[50, 0, 50, 50, 0, 0, 50, 1, 0, 0], 154237606] }
