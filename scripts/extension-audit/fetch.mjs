// Downloads the extensions of extensions.json from the Chrome Web Store and unpacks them into a NEW folder outside the repository: their
// code belongs to their authors and is never copied into it. Writes index.json there (version, permissions, number of users).
//   node scripts/extension-audit/fetch.mjs [--into=<empty folder>]

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { options } from './engines.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const args = options(process.argv.slice(2))
const into = args.into ? resolve(args.into) : mkdtempSync(join(tmpdir(), 'extension-audit-sample-'))
if (into.startsWith(resolve(HERE, '../..'))) throw new Error('the extensions are never unpacked inside the repository')
mkdirSync(into, { recursive: true })
if (readdirSync(into).length > 0) throw new Error(`${into} is not empty`)

/** A CRX3 file: magic, version, length of a protobuf header, then a zip. The public key that matches the id is in the header. */
function openCrx(buffer, id) {
  if (buffer.toString('latin1', 0, 4) !== 'Cr24') throw new Error('not a CRX file')
  const header = buffer.subarray(12, 12 + buffer.readUInt32LE(8))
  const varint = (at) => {
    let value = 0
    let shift = 0
    let byte
    do {
      byte = header[at++]
      value += (byte & 0x7f) * 2 ** shift
      shift += 7
    } while (byte & 0x80)
    return [value, at]
  }
  const fields = (from, to) => {
    const out = []
    let at = from
    while (at < to) {
      const [tag, afterTag] = varint(at)
      const [length, start] = varint(afterTag)
      out.push({ number: Math.floor(tag / 8), start, end: start + length })
      at = start + length
    }
    return out
  }
  const idOf = (key) => [...createHash('sha256').update(key).digest('hex').slice(0, 32)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('')
  let key
  for (const proof of fields(0, header.length).filter((f) => f.number === 2 || f.number === 3))
    for (const field of fields(proof.start, proof.end).filter((f) => f.number === 1)) {
      const candidate = header.subarray(field.start, field.end)
      if (idOf(candidate) === id) key = candidate.toString('base64')
    }
  return { key, zip: buffer.subarray(12 + header.length) }
}

// The number of users is in the data the page of the store embeds: after the name, the rating, the count of ratings and the category.
async function usersOf(id) {
  const answer = await fetch(`https://chromewebstore.google.com/detail/${id}?hl=en`)
  const found = new RegExp(`"${id}","https://[^"]+","(?:\\\\.|[^"])*",[\\d.]+,\\d+,.{0,600}?\\],\\d,\\d,(\\d+),`).exec(await answer.text())
  if (!found) console.warn(`[audit] no number of users was read for ${id}`)
  return found ? Number(found[1]) : null
}

const index = []
const wanted = JSON.parse(readFileSync(join(HERE, 'extensions.json'), 'utf8')).filter((e) => !args.only || args.only.split(',').includes(e.id))
for (const extension of wanted) {
  try {
    const answer = await fetch(`https://clients2.google.com/service/update2/crx?response=redirect&prodversion=156.0&acceptformat=crx3&x=id%3D${extension.id}%26uc`)
    if (!answer.ok) throw new Error(`the store answered ${answer.status}`)
    const { key, zip } = openCrx(Buffer.from(await answer.arrayBuffer()), extension.id)
    const folder = join(into, extension.id)
    mkdirSync(folder)
    const archive = join(into, `${extension.id}.zip`)
    writeFileSync(archive, zip)
    const unzip = spawnSync('ditto', ['-x', '-k', archive, folder], { encoding: 'utf8' })
    if (unzip.status !== 0) throw new Error(`ditto: ${unzip.stderr}`)
    rmSync(archive)
    // An unpacked folder may not hold the signatures of the store; the key keeps the id the extension has in the store.
    rmSync(join(folder, '_metadata'), { recursive: true, force: true })
    const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8').replace(/^﻿/, ''))
    if (key) manifest.key = key
    writeFileSync(join(folder, 'manifest.json'), JSON.stringify(manifest))
    index.push({
      ...extension,
      version: manifest.version,
      manifestVersion: manifest.manifest_version,
      permissions: manifest.permissions ?? [],
      optional: manifest.optional_permissions ?? [],
      hosts: manifest.host_permissions ?? [],
      keys: Object.keys(manifest),
      users: await usersOf(extension.id)
    })
    console.log(`[audit] ${extension.name} ${manifest.version} (MV${manifest.manifest_version})`)
  } catch (error) {
    console.error(`[audit] ${extension.name} was not downloaded: ${error.message}`)
    index.push({ ...extension, failed: error.message })
  }
}
writeFileSync(join(into, 'index.json'), JSON.stringify(index, null, 1))
console.log(`[audit] into ${into}`)
