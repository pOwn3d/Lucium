import { readFileSync } from 'node:fs'
import { finalPathOf } from '@shared/download-part'
import { basename, join } from 'node:path'
import { PLATFORM_FACTS } from '@shared/platform'
import { tidyFilename } from '@shared/tidy'
import { describe, expect, it, vi } from 'vitest'
import { boundedDownloadName, ReservedPaths, uniquePath } from './download-paths'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ app: { getPath: (name: string) => `/tmp/lucium-test-${name}` }, session: { defaultSession: {} } }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))
// The disk of these tests is one of macOS or Linux, whatever system runs them: the rule of Windows is asked of the helper itself.
vi.mock('../platform', () => ({ currentPlatform: () => ({ id: 'linux' }) }))

const { ElectronEngine } = await import('./electron-engine')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

const never = () => false
const bytes = (text: string): number => Buffer.byteLength(text)

/** The path the engine's real `will-download` listener gives to a download of `filename`. */
function savedAs(filename: string, namer: ((name: string) => string) | null): string {
  let listener: ((event: unknown, item: unknown, source: unknown) => void) | undefined
  const engine = Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    pages: new Map(),
    popups: { ownerKeyOf: () => undefined },
    downloadListeners: [],
    downloadNamer: namer,
    downloadDirResolver: null,
    downloadPolicy: { ask: null, openUnsaved: false },
    pendingDownloads: { take: () => undefined },
    unsaved: { take: () => false },
    reservedPaths: new ReservedPaths(),
    downloads: new Map(),
    downloadCounter: 0,
    resume: null
  })
  methods['installDownloads']!.call(engine, { on: (_name: string, given: typeof listener) => void (listener = given), serviceWorkers: { getAllRunning: () => ({}) } }, 'profile-1')
  const setSavePath = vi.fn()
  const item = { getURL: () => 'https://site.example/f', getURLChain: () => [], getMimeType: () => 'text/plain', getFilename: () => filename, setSavePath, getState: () => 'progressing', getReceivedBytes: () => 0, getTotalBytes: () => 1, isPaused: () => false, canResume: () => false, on: () => undefined, once: () => undefined }
  listener!({ preventDefault: () => undefined }, item, null)
  // Written under a waiting name (download-part.ts): the name the file takes once whole is what is judged.
  return basename(finalPathOf(setSavePath.mock.calls[0]![0] as string))
}

describe('a download whose name is too long for the disk', () => {
  const long = `${'n'.repeat(296)}.txt`

  it.each([
    ['as the server names it', null],
    ['tidied', (name: string) => tidyFilename(name)]
  ])('is saved under a shorter name that keeps its extension, %s', (_label, namer) => {
    const saved = savedAs(long, namer)
    expect(bytes(saved)).toBeLessThanOrEqual(240)
    expect(saved.endsWith('.txt')).toBe(true)
  })

  it.each([200, 240])('keeps a name of %i bytes as it is', (length) => {
    const name = `${'n'.repeat(length - 4)}.txt`
    expect(savedAs(name, null)).toBe(name)
  })

  it.each(['é', '漢', '😀'])('cuts a name of %s between two characters', (char) => {
    const saved = savedAs(`${char.repeat(300)}.txt`, null)
    expect(bytes(saved)).toBeLessThanOrEqual(240)
    expect(saved).toMatch(new RegExp(`^(?:${char})+\\.txt$`, 'u'))
  })

  it('can still be numbered when the shortened name is taken', () => {
    const name = boundedDownloadName(long, 'linux')
    const second = basename(uniquePath('/dl', name, new ReservedPaths(), (p) => p === dl(name)))
    expect(second).toMatch(/ \(1\)\.txt$/)
    expect(bytes(second)).toBeLessThanOrEqual(255)
  })

  it('keeps the folder an extension asked for, and leaves a short name untouched', () => {
    expect(boundedDownloadName(`sub/${long}`, 'darwin').startsWith('sub/n')).toBe(true)
    expect(boundedDownloadName('sub/.env', 'linux')).toBe('sub/.env')
  })

  it('changes nothing on Windows, which counts a name otherwise', () => {
    expect(boundedDownloadName(long, 'win32')).toBe(long)
  })
})
// The paths the code gives back are written by the path module of the system (`\dl\report.pdf` on Windows): so are the ones the tests expect.
const dl = (...names: string[]): string => join('/dl', ...names)

