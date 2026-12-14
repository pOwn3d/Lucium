// The first use of the index of the content of the pages in a session (src/main/page-index.ts, ProfileIndex.load, on the main thread, on the
// first page indexed or the first search): the file is read, parsed and cleaned (cleanIndex), then folded by the first search.
//   js     : the application (1.1.18)
//   js-opt : the same result, a text that is already clean being recognised in one pass instead of being normalized and rewritten, the
//            addresses seen kept in a set, and the one-byte folding of cases/pageindex.mjs
//   rust   : read, parsed, cleaned and folded in Rust, the pages staying there (nothing crosses the bridge but the results). The check of
//            the address is reduced to its scheme, which can only favour Rust.
// `load` is what the main thread does before anything can be searched, `total` the first search of a session whose index was not loaded.
// `stringify` and `write` are the save (flush) the application does on the main thread, at most five seconds after a page is indexed.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BASE, digest, native, timed } from '../lib/common.mjs'
import { QUERIES, pages } from '../lib/corpus.mjs'
import { searcher } from './pageindex.mjs'

export const variants = ['js', 'js-opt', 'rust']
export const sizes = ['prose-2000', 'repo-2000']

const CACHE = join(BASE, 'cible', 'cache')
const fileOf = (size) => join(CACHE, `pages-${size}.json`)

// Texts the application never writes but cleans when it reads them: every variant has to clean them the same way. The last repeats an address.
const DIRTY = [
  'a  double space and a\ttab, a line\nbreak, then a no-break\u00a0space kept as a space ',
  '   leading and trailing blanks around a text that is long enough to be kept   ',
  'letters written apart from their accents: e\u0301te\u0301, a\u0300, c\u0327a, and more of them here',
  'singletons that composing changes: \u212b \u2126 \u2000 \u2001, in a text long enough to be kept',
  'controls \u0000\u0001\u007f and a byte order mark \ufeff, a line separator \u2028 and \u0085 kept',
  'a Korean syllable written in jamo \u1100\u1161\u11a8, in a text long enough to be kept',
  `${'x'.repeat(19_999)} cut at twenty thousand`,
  'too short'
]

export async function prepare() {
  const { cleanIndexText, bounded } = await import('../../../src/shared/page-index.ts')
  mkdirSync(CACHE, { recursive: true })
  const dirty = DIRTY.map((text, i) => ({ url: `https://dirty.example.org/${i}`, title: `dirty ${i}`, text, at: 1_800_000_000_000 - i }))
  dirty.push({ ...dirty[0], title: 'repeated address' })
  for (const size of sizes) {
    const [kind, count] = size.split('-')
    writeFileSync(fileOf(size), JSON.stringify(bounded([...dirty, ...pages(kind, Number(count) - dirty.length, cleanIndexText)])))
  }
}

/** cleanIndex with a fast way for what is already clean. */
async function fastCleaner() {
  const lib = await import('../../../src/shared/page-index.ts')
  // What a UTF-16 unit means for cleaning: 4 nothing, 5 a plain space, 6 something the full cleaning has to look at (0: not met yet).
  const flags = new Uint8Array(0x10000)
  const flagOf = (unit) => {
    const c = String.fromCharCode(unit)
    const suspect = /[\u0000-\u001f\u007f\s]/.test(c) || (unit >= 0xd800 && unit < 0xe000) || /\p{M}/u.test(c) || (unit >= 0x1161 && unit <= 0x11ff) || c.normalize('NFC') !== c
    return (flags[unit] = unit === 32 ? 5 : suspect ? 6 : 4)
  }
  // True when normalizing, replacing and trimming would give the text back: no suspect unit, no two spaces in a row, none at either end.
  // One pass without a branch on the content.
  const isClean = (text) => {
    let before = 1 // as if a space came first, so that a leading one counts as two in a row
    let bad = 0
    for (let i = 0; i < text.length; i++) {
      const unit = text.charCodeAt(i)
      const flag = flags[unit] || flagOf(unit)
      bad |= (flag & 2) | (flag & before & 1)
      before = flag
    }
    return bad === 0 && (before & 1) === 0
  }
  const cleanText = (raw) => (typeof raw === 'string' && raw.length <= lib.PAGE_INDEX_TEXT_MAX && isClean(raw) ? raw : lib.cleanIndexText(raw))
  return (raw) => {
    if (!Array.isArray(raw)) return []
    const out = []
    const seen = new Set()
    for (const item of raw) {
      if (typeof item !== 'object' || item === null) continue
      const { url, title, text, at } = item
      if (typeof url !== 'string' || !lib.indexableUrl(url) || typeof at !== 'number' || !Number.isFinite(at)) continue
      const clean = cleanText(text)
      if (clean.length < lib.PAGE_INDEX_TEXT_MIN || seen.has(url)) continue
      seen.add(url)
      out.push({ url, title: typeof title === 'string' ? title.slice(0, lib.PAGE_INDEX_TITLE_MAX) : '', text: clean, at })
    }
    return lib.bounded(out)
  }
}

