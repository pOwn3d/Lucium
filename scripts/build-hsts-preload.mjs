// Copies the HSTS preload list of Chromium into the application (shared/hsts-preload.ts): downloaded from the official repository at one commit,
// packed into resources/hsts-preload/{subdomains,exact}.bin, with SOURCES.json saying which commit and when, and LICENSE.txt, its licence.
//
//   node scripts/build-hsts-preload.mjs                                         the head of `main` of Chromium
//   node scripts/build-hsts-preload.mjs --list FILE --license FILE --commit SHA reads files already there: no network
//   node scripts/build-hsts-preload.mjs --out DIR                               writes elsewhere
//
// A step of the maintainer's Mac before a release (docs/community/release-process.md), not something the application does. What is downloaded is
// data: it is parsed as JSON and hashed, never run. A plain GET, nothing sent; Node only, no package.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

process.removeAllListeners('warning')
process.on('warning', (warning) => {
  if (/** @type {NodeJS.ErrnoException} */ (warning).code !== 'MODULE_TYPELESS_PACKAGE_JSON' && warning.name !== 'ExperimentalWarning') console.error(`${warning.name}: ${warning.message}`)
})
const { packHosts, SafeSet } = await import('../src/shared/safe-set.ts')
const { parsePreloadList, HSTS_PRELOAD_MAX_BYTES } = await import('../src/shared/hsts-preload.ts')

const REPOSITORY = 'https://chromium.googlesource.com/chromium/src'
const LIST_PATH = 'net/http/transport_security_state_static.json'
/** The file is about 10 MB, 14 MB as gitiles sends it (base64). */
const FETCH_MAX_BYTES = 40_000_000
const FETCH_TIMEOUT_MS = 300_000
/** Fewer names than this is a broken download or another file, not the list. */
const MIN_NAMES = 50_000
/** A list that grew or shrank by more than this since the copy being replaced is looked at by a person before it ships. */
const MAX_CHANGE = 0.2

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const valueOf = (flag) => {
  const at = args.indexOf(flag)
  return at === -1 ? undefined : args[at + 1]
}
/**
 * A declaration, not a constant: the type checker then knows nothing runs after it.
 * @param {string} message
 * @returns {never}
 */
function fail(message) {
  console.error(`build-hsts-preload: ${message}`)
  process.exit(1)
}
const sha256 = (data) => createHash('sha256').update(data).digest('hex')

async function fetchText(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!response.ok || !response.body) fail(`${url} answered ${response.status}`)
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > FETCH_MAX_BYTES) fail(`${url} is larger than ${FETCH_MAX_BYTES} bytes: not read`)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}
/** Gitiles sends a file as base64. */
const fetchFile = async (commit, path) => Buffer.from(await fetchText(`${REPOSITORY}/+/${commit}/${path}?format=TEXT`), 'base64').toString('utf8')

const out = resolve(valueOf('--out') ?? join(root, 'resources/hsts-preload'))
const listFile = valueOf('--list')
const licenseFile = valueOf('--license')
let commit = valueOf('--commit')
if (Boolean(listFile) !== Boolean(licenseFile) || (listFile && !commit)) fail('--list, --license and --commit go together')
if (!commit) {
  // Gitiles puts `)]}'` before its JSON.
  const log = await fetchText(`${REPOSITORY}/+log/refs/heads/main?format=JSON&n=1`)
  commit = JSON.parse(log.slice(log.indexOf('\n') + 1)).log?.[0]?.commit
}
if (typeof commit !== 'string' || !/^[0-9a-f]{40}$/.test(commit)) fail('the commit of Chromium is not known')

const list = listFile ? readFileSync(listFile, 'utf8') : await fetchFile(commit, LIST_PATH)
const license = licenseFile ? readFileSync(licenseFile, 'utf8') : await fetchFile(commit, 'LICENSE')
if (!license.includes('Redistribution and use in source and binary forms')) fail('the licence of Chromium is not the BSD one this copy was judged under: read it (docs/licences-tierces.md)')

const names = parsePreloadList(list)
const count = names.subdomains.length + names.exact.length
if (count < MIN_NAMES) fail(`the list has ${count} names, fewer than ${MIN_NAMES}: not written`)
const previous = (() => {
  try {
    return JSON.parse(readFileSync(join(out, 'SOURCES.json'), 'utf8')).names
  } catch {
    return undefined
  }
})()
if (!args.includes('--force') && typeof previous === 'number' && Math.abs(count - previous) > previous * MAX_CHANGE)
  fail(`the list went from ${previous} to ${count} names, more than ${MAX_CHANGE * 100} %: read the source, then run again with --force`)

const packed = {}
const files = {}
for (const kind of /** @type {const} */ (['subdomains', 'exact'])) {
  const bytes = packHosts(names[kind])
  const set = SafeSet.read(bytes)
  if (set === null || !names[kind].every((name) => set.has(name))) fail(`the packed ${kind} set does not read back`)
  packed[kind] = bytes
  files[`${kind}.bin`] = { names: set.size, sha256: sha256(bytes) }
}
const total = packed.subdomains.length + packed.exact.length
if (total > HSTS_PRELOAD_MAX_BYTES) fail(`the packed sets weigh ${total} bytes, more than the ${HSTS_PRELOAD_MAX_BYTES} allowed: not written`)

mkdirSync(out, { recursive: true })
const write = (name, data) => {
  writeFileSync(join(out, `${name}.tmp`), data)
  renameSync(join(out, `${name}.tmp`), join(out, name))
}
for (const kind of Object.keys(packed)) write(`${kind}.bin`, packed[kind])
write('LICENSE.txt', `The names packed in subdomains.bin and exact.bin come from the HSTS preload list of Chromium\n(${LIST_PATH}, see SOURCES.json), Copyright 2012 The Chromium Authors,\nunder the licence below.\n\n${license}`)
write(
  'SOURCES.json',
  `${JSON.stringify({ builtAt: new Date().toISOString().slice(0, 10), url: `${REPOSITORY}/+/${commit}/${LIST_PATH}`, commit, licence: 'BSD-3-Clause', sourceSha256: sha256(list), names: count, files }, null, 2)}\n`
)
console.log(`build-hsts-preload: ${out}: ${count} names of Chromium ${commit.slice(0, 12)}, ${total} bytes`)
