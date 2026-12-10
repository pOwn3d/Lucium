// Search in the content of the pages (src/shared/page-index.ts, a setting that is off by default: 2000 pages, 20 million characters at most),
// on real prose (lib/corpus.mjs).
//   js        : searchIndex of the application (1.1.18)
//   js-lazy   : the same, cutting the snippets of the pages that are shown only, without joining title and text for each page
//   js-narrow : js-lazy on one-byte copies of the folded texts (lib/narrow.mjs)
//   js-filter : js-narrow, skipping the pages whose set of three-letter groups cannot hold a word
//   js-groups : js-filter with groups of four letters too (three for a word of three), made after the first answer and not during it
//               (`afterFirst`: work that can be cut into small pieces while the person reads); the phrase goes through the sets too, and the
//               search stops once the 50 results are settled (the index is newest first)
//   (one string of every text walked by indexOf or by a regular expression was tried too: slower than js-lazy, not kept)
//   rust      : the folded index kept in Rust (native); the snippet is cut in JavaScript at the position it gives back
//   wasm      : the same in WebAssembly
// A query holding a character outside Latin-1 (œ, €, other scripts) cannot be answered on one-byte copies: this prototype refuses it, it does
// not fall back on the full text. None of the queries holds one, and the drawn ones leave such words out.
// `first` is the first search of a session (every text is folded then), `keystroke` the mean of the searches after, `worst` the slowest.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BUILT, digest, native, random, timed, warm } from '../lib/common.mjs'
import { QUERIES, pages } from '../lib/corpus.mjs'
import { isWide, narrowFolder } from '../lib/narrow.mjs'

export const variants = ['js', 'js-lazy', 'js-narrow', 'js-filter', 'js-groups', 'rust', 'wasm']
export const sizes = ['prose-200', 'prose-2000', 'repo-2000']

export async function searcher(variant, index) {
  const lib = await import('../../../src/shared/page-index.ts')
  if (variant === 'js') return (query) => lib.searchIndex(index, query)
  const { foldAccentsAndQuotes } = await import('../../../src/shared/fold.ts')
  const SNIPPET = lib.PAGE_INDEX_SNIPPET
  const LIMIT = lib.PAGE_INDEX_RESULTS_MAX
  const cut = (text, at) => {
    const start = Math.max(0, at - Math.floor(SNIPPET / 3))
    const piece = text.slice(start, start + SNIPPET).trim()
    return `${start > 0 ? '… ' : ''}${piece}${start + SNIPPET < text.length ? ' …' : ''}`
  }
  const match = (page, at) => ({ url: page.url, title: page.title, snippet: cut(page.text, at), at: page.at })
  // The newest first among the pages that hold the phrase, then among the others; the first word found gives the place of the snippet.
  const shown = (found, list, textOf) =>
    found
      .sort((a, b) => b.rank - a.rank || index[b.i].at - index[a.i].at)
      .slice(0, LIMIT)
      .map(({ i }) => {
        const text = textOf(i)
        const word = list.find((w) => text.includes(w)) ?? list[0]
        return match(index[i], Math.max(text.indexOf(word), 0))
      })

  if (variant === 'js-lazy' || variant === 'js-narrow' || variant === 'js-filter' || variant === 'js-groups') {
    const fold = variant === 'js-lazy' ? lib.foldSameLength : narrowFolder(foldAccentsAndQuotes)
    // The sets of a page: which groups of so many letters it holds, hashed into so many bits.
    const SETS = variant === 'js-filter' ? [[3, 32768]] : variant === 'js-groups' ? [[3, 32768], [4, 65536]] : []
    const group = (text, i, letters, bits) => {
      let h = 0
      for (let k = 0; k < letters; k++) h = (Math.imul(h, 31) + text.charCodeAt(i + k)) | 0
      return h & (bits - 1)
    }
    const setOf = (text, letters, size) => {
      const set = new Uint32Array(size / 32)
      for (let i = 0; i + letters <= text.length; i++) {
        const h = group(text, i, letters, size)
        set[h >>> 5] |= 1 << (h & 31)
      }
      return set
    }
    const groupsOf = (kept) => (kept.sets = SETS.map(([letters, size]) => setOf(kept.text, letters, size)))
    // A page whose set misses a group of the word cannot hold it; the others are read.
    const mayHold = (kept, word) => {
      if (!kept.sets || kept.title.includes(word)) return true
      const at = SETS.findLastIndex(([letters]) => letters <= word.length)
      if (at < 0) return true
      const [letters, size] = SETS[at]
      const set = kept.sets[at]
      for (let i = 0; i + letters <= word.length; i++) {
        const h = group(word, i, letters, size)
        if (!(set[h >>> 5] & (1 << (h & 31)))) return false
      }
      return true
    }
    /** @type {any[]} */
    const known = []
    /** @type {any} */
    const search = (query) => {
      const list = lib.searchWords(query)
      if (list.length === 0) return []
      const phrase = list.join(' ')
      if (variant !== 'js-lazy' && isWide(phrase)) throw new Error(`a query outside Latin-1 is not measured: ${query}`)
      const found = []
      // js-groups: the index is newest first (a page read comes in front), so the answer is settled once there are enough pages of the
      // best rank; the phrase goes through the sets too, which spares reading the pages that cannot hold it.
      const early = variant === 'js-groups'
      let best = 0
      for (let i = 0; i < index.length && !(early && best >= LIMIT); i++) {
        let kept = known[i]
        if (!kept) {
          kept = known[i] = { title: foldAccentsAndQuotes(index[i].title), text: fold(index[i].text), sets: null }
          if (variant === 'js-filter') groupsOf(kept)
        }
        if (SETS.length > 0 && !list.every((word) => mayHold(kept, word))) continue
        if (!list.every((word) => kept.title.includes(word) || kept.text.includes(word))) continue
        const rank = list.length > 1 && (!early || mayHold(kept, phrase)) && kept.text.includes(phrase) ? 1 : 0
        if (list.length === 1 || rank === 1) best++
        found.push({ i, rank })
      }
      return shown(found, list, (i) => known[i].text)
    }
    if (variant === 'js-groups') search.settle = () => known.forEach(groupsOf)
    return search
  }

  const answer = (pairs) => {
    const out = []
    for (let k = 0; k < pairs.length; k += 2) out.push(match(index[pairs[k]], pairs[k + 1]))
    return out
  }
  if (variant === 'rust') {
    const { PageIndex } = native()
    /** @type {any} */
    let rust = null
    return (query) => {
      const list = lib.searchWords(query)
      if (list.length === 0) return []
      rust ??= new PageIndex(
        index.map((p) => p.title),
        index.map((p) => p.text),
        Float64Array.from(index, (p) => p.at)
      )
      return answer(rust.search(list, LIMIT))
    }
  }
  /** @type {any} */
  let x = null
  const give = (value) => {
    const bytes = Buffer.from(value, 'utf8')
    const ptr = x.alloc(bytes.length)
    new Uint8Array(x.memory.buffer, ptr, bytes.length).set(bytes)
    return [ptr, bytes.length]
  }
  return (query) => {
    const list = lib.searchWords(query)
    if (list.length === 0) return []
    if (!x) {
      x = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(join(BUILT, 'bench_wasm.wasm'))), {}).exports
      x.pages_build(...give(index.map((p) => `${p.title}\0${p.text}\0${p.at}`).join('\u0001')))
    }
    const length = x.pages_search(...give(list.join('\0')), LIMIT)
    return answer(new Uint32Array(x.memory.buffer.slice(x.out_ptr(), x.out_ptr() + length)))
  }
}

