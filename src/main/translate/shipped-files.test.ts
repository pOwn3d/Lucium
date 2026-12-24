import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { constants, zstdCompressSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
// The build side of the shipped models: scripts/translation-models.cjs, electron-builder.yml and after-pack.

const { bundledProblems, fetchBundled } = createRequire(import.meta.url)('../../../scripts/translation-models.cjs') as {
  bundledProblems(dir: string, list: unknown): string[]
  fetchBundled(dir: string, list: unknown, fetchFile: (url: string) => Promise<Response>): Promise<void>
}

const sha = (data: string | Buffer): string => createHash('sha256').update(data).digest('hex')
const dirs: string[] = []
const tmp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'lucium-models-'))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const packed = (data: string) => zstdCompressSync(Buffer.from(data))
const entry = (name: string, data: string) => ({
  name,
  size: data.length,
  sha256: sha(data),
  url: `https://firefox-settings-attachments.cdn.mozilla.net/x/${name}.zst`,
  transfer: { encoding: 'zstd', size: packed(data).length, sha256: sha(packed(data)) }
})
const list = { runtime: { version: '4.0', file: entry('bergamot-translator.wasm', 'WASM') }, packs: [{ from: 'fr', to: 'en', version: '3.0', files: [{ role: 'model', ...entry('model.bin', 'MODEL') }] }] }
const server = (bodies: Record<string, string>) => vi.fn(async (url: string) => new Response(new Uint8Array(packed(bodies[url.split('/').at(-1)!.replace('.zst', '')]!))))

describe('the translation files a build carries', () => {
  it('are fetched, checked and not fetched again', async () => {
    const dir = tmp()
    const fetchFile = server({ 'bergamot-translator.wasm': 'WASM', 'model.bin': 'MODEL' })
    await fetchBundled(dir, list, fetchFile)
    expect(readFileSync(join(dir, 'fr-en', 'model.bin'), 'utf8')).toBe('MODEL')
    expect(bundledProblems(dir, list)).toEqual([])
    await fetchBundled(dir, list, fetchFile)
    expect(fetchFile).toHaveBeenCalledTimes(2)
  })

  it('stop the build when one byte differs, or one is missing', async () => {
    const dir = tmp()
    await fetchBundled(dir, list, server({ 'bergamot-translator.wasm': 'WASM', 'model.bin': 'MODEL' }))
    writeFileSync(join(dir, 'fr-en', 'model.bin'), 'MODEl')
    rmSync(join(dir, 'bergamot', 'bergamot-translator.wasm'))
    expect(bundledProblems(dir, list)).toEqual(['bergamot/bergamot-translator.wasm: missing', 'fr-en/model.bin: fingerprint'])
  })

  it('are refused when the server answers something else, and nothing is written', async () => {
    const dir = tmp()
    await expect(fetchBundled(dir, list, server({ 'bergamot-translator.wasm': 'WASm', 'model.bin': 'MODEL' }))).rejects.toThrow('bergamot-translator.wasm')
    expect(bundledProblems(dir, list)).toContain('bergamot/bergamot-translator.wasm: missing')
    await expect(fetchBundled(dir, list, async () => new Response('', { status: 404 }))).rejects.toThrow('404')
  })

  it('are refused when what travels is not what is pinned, even if it unpacks to the right file', async () => {
    const recompressed = vi.fn(async () => new Response(new Uint8Array(zstdCompressSync(Buffer.from('WASM'), { params: { [constants.ZSTD_c_checksumFlag]: 1 } }))))
    await expect(fetchBundled(tmp(), list, recompressed)).rejects.toThrow('what arrived is not what is pinned')
  })

  it('are put in the package of the three systems, and checked there', () => {
    const read = (name: string): string => readFileSync(new URL(`../../../${name}`, import.meta.url), 'utf8')
    const builder = read('electron-builder.yml')
    expect(builder).toContain('beforePack: scripts/before-pack.cjs')
    // In the list of every system, not in the one of a system.
    expect(builder.slice(builder.indexOf('\nextraResources:'), builder.indexOf('\nasarUnpack:'))).toContain('- from: out-models/translation\n    to: translation\n')
  })
})
