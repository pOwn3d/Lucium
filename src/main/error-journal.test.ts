import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installErrorLog, ErrorLog } from './error-log'
import { describeFailure, ErrorJournal, JOURNAL_FRAMES_MAX, JOURNAL_MAX, JOURNAL_NAME, JOURNAL_WRITES_MAX, type JournalEnv } from './error-journal'
import { tempDir } from './temp-dir'

const ROOT = '/Applications/Lucium.app/Contents/Resources/app.asar/out/main'
const dir = () => tempDir('lucium-journal-')
const env = (folder: string, extra: Partial<JournalEnv> = {}): JournalEnv => ({ dir: folder, root: ROOT, version: '1.1.31', electron: '45.5.0', quiet: () => false, now: () => Date.UTC(2026, 11, 29, 10), ...extra })
const read = (folder: string): string => readFileSync(join(folder, JOURNAL_NAME), 'utf8')
const failure = (message: string, stack: string[], code?: string): Error => {
  const error = Object.assign(new TypeError(message), code ? { code } : {})
  error.stack = `TypeError: ${message}\n${stack.map((line) => `    at ${line}`).join('\n')}`
  return error
}
afterEach(() => vi.restoreAllMocks())

describe('what the journal says of a failure', () => {
  it('keeps the tag, the class, the code and the places in the code, and nothing of the message', () => {
    const error = failure('getaddrinfo ENOTFOUND secret.example token=abc123', [`Resolver.lookup (${ROOT}/index.js:12:3)`, `file://${ROOT}/chunks/store-a1b2.js:4:9`, 'node:internal/process/task_queues:95:5'], 'ENOTFOUND')
    const said = describeFailure(['[site] the data of bare.example failed for /Users/jane/film.mkv', 'https://shop.example/?t=1', error], ROOT, `Error\n    at keep (${ROOT}/index.js:90:1)`)
    expect(said).toBe('[site] TypeError ENOTFOUND at Resolver.lookup (index.js:12:3) at store-a1b2.js:4:9 at node:internal/process/task_queues:95:5 via keep (index.js:90:1)')
  })

  it('takes no place from the message, nor from a file that is not Lucium’s', () => {
    const inMessage = failure(`boom\n    at secretsite (${ROOT}/index.js:1:1)`, ['visit (https://private.example/a.js:3:4)', '/Users/jane/other/script.js:1:1', `${ROOT}/index.js:5:6`])
    expect(describeFailure([inMessage], ROOT)).toBe('- TypeError at index.js:5:6')
  })

  it('reads a stack that was turned into text, and drops a tag, a class or a code that could be words of a page', () => {
    const text = `RangeError: secret.example\n    at run (${ROOT}/index.js:7:2)`
    expect(describeFailure(['[main] rejected:', text], ROOT)).toBe('[main] RangeError at run (index.js:7:2)')
    const odd = Object.assign(new Error('x'), { name: 'secret.example', code: 'secret.example' })
    odd.stack = undefined
    expect(describeFailure(['[Mon Secret] x', odd], ROOT)).toBe('- Error')
  })

  it('keeps the closest places only', () => {
    const said = describeFailure([failure('x', Array.from({ length: 20 }, (_, i) => `${ROOT}/index.js:${i + 1}:1`))], ROOT)
    expect(said.match(/ at /g)).toHaveLength(JOURNAL_FRAMES_MAX)
  })
})

describe('the file of the journal', () => {
  it('names the launch once, writes the same failure once in a row, and is read again by the next launch', () => {
    const folder = dir()
    const journal = new ErrorJournal()
    journal.open(env(folder))
    expect(existsSync(join(folder, JOURNAL_NAME))).toBe(false)
    journal.add(['[a] one'])
    journal.add(['[a] one again'])
    journal.add(['[b] two'])
    expect(read(folder)).toBe(`--- 2026-12-29T10:00:00.000Z Lucium 1.1.31 (Electron 45.5.0, ${process.platform} ${process.arch})\n2026-12-29T10:00:00.000Z [a]\n2026-12-29T10:00:00.000Z [b]\n`)
    expect(journal.previous()).toEqual([])
    const next = new ErrorJournal()
    next.open(env(folder))
    next.add(['[c] three'])
    expect(next.previous()).toHaveLength(3)
    expect(read(folder).match(/^---/gm)).toHaveLength(2)
  })

  it('neither shows nor writes back a line an earlier version wrote with its message', () => {
    const folder = dir()
    writeFileSync(join(folder, JOURNAL_NAME), '2026-12-01T10:00:00.000Z fatal Error: cannot load secret.example\n2026-12-01T10:00:00.000Z [a] TypeError\n')
    const journal = new ErrorJournal()
    journal.open(env(folder))
    expect(journal.previous()).toEqual(['2026-12-01T10:00:00.000Z [a] TypeError'])
    journal.add(['[b] x'])
    expect(read(folder)).not.toContain('secret.example')
  })

  it('writes nothing while it must be quiet (a private window)', () => {
    const folder = dir()
    let open = true
    const journal = new ErrorJournal()
    journal.open(env(folder, { quiet: () => open }))
    journal.add(['[a] one'])
    expect(existsSync(join(folder, JOURNAL_NAME))).toBe(false)
    open = false
    journal.add(['[a] one'])
    expect(read(folder)).toContain('[a]')
  })

  it('keeps its newest lines within its size, and stops writing after its number of writes', () => {
    const folder = dir()
    const line = '2026-12-01T10:00:00.000Z [old] TypeError\n'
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
    writeFileSync(join(folder, JOURNAL_NAME), '2026-12-01T10:00:00.000Z [a] TypeError\n')
    writeFileSync(join(folder, `${JOURNAL_NAME}.tmp`), 'x')
    const journal = new ErrorJournal()
    journal.open(env(folder))
    journal.add(['[b] x'])
    journal.erase()
    expect(existsSync(join(folder, JOURNAL_NAME))).toBe(false)
    expect(existsSync(join(folder, `${JOURNAL_NAME}.tmp`))).toBe(false)
    expect(journal.previous()).toEqual([])
    journal.add(['[b] x'])
    expect(read(folder)).toMatch(/^--- .*\n.* \[b\]\n$/)
  })

  it('says it, without throwing, when it cannot be read or written', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const folder = dir()
    mkdirSync(join(folder, JOURNAL_NAME))
    const journal = new ErrorJournal()
    journal.open(env(folder))
    journal.add(['[a] x'])
    expect(warn.mock.calls.map((call) => call[0])).toEqual(expect.arrayContaining(['[journal] the journal cannot be read; it starts again:', '[journal] the failure could not be written:']))
    expect(() => journal.erase()).toThrow()
  })

  it('is fed by console.error with the line of the code that wrote', () => {
    const folder = dir()
    const journal = new ErrorJournal()
    journal.open(env(folder, { root: import.meta.dirname }))
    const target = { error: (..._args: unknown[]) => undefined }
    installErrorLog(new ErrorLog(), target, (args, caller) => journal.add(args, caller))
    target.error('[a] secret.example')
    expect(read(folder)).toMatch(/\[a\] via (?:[\w.<> ]+ \()?error-journal\.test\.ts:\d+:\d+\)?\n$/)
  })
})
