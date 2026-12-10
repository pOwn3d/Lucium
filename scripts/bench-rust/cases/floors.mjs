// The parts whose time in JavaScript does not settle the question by itself.
//   kdf        : the key derivation of the vault, of the lock and of the exports (scrypt, N=2^17, r=8, p=1), BoringSSL against Rust
//   rules-*    : loading the declarativeNetRequest rules of uBlock Origin Lite (an extension the user installs): the application against the
//                floor of a Rust port (native/src/floor.rs)
//   match-*    : judging requests against these rules: the application, then the same with the domains of a rule looked up in a set
//                (`js-sets`, a change of one function of src/shared/net-rules.ts made on the fly, the repository untouched)
//   json-30m   : reading the largest text the JSON viewer accepts: the scanner of the application against the floor of a Rust one
import { scrypt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { join } from 'node:path'
import { BUILT, DATA, address, digest, native, random, readData, timed, timedAsync, warm, words } from '../lib/common.mjs'

export const sizes = ['kdf', 'rules-default', 'rules-all', 'match-default', 'match-all', 'json-30m']
export const variantsOf = { kdf: ['js', 'rust', 'wasm'], 'rules-default': ['js', 'rust-floor'], 'rules-all': ['js', 'rust-floor'], 'match-default': ['js', 'js-sets'], 'match-all': ['js', 'js-sets'], 'json-30m': ['js', 'rust-floor'] }
export const variants = ['js']

const ORIGINAL = 'const hostMatches = (host: string, list: readonly string[]): boolean => list.some((domain) => host === domain || host.endsWith(`.${domain}`))'
const WITH_SETS = `const sets = new WeakMap<readonly string[], Set<string>>()
const hostMatches = (host: string, list: readonly string[]): boolean => {
  let set = sets.get(list)
  if (!set) sets.set(list, (set = new Set(list)))
  for (let name = host; ; ) {
    if (set.has(name)) return true
    const dot = name.indexOf('.')
    if (dot < 0) return false
    name = name.slice(dot + 1)
  }
}`

function useSets() {
  registerHooks({
    load(url, context, nextLoad) {
      const loaded = nextLoad(url, context)
      if (!url.endsWith('/src/shared/net-rules.ts')) return loaded
      const source = String(loaded.source)
      if (!source.includes(ORIGINAL)) throw new Error('net-rules.ts changed: the variant js-sets would measure the application itself')
      return { ...loaded, source: source.replace(ORIGINAL, WITH_SETS) }
    }
  })
}

function ruleFiles(all) {
  const folder = join(DATA, 'ubol')
  const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'))
  return manifest.declarative_net_request.rule_resources.filter((r) => all || r.enabled).map((r) => readFileSync(join(folder, r.path), 'utf8'))
}

export async function run({ variant, size }) {
  if (size === 'kdf') {
    const password = Buffer.from('a long passphrase of the user')
    const salt = Buffer.alloc(16, 9)
    // Compiled and instantiated at the first call only, as an application would keep it: `first` pays for it, `again` does not.
    /** @type {any} */
    let x = null
    const wasm = async () => {
      x ??= new WebAssembly.Instance(new WebAssembly.Module(readFileSync(join(BUILT, 'bench_wasm.wasm'))), {}).exports
      const ptr = x.alloc(password.length + salt.length)
      new Uint8Array(x.memory.buffer, ptr, password.length + salt.length).set(Buffer.concat([password, salt]))
      const length = x.scrypt_key(ptr, password.length + salt.length, password.length, 17)
      return Buffer.from(x.memory.buffer.slice(x.out_ptr(), x.out_ptr() + length))
    }
    const derive =
      variant === 'wasm'
        ? wasm
        : variant === 'js'
        ? () => new Promise((resolve, reject) => scrypt(password, salt, 64, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, (e, key) => (e ? reject(e) : resolve(key))))
        : async () => native().scryptKey(password, salt, 17, 8, 1)
    const first = await timedAsync(derive)
    const second = await timedAsync(derive)
    return { metrics: { first: first.ms, again: second.ms }, info: {}, digest: first.value.toString('hex').slice(0, 16) }
  }
  if (size === 'json-30m') {
    const rng = random(31)
    const items = []
    for (let i = 0, length = 2; length < 30_000_000; i++) {
      const item = JSON.stringify({ id: i, name: words(rng, 3), url: address(rng, i), active: rng() < 0.5, score: rng() * 1000, tags: [words(rng, 1)], note: null })
      items.push(item)
      length += item.length + 1
    }
    const text = `[${items.join(',')}]`
    let read
    if (variant === 'js') {
      const { scanJson } = await import('../../../src/shared/json-scan.ts')
      read = () => {
        let values = 0
        const count = () => values++
        scanJson(text, { maxLength: 40_000_000, maxDepth: 1000 }, { open: count, scalar: count })
        return values
      }
    } else {
      const { jsonFloor } = native()
      read = () => jsonFloor(text)
    }
    const first = timed(read)
    return { metrics: { first: first.ms }, info: { values: first.value }, digest: 'n/a' }
  }
  const files = ruleFiles(size.endsWith('all'))
  if (size.startsWith('rules')) {
    if (variant === 'rust-floor') {
      const { value, ms } = timed(() => native().rulesFloor(files))
      return { metrics: { load: ms }, info: { work: value }, digest: 'n/a' }
    }
    const { readNetRule, RuleIndex } = await import('../../../src/shared/net-rules.ts')
    const { value, ms } = timed(() => files.map((f) => new RuleIndex(JSON.parse(f).map(readNetRule).filter((r) => typeof r === 'object' && 'kind' in r))))
    return { metrics: { load: ms }, info: { rules: value.reduce((s, i) => s + i.size, 0) }, digest: 'n/a' }
  }
  if (variant === 'js-sets') useSets()
  const { readNetRule, RuleIndex, prepareRequest } = await import('../../../src/shared/net-rules.ts')
  const { siteOf } = await import('../../../src/shared/party.ts')
  const indexes = files.map((f) => new RuleIndex(JSON.parse(f).map(readNetRule).filter((r) => typeof r === 'object' && 'kind' in r)))
  const requests = JSON.parse(readData('requetes.json')).flatMap((p) => p.requests)
  const judge = () =>
    requests.map((r) => {
      const q = prepareRequest({ url: r.url, initiator: r.source || null, type: r.kind, method: r.method.toLowerCase(), tabId: 1 }, siteOf)
      return q ? indexes.flatMap((i) => i.covering(q).map((rule) => rule.id)) : []
    })
  const first = timed(judge)
  const again = warm(judge, 5)
  return {
    metrics: { firstPer150: (first.ms * 150) / requests.length, warmPer150: (again * 150) / requests.length },
    info: { covered: first.value.filter((v) => v.length).length },
    digest: digest(first.value)
  }
}
