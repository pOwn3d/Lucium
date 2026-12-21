// The two data exports write through one function: owner-only whatever the file was, a link refused, the old export kept when the write fails.

import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { writeExportFile } from './export-file'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lucium-export-'))
})

describe.skipIf(process.platform === 'win32')('writeExportFile', () => {
  it('writes an owner-only file even over an existing 644 one', () => {
    const path = join(dir, 'export.json')
    writeFileSync(path, 'old', { mode: 0o644 })
    chmodSync(path, 0o644)
    writeExportFile(path, 'new')
    expect(readFileSync(path, 'utf8')).toBe('new')
    expect(statSync(path).mode & 0o777).toBe(0o600)
  })

  it('does not follow a link at the chosen name', () => {
    const target = join(dir, 'target.txt')
    writeFileSync(target, 'precious')
    const path = join(dir, 'export.json')
    symlinkSync(target, path)
    writeExportFile(path, 'new')
    expect(readFileSync(target, 'utf8')).toBe('precious')
    expect(readFileSync(path, 'utf8')).toBe('new')
  })

  it('keeps the old export and leaves no .tmp when the write fails', () => {
    const path = join(dir, 'export.json')
    writeFileSync(path, 'old')
    // A folder where the temporary file goes makes the write fail.
    mkdirSync(`${path}.tmp`)
    expect(() => writeExportFile(path, 'new')).toThrow()
    expect(readFileSync(path, 'utf8')).toBe('old')
    rmFolder(`${path}.tmp`)
    expect(readdirSync(dir)).toEqual(['export.json'])
    expect(existsSync(`${path}.tmp`)).toBe(false)
  })
})

function rmFolder(p: string): void {
  // Test cleanup of the folder made above.
  rmdirSync(p)
}
