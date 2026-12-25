// The shell blocks of docs/community/release-process.md that move the keys of the update feed, run as they are written. A block that goes on after
// a command failed can lose the only copy of a key. `security` is a stand-in that keeps each item as a file of the test, and `node
// scripts/feed-key.mjs` runs the real functions of the keys against it: nothing here reaches the keychain of the machine.
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { newFeedKeyPair } from './update-feed-signature'

const DOC = readFileSync(new URL('../../docs/community/release-process.md', import.meta.url), 'utf8')
const SECTION = DOC.slice(DOC.indexOf('## The key of the update feed'), DOC.indexOf('## The build Mac and the dependencies'))
/** The blocks of the section, in order: the backup, the change of key, the leaked key. Indented ones lose the indentation of their list. */
const BLOCKS = [...SECTION.matchAll(/^( *)```sh\n([\s\S]*?)^ *```$/gm)].map((found) => (found[2] as string).replaceAll(new RegExp(`^${found[1] as string}`, 'gm'), ''))
const MODULE = pathToFileURL(fileURLToPath(new URL('./update-feed-signature.ts', import.meta.url))).href

const [current, next, older] = [newFeedKeyPair(), newFeedKeyPair(), newFeedKeyPair()]
const folders: string[] = []
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

/** A keychain of the test with these keys, and the tools a block calls. */
function mac(held: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'lucium-feed-key-doc-'))
  folders.push(root)
  const [chain, bin, dir, disk] = ['chain', 'bin', 'keys', 'disk'].map((name) => {
    const path = join(root, name)
    mkdirSync(path)
    return path
  }) as [string, string, string, string]
  for (const [name, pem] of Object.entries(held)) writeFileSync(join(chain, name), Buffer.from(pem).toString('base64'))
  const tool = (name: string, text: string): void => {
    writeFileSync(join(bin, name), text)
    chmodSync(join(bin, name), 0o755)
  }
  tool('security', `#!/bin/sh
if [ "$1" = -i ]; then read -r _ _ _ _ name _ value; printf %s "$value" > "${chain}/$name"; exit 0; fi
item="${chain}/$5"
[ -f "$item" ] || exit 44
case "$1" in find-*) if [ "\${6:-}" = -w ]; then cat "$item"; echo; fi ;; delete-*) rm "$item" ;; esac
`)
  writeFileSync(
    join(bin, 'feed-key.ts'),
    `import { spawnSync } from 'node:child_process'
import { FEED_KEY_FILE, importFeedKeys, keychainKeyStore, makeFeedKey } from '${MODULE}'
const store = keychainKeyStore((args, input) => spawnSync('${join(bin, 'security')}', args, { encoding: 'utf8', input }))
const answer = process.argv.includes('--import') ? importFeedKeys(process.env.LUCIUM_FEED_KEY_DIR, store) : makeFeedKey(process.env.LUCIUM_FEED_KEY_DIR, store, FEED_KEY_FILE)
if (!answer.ok) process.exit(1)
`
  )
  tool('node', `#!/bin/sh\nshift\nexec "${process.execPath}" "${join(bin, 'feed-key.ts')}" "$@"\n`)
  return {
    dir,
    disk,
    keys: (): Record<string, string> => Object.fromEntries(readdirSync(chain).map((name) => [name, Buffer.from(readFileSync(join(chain, name), 'utf8'), 'base64').toString('utf8')])),
    run: (block: string) => spawnSync('/bin/bash', ['-c', block.replaceAll('/Volumes/<encrypted disk>', disk)], { encoding: 'utf8', env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, LUCIUM_FEED_KEY_DIR: dir } })
  }
}

// The blocks are macOS commands (`base64 -D`), run on the Mac that publishes.
describe.runIf(process.platform === 'darwin')('the commands of the guide that move the keys of the feed', () => {
  const [backup, change, leak] = BLOCKS as [string, string, string]
  const both = { 'feed-key': current.privatePem, 'feed-key-next': next.privatePem }

  it('are the three blocks of the section', () => {
    expect(BLOCKS).toHaveLength(3)
  })

  it('make the next key the current one, keep the current one as the previous one, and leave no file', () => {
    const { dir, keys, run } = mac(both)
    const done = run(change)
    expect(done.status, done.stderr).toBe(0)
    expect(keys()).toEqual({ 'feed-key': next.privatePem, 'feed-key-previous': current.privatePem })
    expect(readdirSync(dir)).toEqual([])
  })

  it('change nothing while the previous key of the last change is still there', () => {
    const held = { ...both, 'feed-key-previous': older.privatePem }
    for (const block of [change, leak]) {
      const { dir, keys, run } = mac(held)
      expect(run(block).status).toBe(1)
      expect(keys()).toEqual(held)
      expect(readdirSync(dir)).toEqual([])
    }
  })

  it('delete nothing from the keychain when a key cannot be read', () => {
    const { keys, run } = mac({ 'feed-key': current.privatePem })
    expect(run(change).status).not.toBe(0)
    expect(keys()).toEqual({ 'feed-key': current.privatePem })
  })

  it('keep the files when the import refuses them', () => {
    const { dir, run } = mac({ 'feed-key': current.privatePem, 'feed-key-next': 'not a key' })
    expect(run(change).status).not.toBe(0)
    expect(existsSync(join(dir, 'feed-key.pem'))).toBe(true)
    expect(existsSync(join(dir, 'feed-key-previous.pem'))).toBe(true)
  })

  it('set a leaked key aside as the previous one, and make a new one', () => {
    const { dir, keys, run } = mac({ 'feed-key': current.privatePem })
    const done = run(leak)
    expect(done.status, done.stderr).toBe(0)
    expect(keys()['feed-key-previous']).toBe(current.privatePem)
    expect(keys()['feed-key']).toMatch(/PRIVATE KEY/)
    expect(keys()['feed-key']).not.toBe(current.privatePem)
    expect(readdirSync(dir)).toEqual([])
  })

  it('back the key up, and leave the backup that is there when the keychain gives nothing', () => {
    const good = mac({ 'feed-key': current.privatePem })
    expect(good.run(backup).status).toBe(0)
    expect(readFileSync(join(good.disk, 'feed-key.pem'), 'utf8')).toBe(current.privatePem)
    const empty = mac({})
    writeFileSync(join(empty.disk, 'feed-key.pem'), older.privatePem)
    expect(empty.run(backup).status).not.toBe(0)
    expect(readFileSync(join(empty.disk, 'feed-key.pem'), 'utf8')).toBe(older.privatePem)
    // An item that answers with nothing does not replace the backup either.
    const blank = mac({ 'feed-key': '' })
    writeFileSync(join(blank.disk, 'feed-key.pem'), older.privatePem)
    expect(blank.run(backup).status).not.toBe(0)
    expect(readFileSync(join(blank.disk, 'feed-key.pem'), 'utf8')).toBe(older.privatePem)
  })
})
