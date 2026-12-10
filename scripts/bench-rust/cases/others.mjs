// Every other place where the application computes, timed as it is. A part whose whole time, multiplied by 3, stays under the threshold of its
// kind cannot reach it whatever Rust does (docs/etude-rust.md): no Rust variant is written for those.
import { createHash, generateKeyPairSync, scryptSync, sign, verify, createCipheriv, randomBytes } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, zstdCompressSync, zstdDecompressSync } from 'node:zlib'
import { DATA, address, digest, random, readData, timed, warm, words } from '../lib/common.mjs'
import { ROOT } from '../lib/loader.mjs'

export const variants = ['js']
export const sizes = [
  'safe-browsing',
  'net-rules-default',
  'net-rules-all',
  'import-html-usual',
  'import-html-max',
  'import-plist-usual',
  'import-plist-max',
  'import-csv',
  'json-viewer-100k',
  'json-viewer-5m',
  'json-viewer-30m',
  'history-load',
  'vault',
  'update-hash',
  'request-checks'
]

const done = (metrics, value, info = {}) => ({ metrics, info, digest: digest(value) })

const jsonOf = (chars) => {
  const rng = random(31)
  const items = []
  let length = 2
  for (let i = 0; length < chars; i++) {
    const item = { id: i, name: words(rng, 3), url: address(rng, i), active: rng() < 0.5, score: rng() * 1000, tags: [words(rng, 1), words(rng, 1)], note: null }
    items.push(item)
    length += JSON.stringify(item).length + 1
  }
  return JSON.stringify(items)
}

const CASES = {
  async 'safe-browsing'() {
    const { SafeSet } = await import('../../../src/shared/safe-set.ts')
    const folder = join(ROOT, 'resources', 'safe-browsing')
    const load = timed(() => ['phishing.bin', 'malware.bin'].map((f) => SafeSet.read(new Uint8Array(readFileSync(join(folder, f))))))
    const hosts = Array.from({ length: 10_000 }, (_, i) => `host-${i}.example.org`)
    const lookups = timed(() => hosts.filter((h) => load.value[0].has(h)).length)
    return done({ load: load.ms, per10kLookups: lookups.ms }, lookups.value, { hosts: load.value[0].size })
  },
  'net-rules-default': () => netRules(false),
  'net-rules-all': () => netRules(true),
  'import-html-usual': () => netscape(1000),
  'import-html-max': () => netscape(100_000),
  'import-plist-usual': () => plist(1000),
  'import-plist-max': () => plist(50_000),
  async 'import-csv'() {
    const { parseLoginCsv } = await import('../../../src/shared/password-csv.ts')
    const rng = random(5)
    const csv = `name,url,username,password\n${Array.from({ length: 5000 }, (_, i) => `${words(rng, 1)},${address(rng, i)},user${i}@example.org,"p,${i}""${rng().toString(36)}"`).join('\n')}`
    const parsed = timed(() => parseLoginCsv(csv))
    return done({ parse: parsed.ms }, parsed.value, { rows: 5000 })
  },
  'json-viewer-100k': () => jsonScan(100_000),
  'json-viewer-5m': () => jsonScan(5_000_000),
  'json-viewer-30m': () => jsonScan(30_000_000),
  async 'history-load'() {
    const { cleanHistory } = await import('../../../src/shared/state-clean.ts')
    const rng = random(7)
    const text = JSON.stringify(Array.from({ length: 20_000 }, (_, i) => ({ url: address(rng, i), title: words(rng, 7), visitCount: 1 + (i % 9), lastVisitAt: 1_700_000_000_000 + i })))
    const parse = timed(() => JSON.parse(text))
    const clean = timed(() => cleanHistory(parse.value))
    return done({ jsonParse: parse.ms, clean: clean.ms }, clean.value.length, { fileKb: Math.round(text.length / 1024) })
  },
  async vault() {
    // The primitives of the vault are those of Node (OpenSSL): there is no JavaScript loop to replace.
    const salt = randomBytes(16)
    const key = timed(() => scryptSync('a long passphrase', salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }))
    const body = Buffer.from(JSON.stringify(Array.from({ length: 1000 }, (_, i) => ({ id: i, url: `https://example.org/${i}`, user: `u${i}`, password: 'x'.repeat(20) }))))
    const seal = warm(() => {
      const cipher = createCipheriv('aes-256-gcm', key.value, randomBytes(12))
      cipher.update(body)
      cipher.final()
    })
    return done({ keyDerivation: key.ms, sealThousandEntries: seal }, body.length)
  },
  async 'update-hash'() {
    // The installer of an update is about 150 MB: hashed and its signature checked by OpenSSL.
    const installer = Buffer.alloc(200 * 1024 * 1024, 7)
    const hash = timed(() => createHash('sha256').update(installer).digest('hex'))
    const { privateKey, publicKey } = generateKeyPairSync('ed25519')
    const feed = Buffer.alloc(64 * 1024, 1)
    const signature = sign(null, feed, privateKey)
    const check = warm(() => verify(null, feed, publicKey, signature))
    const small = installer.subarray(0, 30 * 1024 * 1024)
    const packed = zstdCompressSync(small)
    const unpack = timed(() => zstdDecompressSync(packed))
    const crc = timed(() => crc32(small))
    return done({ sha256of200Mb: hash.ms, feedSignature: check, zstd30Mb: unpack.ms, crc30Mb: crc.ms }, hash.value)
  },
  async 'request-checks'() {
    // The work of the main process on every request besides the filter engine: site of the addresses (tldts), tracking parameters.
    const { siteOf } = await import('../../../src/shared/party.ts')
    const requests = JSON.parse(readData('requetes.json')).flatMap((p) => p.requests)
    const each = warm(() => requests.map((r) => siteOf(r.url) === siteOf(r.source || r.url)), 7)
    return done({ siteOfPer150: (each * 150) / requests.length }, requests.length)
  }
}

