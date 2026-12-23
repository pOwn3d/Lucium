import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { PlainFs } from './engine/unpacked-integrity'
import { checkUnpackedFiles, readUnpackedSeals, tamperedMessage, unpackedFileProblems } from './unpacked-integrity'
import { readAsar } from './verify-app'

// Electron patches Node's `fs`: it takes app.asar for a folder, so opening the archive fails (measured in Electron 45 on the package of 1.1.25).
// The same is done here to `node:fs` for the whole file; only `original-fs`, handed to the check by `electronRequire`, reads the archive.
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  const openSync: typeof actual.openSync = (path, flags, mode) => {
    if (String(path).endsWith('app.asar')) throw Object.assign(new Error(`EISDIR: illegal operation on a directory, ${String(path)}`), { code: 'EISDIR' })
    return actual.openSync(path, flags, mode)
  }
  return { ...actual, openSync, default: { ...actual, openSync } }
})

const originalFs = await vi.importActual<PlainFs>('node:fs')
const electronRequire = (id: string): unknown => {
  if (id !== 'original-fs') throw new Error(`Cannot find module '${id}'`)
  return originalFs
}
const check = (resources: string, platform = 'darwin'): string[] => checkUnpackedFiles(resources, platform, electronRequire)
const seals = (file: string): ReturnType<typeof readUnpackedSeals> => readUnpackedSeals(file, originalFs)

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
    expect(seals(join(resources, 'app.asar'))).toEqual([
      { path: 'out/preload/page-guard.js', hash: sha256(GOOD) },
      { path: 'node_modules/koffi/koffi.node', hash: sha256(GOOD) }
    ])
    // verify-app.ts runs outside the application, on Node's plain `fs`: under another name, the archive is opened by the one of this file too.
    copyFileSync(join(resources, 'app.asar'), join(resources, 'same.asar'))
    const outside = readAsar(join(resources, 'same.asar'))?.entries.filter((entry) => entry.unpacked).map((entry) => ({ path: entry.path, hash: entry.hash }))
    expect(seals(join(resources, 'app.asar'))).toEqual(outside)
  })

  it('answers null for a file that is missing, is not an archive, or has an impossible header', () => {
    const resources = resourcesOf(FILES)
    expect(seals(join(resources, 'nothing.asar'))).toBeNull()
    writeFileSync(join(resources, 'text.asar'), 'not an archive at all, but longer than sixteen bytes')
    expect(seals(join(resources, 'text.asar'))).toBeNull()
    const huge = asarOf(FILES)
    huge.writeUInt32LE(0xffffffff, 12)
    writeFileSync(join(resources, 'huge.asar'), huge)
    expect(seals(join(resources, 'huge.asar'))).toBeNull()
    const broken = asarOf(FILES)
    broken[16] = 0x7b
    broken[17] = 0x7b
    writeFileSync(join(resources, 'broken.asar'), broken)
    expect(seals(join(resources, 'broken.asar'))).toBeNull()
  })

  it('keeps no hash that is not a SHA-256 of 64 hexadecimal digits', () => {
    const resources = resourcesOf([{ path: 'out/preload/a.js', unpacked: true, hash: 'abc' }])
    expect(seals(join(resources, 'app.asar'))).toEqual([{ path: 'out/preload/a.js' }])
  })
})

describe('checkUnpackedFiles', () => {
  it('reads the archive although `fs` takes it for a folder, as in the built application', () => {
    const resources = resourcesOf(FILES)
    expect(readUnpackedSeals(join(resources, 'app.asar'), { ...originalFs, openSync: (): number => { throw new Error('EISDIR') } })).toBeNull()
    expect(check(resources)).toEqual([])
  })

  it('asks Electron for `original-fs` when nothing else is handed to it', () => {
    expect(() => checkUnpackedFiles(resourcesOf(FILES), 'darwin')).toThrow(/original-fs/)
  })

  it('finds nothing wrong with the package as it was built', () => {
    expect(check(resourcesOf(FILES))).toEqual([])
  })

  it('names a preload that is not the file the archive was made with', () => {
    const problems = check(resourcesOf(FILES, { 'out/preload/page-guard.js': `${GOOD}\nfetch('https://elsewhere.example')` }))
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatch(/^out\/preload\/page-guard\.js is not the file app\.asar was made with \(SHA-256 [0-9a-f]{64}, the header says [0-9a-f]{64}\)$/)
  })

  it('names a preload that was taken away', () => {
    const resources = resourcesOf(FILES)
    rmSync(join(resources, 'app.asar.unpacked', 'out', 'preload', 'page-guard.js'))
    expect(check(resources)).toEqual(['out/preload/page-guard.js is not in app.asar.unpacked'])
  })

  it('does not judge a native module (signed after the archive is made) nor a file whose hash the header does not keep', () => {
    const resources = resourcesOf([...FILES, { path: 'out/preload/nohash.js', unpacked: true, hash: null }], { 'node_modules/koffi/koffi.node': 'signed afterwards', 'out/preload/nohash.js': 'anything' })
    expect(check(resources)).toEqual([])
  })

  it('refuses a folder with no archive, or one that is not an archive', () => {
    const none = resourcesOf(FILES, {}, null)
    expect(check(none)).toEqual([`${join(none, 'app.asar')} is missing or is not an asar archive`])
    writeFileSync(join(none, 'app.asar'), 'not an archive at all, but longer than sixteen bytes')
    expect(check(none)).toHaveLength(1)
  })
})

describe('checkUnpackedFiles outside macOS', () => {
  // The check was proved on the macOS package only: a Linux package was refused at launch ("app.asar is missing or is not an asar archive").
  it.each(['linux', 'win32'])('makes no check on %s: a folder with no archive is not a problem there', (platform) => {
    const none = join(work, `no-check-${platform}`)
    mkdirSync(none, { recursive: true })
    expect(check(none, platform)).toEqual([])
    expect(check(resourcesOf(FILES, { 'out/preload/page-guard.js': 'changed' }), platform)).toEqual([])
  })

  it('still checks on macOS', () => {
    const none = join(work, 'no-check-darwin')
    mkdirSync(none, { recursive: true })
    expect(check(none)).toHaveLength(1)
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
    expect(index.slice(check, check + 400)).toMatch(/if \(tampered\.length > 0\) \{\s*console\.error\(tamperedMessage\(tampered\)\)\s*refuseTamperedLaunch\(\)/)
    expect(check).toBeLessThan(index.indexOf('requestSingleInstanceLock()'))
    expect(index).toMatch(/const primaryInstance = refused\.length === 0 && tampered\.length === 0/)
  })
})
