// The translation files a package carries (electron-builder.yml `extraResources`, out-models/translation → resources/translation): the engine's binary
// and the French ↔ English models, as src/main/translate/bundled.json pins them. They are not kept in git (some 79 MB): a build fetches them from
// Mozilla's attachments server once, checks size and SHA-256 (of what travels, then of the file), and stops on any difference.
const { createHash } = require('node:crypto')
const { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } = require('node:fs')
const { dirname, join } = require('node:path')
const { zstdDecompressSync } = require('node:zlib')

const LIST = require('../src/main/translate/bundled.json')
const HOST = 'firefox-settings-attachments.cdn.mozilla.net'

/** Every file, with its path in the folder: the layout of the pack store (`bergamot/`, `<from>-<to>/`). */
const bundledFiles = (list) => [
  { path: `bergamot/${list.runtime.file.name}`, ...list.runtime.file },
  ...list.packs.flatMap((pack) => pack.files.map((file) => ({ path: `${pack.from}-${pack.to}/${file.name}`, ...file })))
]

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** What is wrong with one file on the disk, or null. */
function fileProblem(dir, file) {
  const path = join(dir, file.path)
  if (!existsSync(path)) return 'missing'
  if (statSync(path).size !== file.size) return 'size'
  return sha256(readFileSync(path)) === file.sha256 ? null : 'fingerprint'
}

/** What is wrong with a folder of translation files; empty when it carries exactly what is pinned. */
const bundledProblems = (dir, list = LIST) =>
  bundledFiles(list).flatMap((file) => {
    const problem = fileProblem(dir, file)
    return problem ? [`${file.path}: ${problem}`] : []
  })

/** Fetches the files that are not there as pinned. Nothing is written that does not match. */
async function fetchBundled(dir, list = LIST, fetchFile = fetch) {
  for (const file of bundledFiles(list)) {
    if (fileProblem(dir, file) === null) continue
    const url = new URL(file.url)
    if (url.protocol !== 'https:' || url.hostname !== HOST) throw new Error(`translation files: ${file.path} is not on ${HOST}`)
    const response = await fetchFile(file.url, { redirect: 'error', credentials: 'omit' })
    if (!response.ok) throw new Error(`translation files: ${file.path}: the server answered ${response.status}`)
    const packed = Buffer.from(await response.arrayBuffer())
    if (packed.length !== file.transfer.size || sha256(packed) !== file.transfer.sha256) throw new Error(`translation files: ${file.path}: what arrived is not what is pinned`)
    const bytes = zstdDecompressSync(packed, { maxOutputLength: file.size })
    if (bytes.length !== file.size || sha256(bytes) !== file.sha256) throw new Error(`translation files: ${file.path}: the file is not the one pinned`)
    const path = join(dir, file.path)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(`${path}.partial`, bytes)
    renameSync(`${path}.partial`, path)
    console.log(`translation files: ${file.path} fetched (${packed.length} bytes, ${bytes.length} on disk)`)
  }
}

module.exports = { bundledProblems, fetchBundled }
