// Content blocking, on by default: the engine of the application (@ghostery/adblocker, through src/main/blocking/ghostery-engine.ts)
// against Brave's adblock-rust, native and WebAssembly. The lists are the ten of the catalogue (ads and cookie banners, a new profile),
// in two engines as the application keeps them. The requests are those of public pages (fetch-data.mjs).
//   build  : compiling the lists, then serializing (the first launch and each change of a list)
//   run    : loading the compiled engines (each launch), then judging requests and hiding rules
//   memory : what the two engines add to the process
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BASE, BUILT, digest, gc, native, readData, rssMb, timed, timedAsync } from '../lib/common.mjs'

// js: the application as it is. js-compact: the same library with its own options for a smaller engine (compression, no integrity check).
export const variants = ['js', 'js-compact', 'rust', 'wasm']
export const sizes = ['build', 'run', 'memory']

const ADS = ['easylist', 'easyprivacy', 'ublock-filters', 'ublock-badware', 'ublock-privacy', 'ublock-unbreak', 'ublock-quick-fixes', 'adguard-fr']
const COOKIES = ['easylist-cookie', 'ublock-cookies']
const CACHE = join(BASE, 'cible', 'cache')
const texts = (ids) => ids.map((id) => readData('listes', `${id}.txt`))

/** One engine behind the same four calls, whatever the variant. The library or module is loaded by this call. */
async function backend(variant) {
  if (variant === 'js-compact') {
    const lib = await import('@ghostery/adblocker')
    const { withoutCostlyRules } = await import('../../../src/main/blocking/ghostery-engine.ts')
    const ENV = new Map([
      ['env_chromium', true],
      ['cap_user_stylesheet', true]
    ])
    const wrap = (engine) => {
      engine.updateEnv(ENV)
      const request = (r) => lib.Request.fromRawDetails({ url: r.url, ...(r.source !== undefined ? { sourceUrl: r.source } : {}), ...(r.kind !== undefined ? { type: r.kind } : {}) })
      return {
        check: (r) => {
          const q = request(r)
          const result = engine.match(q)
          if (result.match) return result.filter?.isRedirect() && !['', 'none'].includes(result.filter.getRedirectResource()) ? 3 : 1
          return result.rewrite?.url !== undefined && result.rewrite.url !== r.url ? 4 : 0
        },
        cosmetic: (url, hints) => {
          const page = request({ url })
          const base = { url: page.url, hostname: page.hostname, domain: page.domain }
          return engine.getCosmeticsFilters({ ...base, ...hints, hrefs: [] }).styles.length
        },
        serialize: () => engine.serialize()
      }
    }
    return {
      build: async (lists) => {
        const config = new lib.Config({ loadPreprocessors: true, loadExtendedSelectors: false, enableCompression: true, integrityCheck: false })
        const parsed = lib.parseFilters(lists.join('\n'), config)
        return wrap(new lib.FiltersEngine({ ...parsed, networkFilters: withoutCostlyRules(parsed.networkFilters), config }))
      },
      load: async (bytes) => wrap(lib.FiltersEngine.deserialize(bytes))
    }
  }
  if (variant === 'js') {
    const { loadGhosteryBackend } = await import('../../../src/main/blocking/ghostery-engine.ts')
    const real = await loadGhosteryBackend()
    const wrap = (engine) => ({
      check: (r) => {
        const verdict = engine.decide({ url: r.url, sourceUrl: r.source, kind: r.kind, method: r.method })
        return verdict.action === 'block' ? 1 : verdict.action === 'redirect' ? 3 : verdict.action === 'rewrite' ? 4 : 0
      },
      cosmetic: (url, hints) => engine.scriptlets(url).length + engine.cosmeticCss(url).length + engine.cosmeticCss(url, { ...hints, hrefs: [] }).length,
      serialize: () => engine.serialize()
    })
    return { build: async (lists) => wrap(await real.build(lists)), load: async (bytes) => wrap(await real.load(bytes)) }
  }
  if (variant === 'rust') {
    const { AdEngine } = native()
    const wrap = (engine) => ({
      check: (r) => engine.check(r.url, r.source, r.kind, r.method),
      cosmetic: (url, hints) => engine.cosmetic(url, [], []).length + engine.cosmetic(url, hints.classes, hints.ids).length,
      serialize: () => engine.serialize()
    })
    return { build: async (lists) => wrap(AdEngine.build(lists)), load: async (bytes) => wrap(AdEngine.load(bytes)) }
  }
  // One WebAssembly instance holds one engine: each engine of the application gets its own.
  const module = new WebAssembly.Module(readFileSync(join(BUILT, 'bench_wasm.wasm')))
  const encoder = new TextEncoder()
  const instance = () => {
    const x = /** @type {any} */ (new WebAssembly.Instance(module, {}).exports)
    const put = (bytes) => {
      const ptr = x.alloc(bytes.length)
      new Uint8Array(x.memory.buffer, ptr, bytes.length).set(bytes)
      return [ptr, bytes.length]
    }
    const putText = (text) => put(encoder.encode(text))
    return {
      x,
      put,
      putText,
      engine: {
        check: (r) => x.engine_check(...putText(`${r.url}\0${r.source}\0${r.kind}\0${r.method}`)),
        cosmetic: () => 0,
        serialize: () => {
          const length = x.engine_serialize()
          return new Uint8Array(x.memory.buffer, x.out_ptr(), length).slice()
        }
      }
    }
  }
  return {
    build: async (lists) => {
      const i = instance()
      i.x.engine_build(...i.putText(lists.join('\0')))
      return i.engine
    },
    load: async (bytes) => {
      const i = instance()
      if (!i.x.engine_load(...i.put(bytes))) throw new Error('the WebAssembly engine could not be read back')
      return i.engine
    }
  }
}

