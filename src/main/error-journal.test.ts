import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { installErrorLog, ErrorLog } from './error-log'
import { JOURNAL_TAGS } from './error-journal-tags'
import { describeFailure, ErrorJournal, JOURNAL_FRAMES_MAX, JOURNAL_MAX, JOURNAL_NAME, JOURNAL_WRITES_MAX, type JournalEnv } from './error-journal'
import { logUncaughtExceptions, logUnhandledRejections } from './rejection-log'
import { tempDir } from './temp-dir'

// The folder of the running code, with real files: a place is written only when its file exists there.
const APP = mkdtempSync(join(tmpdir(), 'lucium-journal-code-'))
const ROOT = join(APP, 'main')
// A file that exists beside the running code, not in it.
mkdirSync(ROOT)
writeFileSync(join(APP, 'outside.js'), '')
mkdirSync(join(ROOT, 'chunks'))
for (const file of ['index.js', 'chunks/store-a1b2.js']) writeFileSync(join(ROOT, file), '')
const dir = () => tempDir('lucium-journal-')
const env = (folder: string, extra: Partial<JournalEnv> = {}): JournalEnv => ({ dir: folder, root: ROOT, version: '1.1.31', electron: '45.5.0', quiet: () => false, now: () => Date.UTC(2026, 11, 29, 10), ...extra })
const read = (folder: string): string => readFileSync(join(folder, JOURNAL_NAME), 'utf8')
const failure = (message: string, stack: string[], code?: string): Error => {
  const error = Object.assign(new TypeError(message), code ? { code } : {})
  error.stack = `TypeError: ${message}\n${stack.map((line) => `    at ${line}`).join('\n')}`
  return error
}
afterEach(() => vi.restoreAllMocks())
afterAll(() => rmSync(APP, { recursive: true, force: true }))