describe('uniquePath', () => {
  it('keeps a free name', () => {
    expect(uniquePath('/dl', 'report.pdf', new ReservedPaths(), never)).toBe(dl('report.pdf'))
  })

  it('numbers a name that is taken on disk', () => {
    const onDisk = new Set([dl('report.pdf'), dl('report (1).pdf')])
    expect(uniquePath('/dl', 'report.pdf', new ReservedPaths(), (p) => onDisk.has(p))).toBe(dl('report (2).pdf'))
  })

  it('does not give the same path to two downloads of the same name that are running together', () => {
    const reserved = new ReservedPaths()
    const first = uniquePath('/dl', 'report.pdf', reserved, never)
    reserved.reserve(first)
    const second = uniquePath('/dl', 'report.pdf', reserved, never)
    reserved.reserve(second)
    const third = uniquePath('/dl', 'report.pdf', reserved, never)
    expect(first).toBe(dl('report.pdf'))
    expect(second).toBe(dl('report (1).pdf'))
    expect(third).toBe(dl('report (2).pdf'))
  })

  it('takes a name back once its download is over', () => {
    const reserved = new ReservedPaths()
    reserved.reserve(dl('report.pdf'))
    expect(uniquePath('/dl', 'report.pdf', reserved, never)).toBe(dl('report (1).pdf'))
    reserved.release(dl('report.pdf'))
    expect(uniquePath('/dl', 'report.pdf', reserved, never)).toBe(dl('report.pdf'))
    expect(reserved.size).toBe(0)
  })

  it('counts a file system that ignores case: Report.PDF is report.pdf', () => {
    const reserved = new ReservedPaths()
    reserved.reserve(dl('Report.PDF'))
    expect(uniquePath('/dl', 'report.pdf', reserved, never)).toBe(dl('report (1).pdf'))
  })

  it.each(['darwin', 'win32'] as const)('numbers a name that differs by its case only on %s, where it is the same file', (platform) => {
    const reserved = new ReservedPaths(PLATFORM_FACTS[platform].caseInsensitivePaths)
    reserved.reserve(dl('Report.pdf'))
    expect(uniquePath('/dl', 'report.pdf', reserved, never)).toBe(dl('report (1).pdf'))
  })

  it('keeps both names on Linux, where they are two files, and releases the exact one', () => {
    const reserved = new ReservedPaths(PLATFORM_FACTS.linux.caseInsensitivePaths)
    reserved.reserve(dl('Report.pdf'))
    expect(uniquePath('/dl', 'report.pdf', reserved, never)).toBe(dl('report.pdf'))
    reserved.release(dl('report.pdf'))
    expect(reserved.has(dl('Report.pdf'))).toBe(true)
  })

  it('is given the fact of the running system by the engine', () => {
    const engine = readFileSync(new URL('./electron-engine-base.ts', import.meta.url), 'utf8')
    expect(engine).toContain('new ReservedPaths(PLATFORM_FACTS[platformOf(process.platform)].caseInsensitivePaths)')
  })

  it('keeps the two extensions of a tarball together (backup (1).tar.gz, not backup.tar (1).gz), whatever the case', () => {
    const reserved = new ReservedPaths()
    for (const [name, next] of [['backup.tar.gz', 'backup (1).tar.gz'], ['Backup.TAR.GZ', 'Backup (1).TAR.GZ'], ['data.tar.xz', 'data (1).tar.xz'], ['plain.tar', 'plain (1).tar'], ['a.b.gz', 'a.b (1).gz'], ['.tar.gz', '.tar (1).gz']] as const) {
      reserved.reserve(dl(name))
      expect(uniquePath('/dl', name, reserved, never), name).toBe(dl(next))
    }
  })

  it('works for a name with no extension and for a folder inside the downloads folder', () => {
    const reserved = new ReservedPaths()
    reserved.reserve(dl('sub', 'README'))
    expect(uniquePath('/dl', 'sub/README', reserved, never)).toBe(dl('sub', 'README (1)'))
  })
})
