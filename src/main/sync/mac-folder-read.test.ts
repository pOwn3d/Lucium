// The reading of one file of the shared folder by the real disk (`nodeFolderFs.read`): its two bounds, each on its own. The first is the size the look gave (`fstat`), the
// second the bytes the file really gives when it is read; a file that grows between the two is the one only the second stops, and the test makes the look lie to show it.

import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { tempDir } from '../temp-dir'
import { nodeFolderFs } from './mac-folder'

const look = vi.hoisted(() => ({ size: null as number | null, noFollowFlag: true }))
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  // The look at the open file says `look.size` bytes while a test wants it to: the file grew, or was swapped, after it.
  // `constants.O_NOFOLLOW` is undefined on Windows: `look.noFollowFlag` false plays that system on any machine (as durable-write-no-follow.test.ts does).
  const constants = { ...actual.constants, get O_NOFOLLOW() { return look.noFollowFlag ? actual.constants.O_NOFOLLOW : undefined } }
  return { ...actual, constants, fstatSync: (fd: number) => (look.size === null ? actual.fstatSync(fd) : Object.assign(Object.create(actual.fstatSync(fd) as object) as object, { size: look.size })) }
})

afterEach(() => void Object.assign(look, { size: null, noFollowFlag: true }))

const fileOf = (bytes: number | Buffer): string => {
  const dir = tempDir('lucium-folder-read-')
  const path = join(dir, 'lucium-sync-mac-b.json')
  writeFileSync(path, typeof bytes === 'number' ? Buffer.alloc(bytes, 0x78) : bytes)
  return path
}

describe('the reading of a file of the folder', () => {
  it('gives the bytes of a file within the bound, and nothing for an empty one', () => {
    const read = nodeFolderFs.read(fileOf(Buffer.from('{"a":1}\n')), 1000)
    expect(read).toEqual({ ok: true, bytes: Buffer.from('{"a":1}\n') })
    expect(nodeFolderFs.read(fileOf(0), 1000)).toEqual({ ok: true, bytes: Buffer.alloc(0) })
  })

  it('refuses a file heavier than the bound from its size alone, without reading it', () => {
    expect(nodeFolderFs.read(fileOf(5000), 1000)).toEqual({ ok: false, reason: 'too-large' })
    // Exactly the bound is allowed.
    expect(nodeFolderFs.read(fileOf(1000), 1000)).toMatchObject({ ok: true })
  })

  it('refuses a file that gives more than its size said when it is read (it grew since the look): never the bytes of a file heavier than what was checked', () => {
    const path = fileOf(5000)
    look.size = 100
    expect(nodeFolderFs.read(path, 1000)).toEqual({ ok: false, reason: 'too-large' })
    // Even when the bound itself would have allowed it.
    expect(nodeFolderFs.read(path, 10_000)).toEqual({ ok: false, reason: 'too-large' })
  })

  it('holds in memory what the file weighs, not what a file may weigh: a hostile file costs its own size', () => {
    const path = fileOf(10)
    const alloc = vi.spyOn(Buffer, 'alloc')
    expect(nodeFolderFs.read(path, 48 * 1024 * 1024)).toMatchObject({ ok: true })
    // The size of the file and one byte more, to see whether it gives more.
    expect(Math.max(...alloc.mock.calls.map(([size]) => size))).toBeLessThanOrEqual(11)
    alloc.mockRestore()
  })

  it('does not follow a link where open has no O_NOFOLLOW (Windows)', () => {
    const target = fileOf(10)
    const link = join(tempDir('lucium-folder-read-'), 'lucium-sync-mac-b.json')
    symlinkSync(target, link)
    look.noFollowFlag = false
    expect(nodeFolderFs.read(link, 1000)).toEqual({ ok: false, reason: 'not-a-file' })
    expect(nodeFolderFs.read(target, 1000)).toMatchObject({ ok: true })
  })

  it('refuses a folder, and says a file that is not there is gone', () => {
    const dir = tempDir('lucium-folder-read-')
    mkdirSync(join(dir, 'lucium-sync-mac-b.json'))
    expect(nodeFolderFs.read(join(dir, 'lucium-sync-mac-b.json'), 1000)).toEqual({ ok: false, reason: 'not-a-file' })
    expect(nodeFolderFs.read(join(dir, 'lucium-sync-mac-c.json'), 1000)).toEqual({ ok: false, reason: 'gone' })
  })
})
