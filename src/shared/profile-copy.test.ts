import { describe, expect, it } from 'vitest'
import { copiesToPurge, copyFolderName, isCopyName, isLeftOut, isPartialCopyName, lacksProfileFiles, markerText } from './profile-copy'

describe('profile copy names', () => {
  it('names a copy by local date, time and version', () => {
    expect(copyFolderName(new Date(2026, 11, 6, 9, 5, 3), '1.1.17')).toBe('20261206-090503-1.1.17')
  })

  it('keeps only safe characters of the version, and never an empty one', () => {
    expect(copyFolderName(new Date(2026, 0, 2, 3, 4, 5), '../1.2/3 x')).toBe('20260102-030405-..1.23x')
    expect(isCopyName(copyFolderName(new Date(2026, 0, 2, 3, 4, 5), '../1.2/3 x'))).toBe(true)
    expect(copyFolderName(new Date(2026, 0, 2, 3, 4, 5), '')).toBe('20260102-030405-unknown')
  })

  it('recognises a copy and an unfinished copy, and nothing else', () => {
    expect(isCopyName('20261206-090503-1.1.17')).toBe(true)
    expect(isCopyName('Cookies')).toBe(false)
    expect(isCopyName('20261206-090503-1.1.17/..')).toBe(false)
    expect(isPartialCopyName('20261206-090503-1.1.17.partial')).toBe(true)
    expect(isPartialCopyName('20261206-090503-1.1.17')).toBe(false)
  })

  it('purges all but the newest copies, and never a name that is not a copy', () => {
    const names = ['20261201-100000-1.1.15', 'notes.txt', '20261206-090000-1.1.17', '20261203-100000-1.1.16', '20261206-090000-1.1.17.partial']
    expect(copiesToPurge(names, 2)).toEqual(['20261201-100000-1.1.15'])
    expect(copiesToPurge(names, 1)).toEqual(['20261203-100000-1.1.16', '20261201-100000-1.1.15'])
  })

  it('always keeps at least the newest copy', () => {
    expect(copiesToPurge(['20261201-100000-1.1.15', '20261203-100000-1.1.16'], 0)).toEqual(['20261201-100000-1.1.15'])
  })

  it('leaves the caches out, not the data', () => {
    expect(isLeftOut('GPUCache')).toBe(true)
    expect(isLeftOut('Cookies')).toBe(false)
    expect(isLeftOut('Local Storage')).toBe(false)
  })
})

describe('profile copy that lacks files', () => {
  const old = '20261201-100000-1.1.15'
  const mid = '20261203-100000-1.1.16'
  const fresh = '20261206-100000-1.1.17'

  it('never lets copies that lack profile files evict the last one that has them all', () => {
    expect(copiesToPurge([old, mid, fresh], 2, new Set([mid, fresh]))).toEqual([mid])
    expect(copiesToPurge([old, mid, fresh], 2, new Set([fresh]))).toEqual([old])
    expect(copiesToPurge([old, mid, fresh], 2, new Set([old, mid, fresh]))).toEqual([old])
  })

  it('counts a file at the top of the profile as lacking, not one deeper (the cookies Windows holds open)', () => {
    expect(lacksProfileFiles(markerText([], 'Lucium'))).toBe(false)
    expect(lacksProfileFiles(markerText(['Network/Cookies'], 'Lucium'))).toBe(false)
    expect(lacksProfileFiles(markerText(['Network/Cookies', 'state.json'], 'Lucium'))).toBe(true)
  })

  it('leaves the lock files out, which Windows holds while Lucium runs', () => {
    expect(isLeftOut('lockfile')).toBe(true)
    expect(isLeftOut('LOCK')).toBe(true)
  })
})

describe('the offline copies of « Lire plus tard »', () => {
  it('stay out of the copy of the profile, which would keep the text of a page after its entry is gone', () => {
    expect(isLeftOut('read-later-copies')).toBe(true)
  })
})
