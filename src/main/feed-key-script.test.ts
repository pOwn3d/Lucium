// scripts/feed-key.mjs, run as the maintainer runs it, but in a folder of the test: LUCIUM_FEED_KEY_DIR names it and HOME is that folder too. Only
// the options that never ask the keychain are run here: what the others do is tested with a keychain of the test (update-feed-signature.test.ts).
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { UPDATE_FEED_PUBLIC_KEYS } from './update-feed-keys'

const SCRIPT = fileURLToPath(new URL('../../scripts/feed-key.mjs', import.meta.url))
const folders: string[] = []
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

function home(): { dir: string; run: (...args: string[]) => { status: number | null; stdout: string; stderr: string; all: string } } {
  const root = mkdtempSync(join(tmpdir(), 'lucium-feed-key-script-'))
  folders.push(root)
  // A folder that does not exist yet: the script makes it.
  const dir = join(root, 'secrets')
  return {
    dir,
    run: (...args) => {
      const done = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { PATH: process.env['PATH'] ?? '', HOME: root, LUCIUM_FEED_KEY_DIR: dir } })
      return { status: done.status, stdout: done.stdout, stderr: done.stderr, all: `${done.stdout}${done.stderr}` }
    }
  }
}
describe('scripts/feed-key.mjs', () => {
  it('makes nothing for an option it does not know', () => {
    const { dir, run } = home()
    for (const args of [['--force'], ['--next', '--show'], ['feed-key.pem']]) expect(run(...args).status, args.join(' ')).toBe(2)
    expect(() => statSync(dir)).toThrow()
  })

  it('--check reads no private key: it stops while the builds carry no public key, and prints the keys once they do', () => {
    const { dir, run } = home()
    const checked = run('--check')
    if (UPDATE_FEED_PUBLIC_KEYS.length === 0) {
      expect(checked.status).toBe(1)
      expect(checked.stderr).toMatch(/❌ src\/main\/update-feed-keys\.ts holds no public key: a copy of this build would refuse every update feed\. Run `node scripts\/feed-key\.mjs` once/)
      expect(checked.stdout).toBe('')
    } else {
      expect(checked.status, checked.all).toBe(0)
      expect(checked.stdout.trim().split('\n')).toEqual([...UPDATE_FEED_PUBLIC_KEYS])
    }
    // The folder of the keys was not even made.
    expect(() => statSync(dir)).toThrow()
  })
})
