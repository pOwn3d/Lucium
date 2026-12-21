// The file that keeps what an extension registered with chrome.userScripts: written whole and on the disk (replaceFileDurably), a link is never followed,
// and a failure is logged with the extension and does not throw.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { storeIn } from './user-scripts-electron'

vi.mock('electron', async () => (await import('./engine-constructed.test-support')).engineElectron())

const EXT = 'a'.repeat(32)
const dirs: string[] = []
const fresh = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'lucium-userscripts-'))
  dirs.push(dir)
  return dir
}

afterEach(() => {
  vi.restoreAllMocks()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('the store of the registered user scripts', () => {
  it('writes the whole JSON and leaves no temporary file', () => {
    const root = join(fresh(), 'kept')
    const value = { scripts: [{ id: 'one', js: [{ code: 'x' }] }] }
    storeIn(() => root).write('default', EXT, value)
    const file = join(root, `default.${EXT}.json`)
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(value)
    expect(existsSync(`${file}.tmp`)).toBe(false)
  })

  it('replaces a longer file whole, so no tail of the old content is left', () => {
    const root = fresh()
    const file = join(root, `default.${EXT}.json`)
    const store = storeIn(() => root)
    store.write('default', EXT, { scripts: [{ id: 'one', js: [{ code: 'x'.repeat(500) }] }] })
    store.write('default', EXT, { scripts: [] })
    expect(readFileSync(file, 'utf8')).toBe('{"scripts":[]}')
    expect(existsSync(`${file}.tmp`)).toBe(false)
  })

  // POSIX modes do not exist on Windows (the file is always 0o666 there): the owner-only mode is asserted where the system keeps it.
  it.skipIf(process.platform === 'win32')('writes the file in mode 600', () => {
    const root = fresh()
    storeIn(() => root).write('default', EXT, { scripts: [] })
    expect(statSync(join(root, `default.${EXT}.json`)).mode & 0o777).toBe(0o600)
  })

  it('does not follow a link put where the temporary file goes', () => {
    const root = fresh()
    const target = join(root, 'target.txt')
    writeFileSync(target, 'untouched')
    symlinkSync(target, join(root, `default.${EXT}.json.tmp`))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    storeIn(() => root).write('default', EXT, { a: 1 })
    expect(readFileSync(target, 'utf8')).toBe('untouched')
  })

  it('logs with the extension and does not throw when the file cannot be written', () => {
    const root = fresh()
    mkdirSync(join(root, `default.${EXT}.json`))
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(() => storeIn(() => root).write('default', EXT, { a: 1 })).not.toThrow()
    expect(error).toHaveBeenCalledOnce()
    expect(String(error.mock.calls[0]?.[0])).toContain(EXT)
  })
})
