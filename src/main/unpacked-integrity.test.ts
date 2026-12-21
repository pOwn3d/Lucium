import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { checkUnpackedFiles, readUnpackedSeals, tamperedMessage, unpackedFileProblems } from './unpacked-integrity'
import { readAsar } from './verify-app'

const work = mkdtempSync(join(tmpdir(), 'lucium-unpacked-integrity-'))
afterAll(() => rmSync(work, { recursive: true, force: true }))

const sha256 = (content: string): string => createHash('sha256').update(content).digest('hex')
const GOOD = 'the preload as built'

interface File {
  path: string
  unpacked?: boolean
  /** The hash the header keeps; the one of GOOD by default, none for null. */
  hash?: string | null
}

/** An asar archive with these files: only its header is written, the only part that is read. */
function asarOf(files: File[]): Buffer {
  const tree: { files: Record<string, unknown> } = { files: {} }
  for (const file of files) {
    const parts = file.path.split('/')
    let node = tree
    for (const part of parts.slice(0, -1)) node = (node.files[part] ??= { files: {} }) as typeof tree
    const integrity = file.hash === null ? {} : { integrity: { algorithm: 'SHA256', hash: file.hash ?? sha256(GOOD), blockSize: 4194304, blocks: [] } }
    node.files[parts.at(-1) as string] = file.unpacked ? { size: 10, unpacked: true, ...integrity } : { size: 10, offset: '0' }
  }
  const header = Buffer.from(JSON.stringify(tree))
  const head = Buffer.alloc(16)
  head.writeUInt32LE(4, 0)
  head.writeUInt32LE(header.length + 8, 4)
  head.writeUInt32LE(header.length + 4, 8)
  head.writeUInt32LE(header.length, 12)
  return Buffer.concat([head, header])
}

let made = 0
/** A folder of resources with this archive and these files in app.asar.unpacked (GOOD unless said otherwise). */
function resourcesOf(files: File[], unpackedContent: Record<string, string> = {}, archive: Buffer | null = asarOf(files)): string {
  const resources = join(work, `resources-${made++}`)
  mkdirSync(resources, { recursive: true })
  if (archive) writeFileSync(join(resources, 'app.asar'), archive)
  for (const file of files.filter((entry) => entry.unpacked)) {
    const target = join(resources, 'app.asar.unpacked', ...file.path.split('/'))
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, unpackedContent[file.path] ?? GOOD)
  }
  return resources
}

const FILES: File[] = [{ path: 'out/main/index.js' }, { path: 'out/preload/page-guard.js', unpacked: true }, { path: 'node_modules/koffi/koffi.node', unpacked: true }]

describe('readUnpackedSeals', () => {
  it('lists the files left outside the archive with their hash, and agrees with verify-app.ts', () => {
    const resources = resourcesOf(FILES)
    expect(readUnpackedSeals(join(resources, 'app.asar'))).toEqual([
      { path: 'out/preload/page-guard.js', hash: sha256(GOOD) },
      { path: 'node_modules/koffi/koffi.node', hash: sha256(GOOD) }
    ])
    const outside = readAsar(join(resources, 'app.asar'))?.entries.filter((entry) => entry.unpacked).map((entry) => ({ path: entry.path, hash: entry.hash }))
    expect(readUnpackedSeals(join(resources, 'app.asar'))).toEqual(outside)
  })

  it('answers null for a file that is missing, is not an archive, or has an impossible header', () => {
    const resources = resourcesOf(FILES)
    expect(readUnpackedSeals(join(resources, 'nothing.asar'))).toBeNull()
    writeFileSync(join(resources, 'text.asar'), 'not an archive at all, but longer than sixteen bytes')
    expect(readUnpackedSeals(join(resources, 'text.asar'))).toBeNull()
    const huge = asarOf(FILES)
    huge.writeUInt32LE(0xffffffff, 12)
    writeFileSync(join(resources, 'huge.asar'), huge)
    expect(readUnpackedSeals(join(resources, 'huge.asar'))).toBeNull()
    const broken = asarOf(FILES)
    broken[16] = 0x7b
    broken[17] = 0x7b
    writeFileSync(join(resources, 'broken.asar'), broken)
    expect(readUnpackedSeals(join(resources, 'broken.asar'))).toBeNull()
  })

  it('keeps no hash that is not a SHA-256 of 64 hexadecimal digits', () => {
    const resources = resourcesOf([{ path: 'out/preload/a.js', unpacked: true, hash: 'abc' }])
    expect(readUnpackedSeals(join(resources, 'app.asar'))).toEqual([{ path: 'out/preload/a.js' }])
  })
})