async function netRules(all) {
  const { readNetRule, RuleIndex, prepareRequest } = await import('../../../src/shared/net-rules.ts')
  const { siteOf } = await import('../../../src/shared/party.ts')
  const folder = join(DATA, 'ubol')
  const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'))
  const sets = manifest.declarative_net_request.rule_resources.filter((r) => all || r.enabled)
  const texts = sets.map((s) => readFileSync(join(folder, s.path), 'utf8'))
  const parsed = timed(() => texts.map((t) => JSON.parse(t)))
  const read = timed(() => parsed.value.map((rules) => rules.map(readNetRule).filter((r) => typeof r === 'object' && 'kind' in r)))
  const index = timed(() => read.value.map((rules) => new RuleIndex(rules)))
  const requests = JSON.parse(readData('requetes.json')).flatMap((p) => p.requests)
  const judge = () =>
    requests.map((r) => {
      const q = prepareRequest({ url: r.url, initiator: r.source || null, type: r.kind === 'other' ? 'other' : r.kind, method: r.method.toLowerCase(), tabId: 1 }, siteOf)
      return q ? index.value.reduce((sum, i) => sum + i.covering(q).length, 0) : 0
    })
  const first = timed(judge)
  const again = warm(judge, 5)
  return done(
    { jsonParse: parsed.ms, readRules: read.ms, index: index.ms, firstPer150: (first.ms * 150) / requests.length, warmPer150: (again * 150) / requests.length },
    first.value,
    {
      rulesets: sets.length,
      rules: read.value.reduce((s, r) => s + r.length, 0),
      // Rules filed under no domain and no word of an address: every request reads them one by one.
      readByEveryRequest: index.value.reduce((s, i) => s + i.rest.length, 0),
      regexRules: index.value.reduce((s, i) => s + i.rest.filter((r) => r.regexSource !== undefined).length, 0),
      covered: first.value.filter(Boolean).length
    }
  )
}

async function netscape(links) {
  const { parseNetscapeBookmarks } = await import('../../../src/main/importers/netscape.ts')
  const rng = random(13)
  let html = '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<DL><p>\n'
  for (let i = 0; i < links; i++) {
    if (i % 50 === 0) html += `${i ? '</DL><p>\n' : ''}<DT><H3>${words(rng, 2)}</H3>\n<DL><p>\n`
    html += `<DT><A HREF="${address(rng, i)}" ADD_DATE="17000000${i % 100}" ICON="data:image/png;base64,${'A'.repeat(600)}">${words(rng, 6)} &amp; ${words(rng, 1)}</A>\n`
  }
  html += '</DL><p>\n</DL>\n'
  const parsed = timed(() => parseNetscapeBookmarks(html))
  return done({ parse: parsed.ms }, parsed.value, { links, fileMb: Math.round(html.length / 104857.6) / 10 })
}

async function plist(entries) {
  const { parsePlist } = await import('../../../src/shared/plist.ts')
  const rng = random(17)
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict><key>Children</key><array>'
  for (let i = 0; i < entries; i++) {
    xml += `<dict><key>URIDictionary</key><dict><key>title</key><string>${words(rng, 6)} &amp; co</string></dict><key>URLString</key><string>${address(rng, i).replace(/&/g, '&amp;')}</string><key>WebBookmarkType</key><string>WebBookmarkTypeLeaf</string><key>WebBookmarkUUID</key><string>${i}</string></dict>`
  }
  xml += '</array></dict></plist>'
  const parsed = timed(() => parsePlist(xml))
  return done({ parse: parsed.ms }, parsed.value, { entries, fileMb: Math.round(xml.length / 104857.6) / 10 })
}

async function jsonScan(chars) {
  const { scanJson } = await import('../../../src/shared/json-scan.ts')
  const text = jsonOf(chars)
  let values = 0
  const scan = () => {
    values = 0
    const count = () => values++
    return scanJson(text, { maxLength: 40_000_000, maxDepth: 1000 }, { open: count, scalar: count })
  }
  const first = timed(scan)
  const native = timed(() => JSON.parse(text))
  return done({ scan: first.ms, jsonParseForScale: native.ms }, [first.value, values], { chars: text.length, values })
}

export async function run({ size }) {
  // `readdirSync` once, so that a missing data folder says what to do.
  readdirSync(DATA)
  return CASES[size]()
}
