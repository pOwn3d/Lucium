import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { VaultError, writePrivateFile } from './password-vault'

// The check of the vault's file on each system, with a disk that reports every file as readable by all and ignores chmod: what Windows always
// answers, and what a Linux folder on a foreign filesystem (a FAT key, a share) does.
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  return {
    ...fs,
    chmodSync: () => undefined,
    statSync: ((path: string) => Object.assign(fs.statSync(path), { mode: 0o100666 })) as typeof fs.statSync
  }
})

const dir = mkdtempSync(join(tmpdir(), 'lucium-vault-platform-'))
afterEach(() => rmSync(join(dir, 'vault'), { force: true }))

describe('the file of the vault on a disk that keeps no mode', () => {
  it('is refused on linux, where the mode is what keeps it private', () => {
    expect(() => writePrivateFile(join(dir, 'vault'), 'sealed', { platform: 'linux' })).toThrow(new VaultError('write', 'the file is not private'))
  })

  it('is written on win32, which has no such mode', () => {
    writePrivateFile(join(dir, 'vault'), 'sealed', { platform: 'win32' })
    expect(readFileSync(join(dir, 'vault'), 'utf8')).toBe('sealed')
  })
})