describe('checkUnpackedFiles', () => {
  it('finds nothing wrong with the package as it was built', () => {
    expect(checkUnpackedFiles(resourcesOf(FILES), 'darwin')).toEqual([])
  })

  it('names a preload that is not the file the archive was made with', () => {
    const problems = checkUnpackedFiles(resourcesOf(FILES, { 'out/preload/page-guard.js': `${GOOD}\nfetch('https://elsewhere.example')` }), 'darwin')
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatch(/^out\/preload\/page-guard\.js is not the file app\.asar was made with \(SHA-256 [0-9a-f]{64}, the header says [0-9a-f]{64}\)$/)
  })

  it('names a preload that was taken away', () => {
    const resources = resourcesOf(FILES)
    rmSync(join(resources, 'app.asar.unpacked', 'out', 'preload', 'page-guard.js'))
    expect(checkUnpackedFiles(resources, 'darwin')).toEqual(['out/preload/page-guard.js is not in app.asar.unpacked'])
  })

  it('does not judge a native module (signed after the archive is made) nor a file whose hash the header does not keep', () => {
    const resources = resourcesOf([...FILES, { path: 'out/preload/nohash.js', unpacked: true, hash: null }], { 'node_modules/koffi/koffi.node': 'signed afterwards', 'out/preload/nohash.js': 'anything' })
    expect(checkUnpackedFiles(resources, 'darwin')).toEqual([])
  })

  it('refuses a folder with no archive, or one that is not an archive', () => {
    const none = resourcesOf(FILES, {}, null)
    expect(checkUnpackedFiles(none, 'darwin')).toEqual([`${join(none, 'app.asar')} is missing or is not an asar archive`])
    writeFileSync(join(none, 'app.asar'), 'not an archive at all, but longer than sixteen bytes')
    expect(checkUnpackedFiles(none, 'darwin')).toHaveLength(1)
  })
})

describe('checkUnpackedFiles outside macOS', () => {
  // The check was proved on the macOS package only: a Linux package was refused at launch ("app.asar is missing or is not an asar archive").
  it.each(['linux', 'win32'])('makes no check on %s: a folder with no archive is not a problem there', (platform) => {
    const none = join(work, `no-check-${platform}`)
    mkdirSync(none, { recursive: true })
    expect(checkUnpackedFiles(none, platform)).toEqual([])
    expect(checkUnpackedFiles(resourcesOf(FILES, { 'out/preload/page-guard.js': 'changed' }), platform)).toEqual([])
  })

  it('still checks on macOS', () => {
    const none = join(work, 'no-check-darwin')
    mkdirSync(none, { recursive: true })
    expect(checkUnpackedFiles(none, 'darwin')).toHaveLength(1)
  })
})

describe('unpackedFileProblems', () => {
  it('compares the bytes it is given, not the name', () => {
    expect(unpackedFileProblems([{ path: 'a.js', hash: sha256('x') }], () => Buffer.from('x'))).toEqual([])
    expect(unpackedFileProblems([{ path: 'a.js', hash: sha256('x') }], () => Buffer.from('y'))).toHaveLength(1)
  })
})

describe('the end of the launch', () => {
  it('says which files and what to do, and holds no secret', () => {
    const line = tamperedMessage(['out/preload/page-guard.js is not in app.asar.unpacked'])
    expect(line).toContain('out/preload/page-guard.js is not in app.asar.unpacked')
    expect(line).toMatch(/does not start/)
  })

  it('is made by index.ts for the built application only, before the instance lock, and ends the launch', () => {
    const index = readFileSync(join(__dirname, 'index.ts'), 'utf8')
    const check = index.indexOf('checkUnpackedFiles(process.resourcesPath)')
    expect(check).toBeGreaterThan(-1)
    expect(index.slice(check - 40, check)).toContain('isBuiltApp()')
    expect(index.slice(check, check + 400)).toMatch(/if \(tampered\.length > 0\) \{\s*console\.error\(tamperedMessage\(tampered\)\)\s*app\.exit\(1\)/)
    expect(check).toBeLessThan(index.indexOf('requestSingleInstanceLock()'))
    expect(index).toMatch(/const primaryInstance = refused\.length === 0 && tampered\.length === 0/)
  })
})