const cached = (variant, name) => join(CACHE, `${variant}-${name}.bin`)

export async function prepare() {
  mkdirSync(CACHE, { recursive: true })
  for (const variant of variants) {
    const engine = await backend(variant)
    writeFileSync(cached(variant, 'ads'), (await engine.build(texts(ADS))).serialize())
    writeFileSync(cached(variant, 'cookies'), (await engine.build(texts(COOKIES))).serialize())
  }
}

export async function run({ variant, size }) {
  // The texts of the interface and the catalogue of the lists are in the main process anyway: loaded before any measure.
  await import('../../../src/shared/filter-lists.ts')
  if (size === 'build') {
    const ads = texts(ADS)
    const cookies = texts(COOKIES)
    const { value: engine, ms: libraryMs } = await timedAsync(() => backend(variant))
    const { value: built, ms: buildMs } = await timedAsync(async () => [await engine.build(ads), await engine.build(cookies)])
    const { value: bytes, ms: serializeMs } = timed(() => built.map((e) => e.serialize()))
    return {
      metrics: { library: libraryMs, build: buildMs, serialize: serializeMs },
      info: { serializedBytes: bytes.reduce((sum, b) => sum + b.length, 0) },
      digest: 'n/a'
    }
  }
  const files = ['ads', 'cookies'].map((name) => readFileSync(cached(variant, name)))
  if (size === 'memory') {
    // The lists of requests are read before: only the engines are between the two readings.
    const pages = JSON.parse(readData('requetes.json'))
    const used = () => {
      const m = process.memoryUsage()
      return (m.heapUsed + m.external) / 1048576
    }
    gc()
    const before = rssMb()
    const heapBefore = used()
    const engine = await backend(variant)
    const loaded = [await engine.load(files[0]), await engine.load(files[1])]
    gc()
    const afterLoad = rssMb()
    for (const page of pages) {
      for (const request of page.requests) for (const e of loaded) e.check(request)
      for (const e of loaded) e.cosmetic(page.site, page.hints)
    }
    gc()
    return { metrics: { loadedMb: afterLoad - before, usedMb: rssMb() - before, jsHeapMb: used() - heapBefore }, info: {}, digest: 'n/a' }
  }
  const pages = JSON.parse(readData('requetes.json'))
  const requests = pages.flatMap((p) => p.requests)
  const { value: loaded, ms: loadMs } = await timedAsync(async () => {
    const engine = await backend(variant)
    return [await engine.load(files[0]), await engine.load(files[1])]
  })
  const [ads, cookies] = loaded
  const judge = () => requests.map((r) => ads.check(r) || cookies.check(r))
  const first = timed(judge)
  judge()
  const warmMs = Math.min(timed(judge).ms, timed(judge).ms, timed(judge).ms)
  const metrics = {
    load: loadMs,
    firstPass: first.ms,
    firstPer150: (first.ms * 150) / requests.length,
    warmPer150: (warmMs * 150) / requests.length
  }
  if (variant !== 'wasm') {
    const cosmetic = timed(() => pages.map((p) => ads.cosmetic(p.site, p.hints) + cookies.cosmetic(p.site, p.hints)))
    metrics.cosmeticPerPage = cosmetic.ms / pages.length
  }
  mkdirSync(CACHE, { recursive: true })
  writeFileSync(join(CACHE, `verdicts-${variant}.json`), JSON.stringify(first.value))
  return {
    metrics,
    info: { requests: requests.length, pages: pages.length, blocked: first.value.filter((v) => v & 1).length, bytes: files[0].length + files[1].length },
    digest: digest(first.value)
  }
}
