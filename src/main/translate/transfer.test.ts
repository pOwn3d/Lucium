import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ATTACHMENTS_HOST, type TransferFile } from '@shared/translate-local'
import { partialPath, transferFile } from './transfer'

// What the transfer writes, counted at the file handles: a check of a size after the fact cannot tell a file stopped at its size from a file written
// whole and refused afterwards (a bomb that filled the disk first).
const written = new Map<string, number>()
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...real,
    open: async (...args: Parameters<typeof real.open>) => {
      const handle = await real.open(...args)
      const path = String(args[0])
      const write = handle.write.bind(handle) as (data: Uint8Array) => Promise<unknown>
      ;(handle as unknown as { write: (data: Uint8Array) => Promise<unknown> }).write = async (data: Uint8Array) => {
        written.set(path, (written.get(path) ?? 0) + data.byteLength)
        return write(data)
      }
      return handle
    }
  }
})

const sha = (data: Uint8Array): string => createHash('sha256').update(data).digest('hex')
const dirs: string[] = []
afterEach(() => {
  vi.restoreAllMocks()
  written.clear()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('decompressing a file', () => {
  it('stops writing at the size the record gives, however much the compressed file holds', async () => {
    const root = mkdtempSync(join(tmpdir(), 'lucium-transfer-'))
    dirs.push(root)
    const bomb = zstdCompressSync(Buffer.alloc(64 * 1024 * 1024))
    const file: TransferFile = { name: 'model.bin', size: 1000, sha256: 'a'.repeat(64), url: `https://${ATTACHMENTS_HOST}/x.zst`, transfer: { encoding: 'zstd', size: bomb.length, sha256: sha(bomb) } }
    const into = join(root, 'model.bin')
    const result = await transferFile(file, into, {
      fetch: async () => new Response(new Uint8Array(bomb), { status: 200 }),
      signal: new AbortController().signal,
      partialDir: join(root, '.partial')
    })
    expect(result).toEqual({ ok: false, reason: 'size' })
    // Less than one chunk of the decompressor beyond nothing: never the 64 MB the bomb would give.
    expect(written.get(into) ?? 0).toBeLessThanOrEqual(file.size)
    expect(readdirSync(root)).toEqual(['.partial'])
  })
})

describe('cancelling a body nobody wants any more', () => {
  const BOOM = 'the stream is already gone'
  /** A body that gives `bytes` and then waits, and whose cancellation fails. */
  const stubborn = (bytes = 0): ReadableStream<Uint8Array> =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        if (bytes > 0) controller.enqueue(new Uint8Array(bytes))
      },
      cancel() {
        throw new Error(BOOM)
      }
    })

  const setup = () => {
    const root = mkdtempSync(join(tmpdir(), 'lucium-transfer-'))
    dirs.push(root)
    const file: TransferFile = { name: 'model.bin', size: 1000, sha256: 'b'.repeat(64), url: `https://${ATTACHMENTS_HOST}/model.bin` }
    const partialDir = join(root, '.partial')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const run = (response: Response) => transferFile(file, join(root, 'model.bin'), { fetch: async () => response, signal: new AbortController().signal, partialDir })
    return { file, partialDir, warn, run }
  }
  const said = (warn: ReturnType<typeof setup>['warn']): string => warn.mock.calls.map((call) => call.join(' ')).join('\n')

  it('says why it could not cancel the body of an answer that is not a file, and the outcome stands', async () => {
    const { file, warn, run } = setup()
    await expect(run(new Response(stubborn(), { status: 404 }))).resolves.toEqual({ ok: false, reason: 'http 404' })
    expect(said(warn)).toContain(`[translate] could not cancel the body of ${file.url} (http 404): ${BOOM}`)
  })

  it('says it for a body that declares more than the plan says, and the outcome stands', async () => {
    const { file, warn, run } = setup()
    await expect(run(new Response(stubborn(), { status: 200, headers: { 'content-length': '5000' } }))).resolves.toEqual({ ok: false, reason: 'size' })
    expect(said(warn)).toContain(`could not cancel the body of ${file.url} (size): ${BOOM}`)
  })

  it('says it for a continuation that does not go on where the partial file stopped, and the outcome stands', async () => {
    const { file, partialDir, warn, run } = setup()
    mkdirSync(partialDir, { recursive: true })
    writeFileSync(partialPath(partialDir, file), Buffer.alloc(10))
    await expect(run(new Response(stubborn(), { status: 206, headers: { 'content-range': 'bytes 0-99/1000' } }))).resolves.toEqual({ ok: false, reason: 'range' })
    expect(said(warn)).toContain(`could not cancel the body of ${file.url} (range): ${BOOM}`)
  })

  it('says it at the end of a read that stopped on more bytes than the plan says, and the outcome stands', async () => {
    const { file, warn, run } = setup()
    await expect(run(new Response(stubborn(2000), { status: 200 }))).resolves.toEqual({ ok: false, reason: 'size' })
    expect(said(warn)).toContain(`could not cancel the body of ${file.url} (end of read): ${BOOM}`)
  })
})

describe('a body that goes silent', () => {
  it('ends the transfer instead of waiting for ever', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const root = mkdtempSync(join(tmpdir(), 'lucium-transfer-'))
    dirs.push(root)
    const file: TransferFile = { name: 'model.bin', size: 10, sha256: 'a'.repeat(64), url: `https://${ATTACHMENTS_HOST}/x` }
    await expect(
      transferFile(file, join(root, 'model.bin'), {
        fetch: async () => new Response(new ReadableStream({ start: () => undefined }), { status: 200 }),
        signal: new AbortController().signal,
        partialDir: join(root, '.partial'),
        idleMs: 20
      })
    ).rejects.toThrow(/nothing received/)
  })
})
