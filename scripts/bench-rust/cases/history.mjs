// Search in the history at each keystroke of the command bar (src/main/history.ts, 20 000 pages at most).
//   js      : HistoryStore.search of the application, on a history file it loads
//   js-flat : the same scoring over flat arrays, kept beside the store
//   rust    : the folded history kept in Rust, a query crosses the boundary and indexes come back (native)
//   wasm    : the same in WebAssembly
// `first` is the first keystroke of a session (the texts are folded then, and for Rust copied over), `keystroke` the mean of the ones after.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BUILT, address, digest, native, random, timed, warm, words } from '../lib/common.mjs'

export const variants = ['js', 'js-flat', 'rust', 'wasm']
export const sizes = ['2000', '20000']

const LIMIT = 20
const QUERIES = ['r', 're', 'res', 'réser', 'reservation', 'git', 'git doc', 'météo', 'example.org/page', 'l’été', 'zzzzqx', 'facture 12']

export function visits(count) {
  const rng = random(7)
  const seen = []
  for (let i = 0; i < count; i++) {
    const title = words(rng, 3 + Math.floor(rng() * 9))
    seen.push({ url: address(rng, i), title: title[0].toUpperCase() + title.slice(1), visitCount: 1 + Math.floor(rng() * rng() * 40), lastVisitAt: 1_700_000_000_000 + Math.floor(rng() * 3e10) })
  }
  return seen
}

async function searcher(variant, entries) {
  if (variant === 'js') {
    const { HistoryStore } = await import('../../../src/main/history.ts')
    const file = join(mkdtempSync(join(tmpdir(), 'bench-history-')), 'history.json')
    writeFileSync(file, JSON.stringify(entries))
    const store = new HistoryStore(file)
    return (query) => store.search(query, LIMIT).map((e) => e.url)
  }
  if (variant === 'js-flat') {
    const { foldedQuery, foldedText, scoreFolded } = await import('../../../src/shared/command-bar-match.ts')
    /** @type {any} */
    let titles = null
    /** @type {any} */
    let urls = null
    return (query) => {
      titles ??= entries.map((e) => foldedText(e.title))
      urls ??= entries.map((e) => foldedText(e.url))
      const needle = foldedQuery(query)
      const best = []
      const scores = []
      const before = (a, as, b, bs) => bs - as || entries[b].visitCount - entries[a].visitCount || entries[b].lastVisitAt - entries[a].lastVisitAt || a - b
      for (let i = 0; i < entries.length; i++) {
        let score = scoreFolded(titles[i], needle)
        if (score < 100) score = Math.max(score, scoreFolded(urls[i], needle))
        if (score === 0) continue
        if (best.length === LIMIT && before(i, score, best[LIMIT - 1], scores[LIMIT - 1]) >= 0) continue
        let at = best.length
        while (at > 0 && before(i, score, best[at - 1], scores[at - 1]) < 0) at--
        best.splice(at, 0, i)
        scores.splice(at, 0, score)
        if (best.length > LIMIT) {
          best.pop()
          scores.pop()
        }
      }
      return best.map((i) => entries[i].url)
    }
  }
  if (variant === 'rust') {
    const { HistoryIndex } = native()
    /** @type {any} */
    let index = null
    return (query) => {
      index ??= new HistoryIndex(
        entries.map((e) => e.title),
        entries.map((e) => e.url),
        Uint32Array.from(entries, (e) => e.visitCount),
        Float64Array.from(entries, (e) => e.lastVisitAt)
      )
      return Array.from(index.search(query, LIMIT), (i) => entries[i].url)
    }
  }
  /** @type {any} */
  let x = null
  const encoder = new TextEncoder()
  const put = (text) => {
    const bytes = encoder.encode(text)
    const ptr = x.alloc(bytes.length)
    new Uint8Array(x.memory.buffer, ptr, bytes.length).set(bytes)
    return [ptr, bytes.length]
  }
  return (query) => {
    if (!x) {
      x = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(join(BUILT, 'bench_wasm.wasm'))), {}).exports
      x.history_build(...put(entries.map((e) => `${e.title}\0${e.url}\0${e.visitCount}\0${e.lastVisitAt}`).join('\u0001')))
    }
    const length = x.history_search(...put(query), LIMIT)
    return Array.from(new Uint32Array(x.memory.buffer.slice(x.out_ptr(), x.out_ptr() + length)), (i) => entries[i].url)
  }
}

export async function run({ variant, size }) {
  const entries = visits(Number(size))
  const search = await searcher(variant, entries)
  const first = timed(() => search(QUERIES[0]))
  const results = QUERIES.map(search)
  for (const query of QUERIES) search(query)
  const each = QUERIES.map((query) => warm(() => search(query), 9))
  return {
    metrics: { first: first.ms, keystroke: each.reduce((a, b) => a + b, 0) / each.length, worst: Math.max(...each) },
    info: { entries: entries.length, matched: results.map((r) => r.length) },
    digest: digest([first.value, results])
  }
}