// Queries nobody chose: words of the pages, pairs of words of two pages, and the first letters of words, so that a filter is not judged on
// queries that suit it.
function drawnQueries(index, count) {
  const rng = random(97)
  const word = () => {
    for (;;) {
      const words = index[Math.floor(rng() * index.length)].text.split(' ')
      const found = words[Math.floor(rng() * words.length)].replace(/[^\p{L}\p{N}'’-]/gu, '')
      if (found.length >= 2 && !/[^\u0000-ÿ’]/.test(found)) return found
    }
  }
  return Array.from({ length: count }, (_, i) => (i % 10 < 6 ? word() : i % 10 < 8 ? `${word()} ${word()}` : word().slice(0, 3)))
}

export async function run({ variant, size }) {
  const lib = await import('../../../src/shared/page-index.ts')
  const [kind, count] = size.split('-')
  const index = pages(kind, Number(count), lib.cleanIndexText)
  const search = await searcher(variant, index)
  const first = timed(() => search(QUERIES[0]))
  const settle = timed(() => /** @type {any} */ (search).settle?.())
  const results = QUERIES.map(search)
  const each = QUERIES.map((query) => warm(() => search(query), 7))
  // 200 drawn queries, each the median of three searches.
  const drawn = drawnQueries(index, 200)
  const drawnResults = drawn.map(search)
  const times = drawn.map((query) => warm(() => search(query), 3))
  const slowest = drawn.map((query, i) => [query, Math.round(times[i] * 10) / 10]).sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, 8)
  const over8 = times.filter((ms) => ms > 8).length
  const spread = times.sort((a, b) => a - b)
  return {
    metrics: { first: first.ms, afterFirst: settle.ms, keystroke: each.reduce((a, b) => a + b, 0) / each.length, worst: Math.max(...each), drawnMedian: spread[100], drawnP95: spread[190], drawnWorst: spread[199] },
    info: {
      pages: index.length,
      characters: index.reduce((sum, p) => sum + p.text.length, 0),
      twoBytePages: index.filter((p) => /[Ā-\uffff]/.test(p.text)).length,
      matched: results.map((r) => r.length),
      perQuery: each.map((ms) => Math.round(ms * 10) / 10),
      slowest,
      over8
    },
    digest: digest([first.value, results, drawnResults])
  }
}
