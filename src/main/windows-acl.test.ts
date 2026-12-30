// Windows keeps no POSIX mode: what keeps the private files of the data folder to their owner is the access list they inherit from the profile of the user. Read with
// `icacls` on a Windows runner (windows.yml); the reading of its answer is checked everywhere.

import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { replaceFileDurably } from './durable-write'
import { onWindows } from './windows.test-support'
import { othersIn } from './windows-acl.test-support'

describe('the answer of icacls', () => {
  const path = 'C:\\Users\\a\\AppData\\Local\\Temp\\x\\sync.json'

  it('names no one when only the system, the administrators and the owner are listed', () => {
    expect(othersIn(`${path} NT AUTHORITY\\SYSTEM:(I)(F)\r\n  BUILTIN\\Administrators:(I)(F)\r\n  PC\\a:(I)(F)\r\n\r\nSuccessfully processed 1 files; Failed processing 0 files\r\n`)).toEqual([])
  })

  it('names the groups that would open the file to other accounts', () => {
    const answer = `${path} Everyone:(R)\r\n  BUILTIN\\Users:(I)(RX)\r\n  NT AUTHORITY\\Authenticated Users:(I)(M)\r\n  PC\\a:(F)\r\n`
    expect(othersIn(answer)).toEqual(['Everyone', 'BUILTIN\\Users', 'NT AUTHORITY\\Authenticated Users'])
  })
})

describe.runIf(onWindows)('a private file of the data folder, on Windows', () => {
  it('is readable by no other account (the writer of state.json, sync.json, the identity of the synchronisation and the vault)', () => {
    // In the profile of the user, as the data folder is: the temporary folder of the runner is on another disk, open to every account.
    const profile = process.env['LOCALAPPDATA']
    expect(profile).toBeTruthy()
    const dir = mkdtempSync(join(profile!, 'lucium-acl-'))
    try {
      const file = join(dir, 'sync.json')
      replaceFileDurably(file, '{}')
      expect(othersIn(execFileSync('icacls', [file], { encoding: 'utf8' }))).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