export async function run({ variant, size }) {
  const lib = await import('../../../src/shared/page-index.ts')
  const file = fileOf(size)
  if (!existsSync(file)) throw new Error(`${file} is missing: run the case through run.mjs, which prepares it`)
  const query = QUERIES[0]
  const keptOf = (list) => list.map((p) => [p.url, p.title, p.text])

  if (variant === 'rust') {
    const { PageIndex } = native()
    const words = lib.searchWords(query)
    const load = timed(() => PageIndex.fromFile(file))
    const index = load.value
    const search = timed(() => {
      const pairs = index.search(words, lib.PAGE_INDEX_RESULTS_MAX)
      const out = []
      for (let k = 0; k < pairs.length; k += 2) {
        const [url, title, text] = index.page(pairs[k])
        const at = pairs[k + 1]
        const start = Math.max(0, at - Math.floor(lib.PAGE_INDEX_SNIPPET / 3))
        const piece = text.slice(start, start + lib.PAGE_INDEX_SNIPPET).trim()
        out.push({ url, title, snippet: `${start > 0 ? '… ' : ''}${piece}${start + lib.PAGE_INDEX_SNIPPET < text.length ? ' …' : ''}`, at })
      }
      return out
    })
    const all = []
    for (let i = 0, page = index.page(0); page.length > 0; page = index.page(++i)) all.push(page)
    return {
      metrics: { load: load.ms, search: search.ms, total: load.ms + search.ms },
      info: { pages: all.length },
      digest: digest([all, search.value.map((r) => [r.url, r.title, r.snippet])])
    }
  }

  const clean = variant === 'js-opt' ? await fastCleaner() : lib.cleanIndex
  const read = timed(() => readFileSync(file, 'utf8'))
  const parse = timed(() => JSON.parse(read.value))
  const cleaned = timed(() => clean(parse.value))
  const kept = cleaned.value
  const find = await searcher(variant === 'js-opt' ? 'js-narrow' : 'js', kept)
  const search = timed(() => find(query))
  const metrics = {
    read: read.ms,
    parse: parse.ms,
    clean: cleaned.ms,
    load: read.ms + parse.ms + cleaned.ms,
    search: search.ms,
    total: read.ms + parse.ms + cleaned.ms + search.ms
  }
  if (variant === 'js') {
    const { writeDurableFile } = await import('../../../src/main/durable-write.ts')
    const copy = `${file}.flush`
    const text = timed(() => JSON.stringify(kept))
    const write = timed(() => {
      writeDurableFile(`${copy}.tmp`, text.value)
      renameSync(`${copy}.tmp`, copy)
    })
    Object.assign(metrics, { stringify: text.ms, write: write.ms })
  }
  return { metrics, info: { pages: kept.length }, digest: digest([keptOf(kept), search.value.map((r) => [r.url, r.title, r.snippet])]) }
}