describe('what the journal says of a failure', () => {
  it('keeps the tag, the class, the code and the places in the code, and nothing of the message', () => {
    const error = failure('getaddrinfo ENOTFOUND secret.example token=abc123', [`Resolver.lookup (${ROOT}/index.js:12:3)`, `file://${ROOT}/chunks/store-a1b2.js:4:9`, 'node:internal/process/task_queues:95:5'], 'ENOTFOUND')
    const said = describeFailure(['[site] the data of bare.example failed for /Users/jane/film.mkv', 'https://shop.example/?t=1', error], ROOT, `Error\n    at keep (${ROOT}/index.js:90:1)`)
    expect(said).toBe('[site] TypeError ENOTFOUND at index.js:12:3 at store-a1b2.js:4:9 via index.js:90:1')
  })

  it('takes no place from the message, nor from a file that is not Lucium’s', () => {
    const inMessage = failure(`boom\n    at secretsite (${ROOT}/index.js:1:1)`, ['visit (https://private.example/a.js:3:4)', '/Users/jane/other/script.js:1:1', `${ROOT}/index.js:5:6`])
    expect(describeFailure([inMessage], ROOT)).toBe('- TypeError at index.js:5:6')
  })

  it('takes no place from a stack whose message was changed after it was thrown', () => {
    const changed = failure(`boom\n    at ${ROOT}/index.js:4111111:1`, [`${ROOT}/index.js:5:6`])
    changed.message = 'rewritten'
    expect(describeFailure([changed], ROOT)).toBe('- TypeError')
  })

  it('never reads a text for places or for a class, whatever its shape', () => {
    const text = `ShopExampleError: x\n    at secretsite (node:shop.example/page:1:1)\n    at ${ROOT}/index.js:7:2`
    expect(describeFailure(['[main] rejected:', text], ROOT)).toBe('[main]')
    expect(describeFailure([text], ROOT)).toBe('-')
  })

  it('writes only words of its own lists: no tag, class, code, function or file that a page could choose', () => {
    const odd = Object.assign(new Error('x'), { name: 'ShopExampleError', code: 'AKIAIOSFODNN7EXAMPLE' })
    odd.stack = [
      'ShopExampleError: x',
      '    at Object.shop.example (node:shop.example/page:1:1)',
      `    at shop.example (${ROOT}/shop.example.js:1:1)`,
      `    at ${ROOT}/../outside.js:2:2`,
      `    at ${ROOT}/index.js:41111111111:1`,
      `    at jane.doe (${ROOT}/index.js:3:3)`
    ].join('\n')
    expect(describeFailure(['[shop-example] x', odd], ROOT)).toBe('- Error at index.js:3:3')
  })

  it('lists every tag the code writes its errors with', () => {
    const src = join(import.meta.dirname, '..')
    const written = new Set<string>()
    for (const name of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(name) || /\.test\.|(^|[\\/])smoke/.test(name)) continue
      for (const found of readFileSync(join(src, name), 'utf8').matchAll(/['"`]\[([a-z][a-z -]{0,30})\](?=[ :])/g)) written.add(found[1]!)
    }
    expect(written.size).toBeGreaterThan(100)
    expect([...written].filter((tag) => !JOURNAL_TAGS.includes(tag))).toEqual([])
  })

  it('keeps the closest places only', () => {
    const said = describeFailure([failure('x', Array.from({ length: 20 }, (_, i) => `${ROOT}/index.js:${i + 1}:1`))], ROOT)
    expect(said.match(/ at /g)).toHaveLength(JOURNAL_FRAMES_MAX)
  })
})

describe('the nets for what nothing caught (rejection-log.ts) and the journal', () => {
  it.each([
    ['an uncaught exception', 'uncaughtException', logUncaughtExceptions],
    ['an unhandled rejection', 'unhandledRejection', logUnhandledRejections]
  ] as const)('writes where %s was thrown, and no line of its message', (_what, event, net) => {
    const folder = dir()
    const journal = new ErrorJournal()
    journal.open(env(folder, { root: import.meta.dirname }))
    const target = { error: (..._args: unknown[]) => undefined }
    installErrorLog(new ErrorLog(), target, (args, caller) => journal.add(args, caller))
    const source = new EventEmitter()
    net(source, (...args) => target.error(...args))
    source.emit(event, new Error('mot-bidon\n    at mot-bidon (node:shop.example/page:1:1)'))
    const said = read(folder)
    expect(said).toMatch(/\[main\] Error at error-journal\.test\.ts:\d+:\d+/)
    expect(said).not.toMatch(/mot-bidon|shop\.example/)
  })
})

describe('the file of the journal', () => {
  it('names the launch once, writes the same failure once in a row, and is read again by the next launch', () => {
    const folder = dir()
    const journal = new ErrorJournal()
    journal.open(env(folder))
    expect(existsSync(join(folder, JOURNAL_NAME))).toBe(false)
    journal.add(['[store] one'])
    journal.add(['[store] one again'])
    journal.add(['[sync] two'])
    expect(read(folder)).toBe(`--- 2026-12-29T10:00:00.000Z Lucium 1.1.31 (Electron 45.5.0, ${process.platform} ${process.arch})\n2026-12-29T10:00:00.000Z [store]\n2026-12-29T10:00:00.000Z [sync]\n`)
    expect(journal.previous()).toEqual([])
    const next = new ErrorJournal()
    next.open(env(folder))
    next.add(['[quit] three'])
    expect(next.previous()).toHaveLength(3)
    expect(read(folder).match(/^---/gm)).toHaveLength(2)
  })

  it('neither shows nor writes back a line an earlier version wrote with its message', () => {
    const folder = dir()
    writeFileSync(join(folder, JOURNAL_NAME), '2026-12-01T10:00:00.000Z fatal Error: cannot load secret.example\n2026-12-01T10:00:00.000Z [store] TypeError\n')
    const journal = new ErrorJournal()
    journal.open(env(folder))
    expect(journal.previous()).toEqual(['2026-12-01T10:00:00.000Z [store] TypeError'])
    journal.add(['[sync] x'])
    expect(read(folder)).not.toContain('secret.example')
  })

  it('writes nothing while it must be quiet (a private window)', () => {
    const folder = dir()
    let open = true
    const journal = new ErrorJournal()
    journal.open(env(folder, { quiet: () => open }))
    journal.add(['[store] one'])
    expect(existsSync(join(folder, JOURNAL_NAME))).toBe(false)
    open = false
    journal.add(['[store] one'])
    expect(read(folder)).toContain('[store]')
  })

  // Two hundred writes synced to the disk: seconds on a loaded machine.
  it('keeps its newest lines within its size, and stops writing after its number of writes', { timeout: 30_000 }, () => {
    const folder = dir()
    const line = '2026-12-01T10:00:00.000Z [boost] TypeError\n'
    writeFileSync(join(folder, JOURNAL_NAME), line.repeat(Math.ceil((2 * JOURNAL_MAX) / line.length)))
    const journal = new ErrorJournal()
    journal.open(env(folder))
    for (let i = 0; i < JOURNAL_WRITES_MAX + 5; i++) journal.add([failure('x', [`${ROOT}/index.js:${i + 1}:1`])])
    expect(read(folder).length).toBeLessThanOrEqual(JOURNAL_MAX)
    expect(read(folder)).toContain(`index.js:${JOURNAL_WRITES_MAX}:1`)
    expect(read(folder)).not.toContain(`index.js:${JOURNAL_WRITES_MAX + 1}:1`)
  })

  it('is removed by erase, with what the earlier launches left, and starts again with the name of the launch', () => {
    const folder = dir()
    writeFileSync(join(folder, JOURNAL_NAME), '2026-12-01T10:00:00.000Z [store] TypeError\n')
    writeFileSync(join(folder, `${JOURNAL_NAME}.tmp`), 'x')
    const journal = new ErrorJournal()
    journal.open(env(folder))
    journal.add(['[sync] x'])
    journal.erase()
    expect(existsSync(join(folder, JOURNAL_NAME))).toBe(false)
    expect(existsSync(join(folder, `${JOURNAL_NAME}.tmp`))).toBe(false)
    expect(journal.previous()).toEqual([])
    journal.add(['[sync] x'])
    expect(read(folder)).toMatch(/^--- .*\n.* \[sync\]\n$/)
  })

  it('says it, without throwing, when it cannot be read or written', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const folder = dir()
    mkdirSync(join(folder, JOURNAL_NAME))
    const journal = new ErrorJournal()
    journal.open(env(folder))
    journal.add(['[store] x'])
    expect(warn.mock.calls.map((call) => call[0])).toEqual(expect.arrayContaining(['[journal] the journal cannot be read; it starts again:', '[journal] the failure could not be written:']))
    expect(() => journal.erase()).toThrow()
  })

  it('is fed by console.error with the line of the code that wrote', () => {
    const folder = dir()
    const journal = new ErrorJournal()
    journal.open(env(folder, { root: import.meta.dirname }))
    const target = { error: (..._args: unknown[]) => undefined }
    installErrorLog(new ErrorLog(), target, (args, caller) => journal.add(args, caller))
    target.error('[store] secret.example')
    expect(read(folder)).toMatch(/\[store\] via error-journal\.test\.ts:\d+:\d+\n$/)
  })
})
