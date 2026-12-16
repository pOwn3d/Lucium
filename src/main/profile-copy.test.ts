import { constants, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { copyFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyProfile } from './profile-copy'
import { PROFILE_COPY_MARKER } from '@shared/profile-copy'
import { chmodSync } from 'node:fs'

let root: string
let dataDir: string
let copiesDir: string
const lines: string[] = []
const plenty = async (): Promise<number> => 1e12

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lucium-profile-copy-'))
  dataDir = join(root, 'Lucium')
  copiesDir = join(root, 'lucium-profile-backups')
  mkdirSync(join(dataDir, 'Local Storage'), { recursive: true })
  mkdirSync(join(dataDir, 'GPUCache'), { recursive: true })
  writeFileSync(join(dataDir, 'state.json'), '{"tabs":[1]}')
  writeFileSync(join(dataDir, 'Cookies'), 'cookie-bytes')
  writeFileSync(join(dataDir, 'Local Storage', 'leveldb'), 'ls')
  writeFileSync(join(dataDir, 'GPUCache', 'data_0'), 'x'.repeat(1000))
  lines.length = 0
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

const made = (name: string): void => {
  mkdirSync(join(copiesDir, name), { recursive: true })
  writeFileSync(join(copiesDir, name, PROFILE_COPY_MARKER), '')
}

const run = (extra: Partial<Parameters<typeof copyProfile>[0]> = {}, day = 6) =>
  copyProfile({ dataDir, copiesDir, version: '1.1.17', now: () => new Date(2026, 11, day, 10, 0, 0), freeBytes: plenty, log: (line) => lines.push(line), ...extra })

describe('copyProfile', () => {
  it('copies the data into a dated folder, without the caches, owner-only', async () => {
    const outcome = await run()
    expect(outcome.kind).toBe('copied')
    const folder = join(copiesDir, '20261206-100000-1.1.17')
    expect(readFileSync(join(folder, 'state.json'), 'utf8')).toBe('{"tabs":[1]}')
    expect(readFileSync(join(folder, 'Cookies'), 'utf8')).toBe('cookie-bytes')
    expect(readFileSync(join(folder, 'Local Storage', 'leveldb'), 'utf8')).toBe('ls')
    expect(existsSync(join(folder, 'GPUCache'))).toBe(false)
    expect(existsSync(join(folder, PROFILE_COPY_MARKER))).toBe(true)
    // The profile itself is untouched.
    expect(readFileSync(join(dataDir, 'state.json'), 'utf8')).toBe('{"tabs":[1]}')
  })

  // POSIX modes only: Windows does not apply them (there the copy has the access rights of the folder that holds it).
  it.skipIf(process.platform === 'win32')('makes the copies folder and the copy owner-only', async () => {
    await run()
    expect(statSync(copiesDir).mode & 0o077).toBe(0)
    expect(statSync(join(copiesDir, '20261206-100000-1.1.17')).mode & 0o077).toBe(0)
  })

  it.skipIf(process.platform === 'win32')('makes the folders inside the copy owner-only too', async () => {
    mkdirSync(join(dataDir, 'Local Storage', 'deeper'))
    await run()
    const folder = join(copiesDir, '20261206-100000-1.1.17')
    expect(statSync(join(folder, 'Local Storage')).mode & 0o077).toBe(0)
    expect(statSync(join(folder, 'Local Storage', 'deeper')).mode & 0o077).toBe(0)
  })

  it('never copies the index of private windows, which earlier versions wrote', async () => {
    const privates = ['page-index-private.json', 'page-index-private.json.corrupt-2026', 'page-index-private.json.tmp-async']
    for (const name of [...privates, 'page-index.json']) writeFileSync(join(dataDir, name), '[]')
    await run()
    const copied = readdirSync(join(copiesDir, '20261206-100000-1.1.17'))
    expect(copied.filter((name) => name.startsWith('page-index'))).toEqual(['page-index.json'])
  })

  it('writes no content of the profile in the log', async () => {
    await run()
    expect(lines.join('\n')).not.toContain('cookie-bytes')
    expect(lines.join('\n')).not.toContain('"tabs"')
  })

  it('makes no copy over the size limit, and says why', async () => {
    const outcome = await run({ maxBytes: 10 })
    expect(outcome).toMatchObject({ kind: 'skipped' })
    expect(existsSync(copiesDir)).toBe(false)
    expect(lines.join('\n')).toMatch(/larger than 10 bytes/)
  })

  it('makes no copy when the volume has less than twice the room', async () => {
    const outcome = await run({ freeBytes: async () => 10 })
    expect(outcome).toMatchObject({ kind: 'skipped' })
    expect(readdirSync(copiesDir)).toEqual([])
  })

  it('keeps only the newest copies, and removes nothing that is not a copy', async () => {
    writeFileSync(join(root, 'x'), '')
    mkdirSync(copiesDir)
    made('20261201-100000-1.1.15')
    made('20261203-100000-1.1.16')
    mkdirSync(join(copiesDir, 'mine'))
    writeFileSync(join(copiesDir, 'notes.txt'), 'keep me')
    await run()
    expect(readdirSync(copiesDir).sort()).toEqual(['20261203-100000-1.1.16', '20261206-100000-1.1.17', 'mine', 'notes.txt'])
  })

  it('keeps the old copies when the new one fails', async () => {
    mkdirSync(copiesDir)
    mkdirSync(join(copiesDir, '20261201-100000-1.1.15'))
    mkdirSync(join(copiesDir, '20261203-100000-1.1.16'))
    const outcome = await run({ dataDir: join(root, 'missing') })
    expect(outcome.kind).toBe('skipped')
    expect(readdirSync(copiesDir).sort()).toEqual(['20261201-100000-1.1.15', '20261203-100000-1.1.16'])
  })

  it('never follows a link: neither copies its target nor removes through it', async () => {
    const outside = join(root, 'outside')
    mkdirSync(outside)
    writeFileSync(join(outside, 'secret.txt'), 'outside data')
    symlinkSync(outside, join(dataDir, 'linked'))
    mkdirSync(copiesDir)
    symlinkSync(outside, join(copiesDir, '20261201-100000-1.1.15'))
    made('20261203-100000-1.1.16')
    await run()
    expect(existsSync(join(copiesDir, '20261206-100000-1.1.17', 'linked'))).toBe(false)
    expect(readFileSync(join(outside, 'secret.txt'), 'utf8')).toBe('outside data')
    expect(lstatSync(join(copiesDir, '20261201-100000-1.1.15')).isSymbolicLink()).toBe(true)
  })

  it('does not count what a link points at toward the size limit', async () => {
    const outside = join(root, 'big')
    mkdirSync(outside)
    writeFileSync(join(outside, 'huge'), 'x'.repeat(5000))
    symlinkSync(outside, join(dataDir, 'linked'))
    expect((await run({ maxBytes: 2000 })).kind).toBe('copied')
  })

  it('refuses a copies folder that is a link', async () => {
    const outside = join(root, 'elsewhere')
    mkdirSync(outside)
    symlinkSync(outside, copiesDir)
    const outcome = await run()
    expect(outcome.kind).toBe('skipped')
    expect(readdirSync(outside)).toEqual([])
  })

  it('refuses a copies folder inside the profile', async () => {
    const outcome = await run({ copiesDir: join(dataDir, 'copies') })
    expect(outcome.kind).toBe('skipped')
    expect(existsSync(join(dataDir, 'copies'))).toBe(false)
  })

  it('removes an unfinished copy left by a crash, and leaves no half copy when the copy fails', async () => {
    mkdirSync(copiesDir)
    mkdirSync(join(copiesDir, '20261205-100000-1.1.16.partial'))
    writeFileSync(join(copiesDir, '20261205-100000-1.1.16.partial', 'half-copied'), 'x')
    await run()
    expect(readdirSync(copiesDir)).toEqual(['20261206-100000-1.1.17'])
  })

  it('does not replace a copy that already has the name', async () => {
    await run()
    writeFileSync(join(dataDir, 'state.json'), 'newer')
    const outcome = await run()
    expect(outcome.kind).toBe('skipped')
    expect(readFileSync(join(copiesDir, '20261206-100000-1.1.17', 'state.json'), 'utf8')).toBe('{"tabs":[1]}')
  })

  it('never purges the copy it has just made, even when the clock is set back', async () => {
    made('20261205-100000-1.1.16')
    made('20261204-100000-1.1.15')
    await run({}, 1)
    expect(readdirSync(copiesDir)).toContain('20261201-100000-1.1.17')
  })

  it('purges only a folder that holds the marker: a folder of the same name made by hand stays', async () => {
    mkdirSync(join(copiesDir, '20240101-000000-x'), { recursive: true })
    writeFileSync(join(copiesDir, '20240101-000000-x', 'mine.txt'), 'keep')
    made('20261203-100000-1.1.16')
    made('20261204-100000-1.1.16')
    await run()
    expect(readFileSync(join(copiesDir, '20240101-000000-x', 'mine.txt'), 'utf8')).toBe('keep')
    expect(existsSync(join(copiesDir, '20261203-100000-1.1.16'))).toBe(false)
    expect(existsSync(join(copiesDir, '20261206-100000-1.1.17', PROFILE_COPY_MARKER))).toBe(true)
  })

  it('does not purge a hand-made folder named like a copy, with or without .partial, that holds no marker and is not a strict unfinished name', async () => {
    mkdirSync(join(copiesDir, '20240101-000000-x'), { recursive: true })
    mkdirSync(join(copiesDir, 'notes.partial'), { recursive: true })
    writeFileSync(join(copiesDir, 'notes.partial', 'mine.txt'), 'keep')
    await run()
    expect(existsSync(join(copiesDir, '20240101-000000-x'))).toBe(true)
    expect(readFileSync(join(copiesDir, 'notes.partial', 'mine.txt'), 'utf8')).toBe('keep')
  })

  it.skipIf(process.platform === 'win32')('brings an existing copies folder with loose modes back to owner-only', async () => {
    mkdirSync(copiesDir)
    chmodSync(copiesDir, 0o755)
    await run()
    expect(statSync(copiesDir).mode & 0o077).toBe(0)
  })
})

// What Windows does to a file Lucium holds open: stood in, so that it runs on every system.
describe('copyProfile when the system refuses a file', () => {
  const folderName = '20261206-100000-1.1.17'
  const failing = (code: string, ...names: string[]) => async (from: string, to: string): Promise<void> => {
    if (names.some((name) => from.endsWith(name))) {
      // Cut short: some bytes are there already when the refusal comes.
      writeFileSync(to, 'half')
      throw Object.assign(new Error(`${code}: ${from}`), { code })
    }
    await copyFile(from, to, constants.COPYFILE_EXCL)
  }

  beforeEach(() => {
    mkdirSync(join(dataDir, 'Network'))
    writeFileSync(join(dataDir, 'Network', 'Cookies'), 'held')
  })

  it.each(['EBUSY', 'EPERM', 'EACCES', 'UNKNOWN'])('copies the rest on %s, leaves no half file, and says what is missing', async (code) => {
    const outcome = await run({ copyFile: failing(code, join('Network', 'Cookies')) })
    expect(outcome).toMatchObject({ kind: 'copied', missing: ['Network/Cookies'] })
    const folder = join(copiesDir, folderName)
    expect(readFileSync(join(folder, 'state.json'), 'utf8')).toBe('{"tabs":[1]}')
    expect(existsSync(join(folder, 'Network', 'Cookies'))).toBe(false)
    expect(readFileSync(join(folder, PROFILE_COPY_MARKER), 'utf8')).toContain('Network/Cookies')
    expect(lines.join('\n')).toMatch(/1 could not be read and are not in it/)
    // The paths may name sites: they are in the marker, not in the log.
    expect(lines.join('\n')).not.toContain('Network')
  })

  it.each(['ENOSPC', 'EIO'])('makes no copy at all on %s', async (code) => {
    const outcome = await run({ copyFile: failing(code, 'state.json') })
    expect(outcome.kind).toBe('skipped')
    expect(readdirSync(copiesDir)).toEqual([])
  })

  it('makes no copy when not one file could be read', async () => {
    const outcome = await run({ copyFile: failing('EBUSY', '') })
    expect(outcome.kind).toBe('skipped')
    expect(readdirSync(copiesDir)).toEqual([])
  })

  it('leaves out a folder it cannot list, but never the profile folder itself', async () => {
    const refuse = (what: string) => async (folder: string) => {
      if (folder === what) throw Object.assign(new Error('EPERM'), { code: 'EPERM' })
      return readdir(folder)
    }
    expect(await run({ list: refuse(join(dataDir, 'Network')) })).toMatchObject({ kind: 'copied', missing: ['Network'] })
    // The reason is the system's own: a profile that cannot be listed is not « a copy with nothing in it ».
    expect(await run({ list: refuse(join(dataDir, '')) }, 7)).toEqual({ kind: 'skipped', reason: 'EPERM' })
  })

  it('does not call missing a file that went away meanwhile', async () => {
    const outcome = await run({ list: async (folder) => [...(await readdir(folder)), ...(folder === join(dataDir, '') ? ['journal-gone'] : [])] })
    expect(outcome).toMatchObject({ kind: 'copied', missing: [] })
    const vanishing = async (from: string, to: string): Promise<void> => {
      if (from.endsWith('Cookies')) rmSync(from)
      await copyFile(from, to, constants.COPYFILE_EXCL)
    }
    expect(await run({ copyFile: vanishing }, 7)).toMatchObject({ kind: 'copied', missing: [] })
  })

  it('keeps the last copy that has the profile files when the new ones lack them', async () => {
    await run({}, 1)
    await run({ copyFile: failing('EBUSY', 'state.json') }, 2)
    await run({ copyFile: failing('EBUSY', 'state.json') }, 3)
    expect(readdirSync(copiesDir).sort()).toEqual(['20261201-100000-1.1.17', '20261203-100000-1.1.17'])
  })

  // A junction on Windows (no privilege needed there), a folder link elsewhere.
  it('never follows a junction', async () => {
    const outside = join(root, 'outside')
    mkdirSync(outside)
    writeFileSync(join(outside, 'secret.txt'), 'outside data')
    symlinkSync(outside, join(dataDir, 'junction'), 'junction')
    await run()
    expect(existsSync(join(copiesDir, folderName, 'junction'))).toBe(false)
  })
})
