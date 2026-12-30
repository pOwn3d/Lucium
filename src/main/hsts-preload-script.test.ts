// scripts/build-hsts-preload.mjs, read from files (no network): what it writes, and what it refuses to write.

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

const script = resolve(__dirname, '../../scripts/build-hsts-preload.mjs')
const COMMIT = 'a'.repeat(40)
const LICENSE = 'Redistribution and use in source and binary forms, with or without modification'

const listOf = (count: number): string =>
  `// comment\n{ "entries": [\n${Array.from({ length: count }, (_, i) => `{ "name": "h${i}.example", "mode": "force-https", "include_subdomains": ${i > 0} }`).join(',\n')}\n] }\n`

function build(options: { count?: number; license?: string; commit?: string; previous?: number; flags?: string[] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hsts-script-'))
  const out = join(dir, 'out')
  writeFileSync(join(dir, 'list.json'), listOf(options.count ?? 50_000))
  writeFileSync(join(dir, 'LICENSE'), options.license ?? LICENSE)
  if (options.previous !== undefined) {
    mkdirSync(out)
    writeFileSync(join(out, 'SOURCES.json'), JSON.stringify({ names: options.previous }))
  }
  const run = spawnSync(process.execPath, [script, '--list', join(dir, 'list.json'), '--license', join(dir, 'LICENSE'), '--commit', options.commit ?? COMMIT, '--out', out, ...(options.flags ?? [])], { encoding: 'utf8' })
  return { status: run.status, stderr: run.stderr, out, wrote: existsSync(join(out, 'subdomains.bin')) }
}

describe('the script that copies the preload list', () => {
  it('writes the two sets, the licence and where they come from', () => {
    const { status, stderr, out } = build()
    expect(stderr).toBe('')
    expect(status).toBe(0)
    expect(JSON.parse(readFileSync(join(out, 'SOURCES.json'), 'utf8'))).toMatchObject({ commit: COMMIT, licence: 'BSD-3-Clause', names: 50_000, files: { 'exact.bin': { names: 1 }, 'subdomains.bin': { names: 49_999 } } })
    expect(readFileSync(join(out, 'LICENSE.txt'), 'utf8')).toContain(LICENSE)
  }, 60_000)

  it.each([
    ['a list that is too short', { count: 49_999 }, 'fewer than 50000'],
    ['another licence', { license: 'All rights reserved' }, 'not the BSD one'],
    ['a commit that is not one', { commit: 'main' }, 'commit of Chromium is not known'],
    ['a list that shrank by more than 20 %', { previous: 70_000 }, 'more than 20 %'],
    ['sets heavier than the bound', { count: 260_000 }, 'more than the 2000000 allowed']
  ])('writes nothing for %s', (_, options, reason) => {
    const { status, stderr, wrote } = build(options)
    expect(stderr).toContain(reason)
    expect(status).toBe(1)
    expect(wrote).toBe(false)
  }, 60_000)

  it('takes a large change a person asked for with --force', () => {
    expect(build({ previous: 70_000, flags: ['--force'] }).status).toBe(0)
  }, 60_000)

  it('refuses files without their commit: it would not say what was copied', () => {
    const run = spawnSync(process.execPath, [script, '--list', 'x'], { encoding: 'utf8' })
    expect(run.stderr).toContain('go together')
    expect(run.status).toBe(1)
  })
})

// The download, with `fetch` replaced before the script runs: what is asked, and what is refused. No network.
describe('the download of the preload list', () => {
  function download(answers: string) {
    const dir = mkdtempSync(join(tmpdir(), 'hsts-fetch-'))
    const out = join(dir, 'out')
    writeFileSync(join(dir, 'list.json'), listOf(50_000))
    writeFileSync(
      join(dir, 'fetch.mjs'),
      `import { readFileSync } from 'node:fs'
const file = (text) => new Response(Buffer.from(text).toString('base64'))
globalThis.fetch = async (url, options) => {
  console.log('GET', url, options.redirect)
  ${answers}
  if (url.includes('+log')) return new Response(")]}'\\n" + JSON.stringify({ log: [{ commit: '${COMMIT}' }] }))
  if (url.includes('/LICENSE?')) return file('${LICENSE}')
  return file(readFileSync(${JSON.stringify(join(dir, 'list.json'))}, 'utf8'))
}
`
    )
    const run = spawnSync(process.execPath, ['--import', pathToFileURL(join(dir, 'fetch.mjs')).href, script, '--out', out], { encoding: 'utf8' })
    return { status: run.status, stdout: run.stdout, stderr: run.stderr, out }
  }

  it('takes the list and the licence of the head of main of Chromium, at that one commit, following no redirect', () => {
    const { status, stdout, out } = download('')
    expect(status).toBe(0)
    const root = 'https://chromium.googlesource.com/chromium/src'
    expect(stdout.split('\n').filter((line) => line.startsWith('GET'))).toEqual([
      `GET ${root}/+log/refs/heads/main?format=JSON&n=1 error`,
      `GET ${root}/+/${COMMIT}/net/http/transport_security_state_static.json?format=TEXT error`,
      `GET ${root}/+/${COMMIT}/LICENSE?format=TEXT error`
    ])
    expect(JSON.parse(readFileSync(join(out, 'SOURCES.json'), 'utf8'))).toMatchObject({ commit: COMMIT, names: 50_000 })
  }, 60_000)

  it.each([
    ['an answer that is not 200', "if (url.includes('.json')) return new Response('', { status: 429 })", 'answered 429'],
    ['a download larger than the bound', "if (url.includes('.json')) return new Response(new Uint8Array(40_000_001))", 'larger than 40000000 bytes']
  ])('writes nothing for %s', (_, answers, reason) => {
    const { status, stderr, out } = download(answers)
    expect(stderr).toContain(reason)
    expect(status).toBe(1)
    expect(existsSync(join(out, 'subdomains.bin'))).toBe(false)
  }, 60_000)
})
