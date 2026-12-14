import { describe, expect, it } from 'vitest'
import { MAX_RESOURCE_BYTES, versionStrings, type ReadAt } from './pe-version'
import { peWithVersion } from './pe-version.test-support'

const reader = (file: Buffer): ReadAt => (offset, length) => file.subarray(offset, offset + length)
const read = (file: Buffer) => versionStrings(reader(file))

describe('versionStrings', () => {
  it('reads the strings of the version resource, in 64 and 32 bit executables', () => {
    for (const pe32 of [false, true]) {
      const strings = read(peWithVersion({ CompanyName: 'Société', ProductName: 'Navigateur Test', FileDescription: 'Test' }, { pe32 }))
      expect(strings).toEqual(new Map([['CompanyName', 'Société'], ['ProductName', 'Navigateur Test'], ['FileDescription', 'Test']]))
    }
  })

  it('answers null for a file that is no executable or has no version', () => {
    expect(read(Buffer.from('not an executable'))).toBeNull()
    expect(read(Buffer.alloc(0))).toBeNull()
    expect(read(peWithVersion(null))).toBeNull()
  })

  it('answers null, without throwing, wherever the file is cut', () => {
    const whole = peWithVersion({ ProductName: 'Navigateur Test' })
    for (let length = 0; length < whole.length - 4; length++) expect(read(whole.subarray(0, length))).toBeNull()
  })

  it('does not read a resource section over the bound', () => {
    const file = peWithVersion({ ProductName: 'Navigateur Test' })
    // The raw size of the only section, in its row of the section table.
    file.writeUInt32LE(MAX_RESOURCE_BYTES + 1, 0x98 + 240 + 16)
    const asked: number[] = []
    expect(versionStrings((offset, length) => (asked.push(length), reader(file)(offset, length)))).toBeNull()
    expect(Math.max(...asked)).toBeLessThanOrEqual(MAX_RESOURCE_BYTES)
  })

  it('ends on a node that claims no length', () => {
    const file = peWithVersion({ ProductName: 'Navigateur Test' })
    // The first child of VS_VERSIONINFO: 6 bytes of head, the key, padding, 52 bytes of fixed information.
    file.writeUInt16LE(0, 0x400 + 0x58 + 92)
    expect(read(file)).toBeNull()
  })
})
