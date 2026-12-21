// Windows refuses to rename over a file another process holds open: the write of a data file waits for it instead of failing (durable-write.ts).
// The refusal is made up here (the file system of the machine running the test gives none): `renameSync` throws as many times as asked.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HELD_RENAME_WAITS_MS, replaceFileDurably } from './durable-write'
import { writeFileAtomic, writeFileAtomicAsync } from './persist'
import { nodeFolderFs } from './sync/mac-folder'
import { tempDir } from './temp-dir'

const refusal = vi.hoisted(() => ({ left: 0, code: 'EPERM', asked: 0 }))
vi.mock('node:fs', async (original) => {
  const real = await original<typeof import('node:fs')>()
  return {
    ...real,
    renameSync: (from: string, to: string): void => {
      refusal.asked++
      if (refusal.left > 0) {
        refusal.left--
        throw Object.assign(new Error(`${refusal.code}: operation not permitted, rename`), { code: refusal.code })
      }
      real.renameSync(from, to)
    }
  }
})

const platform = process.platform
const runOn = (name: NodeJS.Platform): void => void Object.defineProperty(process, 'platform', { value: name, configurable: true })

beforeEach(() => {
  Object.assign(refusal, { left: 0, code: 'EPERM', asked: 0 })
  runOn('win32')
})
afterEach(() => runOn(platform))

const fileWith = (text: string): string => {
  const path = join(tempDir('lucium-held-'), 'state.json')
  writeFileSync(path, text)
  return path
}

const writers: ReadonlyArray<[string, (path: string, text: string) => unknown]> = [
  ['writeFileAtomic', (path, text) => writeFileAtomic(path, text)],
  ['writeFileAtomicAsync', (path, text) => writeFileAtomicAsync(path, text, () => true)],
  ['replaceFileDurably', (path, text) => replaceFileDurably(path, text)],
  // The file of the synchronisation folder, which an antivirus or the client of a cloud folder may hold open on a PC.
  ['nodeFolderFs.write (the folder of the synchronisation)', (path, text) => nodeFolderFs.write(path, text)]
]

describe.each(writers)('%s over a file held open by another process (Windows)', (_name, write) => {
  it('waits for the file to be let go of, then puts the new text in place', async () => {
    const path = fileWith('old')
    refusal.left = 2
    await write(path, 'new')
    expect(readFileSync(path, 'utf8')).toBe('new')
    expect(refusal.asked).toBe(3)
  })

  it('gives up with the error once the waits are over, and keeps the file as it was', async () => {
    const path = fileWith('old')
    refusal.left = Number.POSITIVE_INFINITY
    await expect((async () => write(path, 'new'))()).rejects.toThrow('EPERM')
    expect(refusal.asked).toBe(HELD_RENAME_WAITS_MS.length + 1)
    expect(readFileSync(path, 'utf8')).toBe('old')
    expect(existsSync(`${path}.tmp`)).toBe(false)
    expect(existsSync(`${path}.tmp-async`)).toBe(false)
  })
})

describe('what is not waited for', () => {
  it('another system: the error is thrown at once', () => {
    const path = fileWith('old')
    runOn('darwin')
    refusal.left = 1
    expect(() => writeFileAtomic(path, 'new')).toThrow('EPERM')
    expect(refusal.asked).toBe(1)
  })

  it('another error on Windows: thrown at once', () => {
    const path = fileWith('old')
    Object.assign(refusal, { left: 1, code: 'ENOSPC' })
    expect(() => writeFileAtomic(path, 'new')).toThrow('ENOSPC')
    expect(refusal.asked).toBe(1)
  })

  it('a text that a newer write replaced during the wait is not put in place', async () => {
    const path = fileWith('newer')
    refusal.left = 1
    // Wanted at the first look, not any more once a wait has passed (a flush ran meanwhile).
    let looks = 0
    await expect(writeFileAtomicAsync(path, 'older', () => ++looks === 1)).resolves.toBe(false)
    expect(readFileSync(path, 'utf8')).toBe('newer')
    expect(existsSync(`${path}.tmp-async`)).toBe(false)
  })
})
