import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { frenchSpaces } from './french-typography'
import { setLanguage } from './i18n'
import { internalSnapshot } from './internal-snapshot'
import { cleanProfileOverrides } from './profiles'
import { createInitialState, reduce } from './sidebar'
import { ExtensionJournal, JOURNAL_MAX, JOURNAL_MESSAGE_MAX, JOURNAL_PER_KEY_MAX, cleanJournalText, extensionIdOfUrl, filterJournal, fromLucium, journalCopyText, journalCounts, journalRuns, noiseKey, noiseMark, noiseOf, previousEvent, pageLevel, whereOf, workerLevel, type JournalEntry } from './extension-journal'

const A = 'a'.repeat(32)
const B = 'b'.repeat(32)

const entry = (over: Partial<Omit<JournalEntry, 'id'>> = {}): Omit<JournalEntry, 'id'> => ({ at: 1, level: 'error', source: 'worker', extensionId: A, profileId: 'default', message: 'boom', ...over })

describe('what an extension prints is cleaned before it is kept', () => {
  it('keeps the lines of a stack trace and drops every other control and invisible character', () => {
    expect(cleanJournalText('a\nb\tc\r\nd')).toBe('a\nb\tc\nd')
    expect(cleanJournalText('x\u0000y‮z​')).toBe('x y z ')
  })

  it('cuts a message at the limit, with a mark', () => {
    const long = cleanJournalText('x'.repeat(JOURNAL_MESSAGE_MAX + 50))
    expect(long.length).toBe(JOURNAL_MESSAGE_MAX + 1)
    expect(long.endsWith('…')).toBe(true)
  })

  it('answers an empty text for anything that is not text', () => {
    expect(cleanJournalText(42)).toBe('')
    expect(cleanJournalText(undefined)).toBe('')
  })
})

describe('where a message comes from', () => {
  it('reads the id of the extension in its address, and only in a well-formed one', () => {
    expect(extensionIdOfUrl(`chrome-extension://${A}/background.js`)).toBe(A)
    expect(extensionIdOfUrl(`chrome-extension://${A}`)).toBe(A)
    for (const url of ['https://example.com/sw.js', `chrome-extension://${A}x/a.js`, 'chrome-extension://short/a.js', `chrome-extension://${'z'.repeat(32)}/a.js`, '', 7, undefined]) expect(extensionIdOfUrl(url), String(url)).toBeUndefined()
  })

  it('shortens the file to its path inside the extension, with the line', () => {
    expect(whereOf(`chrome-extension://${A}/src/background.js`, 12)).toBe('src/background.js:12')
    expect(whereOf(`chrome-extension://${A}/background.js`, 0)).toBe('background.js')
    expect(whereOf('', 3)).toBeUndefined()
  })

  it('keeps the levels that say something, for a worker (a number) and for a page (a word)', () => {
    expect([0, 1, 2, 3, 4].map(workerLevel)).toEqual([null, 'info', 'warning', 'error', null])
    expect(['debug', 'info', 'warning', 'error', 'verbose'].map(pageLevel)).toEqual([null, 'info', 'warning', 'error', null])
  })
})

describe('the journal', () => {
  it('numbers the entries and gives back those after a number', () => {
    const journal = new ExtensionJournal()
    const first = journal.add(entry({ message: 'one' }))
    journal.add(entry({ message: 'two' }))
    expect(first.id).toBe(1)
    expect(journal.list({ since: 1 }).map((e) => e.message)).toEqual(['two'])
    expect(journal.lastId()).toBe(2)
    expect(journal.list({ since: 2 })).toEqual([])
  })

  it('keeps the most recent entries within the bound of the whole journal', () => {
    const journal = new ExtensionJournal()
    for (let i = 0; i < JOURNAL_MAX + 25; i++) journal.add(entry({ extensionId: `${'abcdefghijklmnop'[i % 16]}`.repeat(32), message: `m${i}` }))
    const kept = journal.list()
    expect(kept).toHaveLength(JOURNAL_MAX)
    expect(kept[0]!.message).toBe('m25')
    expect(kept.at(-1)!.message).toBe(`m${JOURNAL_MAX + 24}`)
  })

  it('does not let one chatty extension push the errors of another out', () => {
    const journal = new ExtensionJournal()
    journal.add(entry({ extensionId: B, message: 'the error that matters' }))
    for (let i = 0; i < JOURNAL_PER_KEY_MAX + 100; i++) journal.add(entry({ message: `noise ${i}` }))
    expect(journal.list({ extensionId: B }).map((e) => e.message)).toEqual(['the error that matters'])
    expect(journal.list({ extensionId: A })).toHaveLength(JOURNAL_PER_KEY_MAX)
  })

  it('says a failed load of a folder once, with the newest time, however many profiles tried it', () => {
    const journal = new ExtensionJournal()
    const load = { source: 'load' as const, where: '/work/ext', message: 'manifest.json is not valid' }
    journal.add(entry({ ...load, profileId: 'default', at: 1 }))
    journal.add(entry({ ...load, profileId: 'work', at: 2 }))
    journal.add(entry({ ...load, message: 'another problem', at: 3 }))
    expect(journal.list().map((e) => [e.message, e.at])).toEqual([
      ['manifest.json is not valid', 2],
      ['another problem', 3]
    ])
  })

  it('clears by extension and profile, or everything, and says how many went', () => {
    const journal = new ExtensionJournal()
    journal.add(entry())
    journal.add(entry({ profileId: 'work' }))
    journal.add(entry({ extensionId: B }))
    expect(journal.clear({ extensionId: A, profileId: 'work' })).toBe(1)
    expect(journal.list()).toHaveLength(2)
    expect(journal.clear({ extensionId: A })).toBe(1)
    expect(journal.list().map((e) => e.extensionId)).toEqual([B])
    expect(journal.clear()).toBe(1)
    expect(journal.list()).toEqual([])
  })

  it('forgets the entries it is given by their numbers, and no other', () => {
    const journal = new ExtensionJournal()
    const kept = journal.add({ at: 1, level: 'error', source: 'worker', profileId: 'default', extensionId: 'a'.repeat(32), message: 'kept' })
    const gone = journal.add({ at: 2, level: 'error', source: 'load', profileId: 'default', message: 'gone', where: '/work/dev' })
    journal.remove([gone.id, 999])
    expect(journal.list().map((entry) => entry.id)).toEqual([kept.id])
  })

  it('does not reuse a number after a clear: a reader that asks "since" never sees an entry twice', () => {
    const journal = new ExtensionJournal()
    journal.add(entry())
    journal.clear()
    expect(journal.add(entry()).id).toBe(2)
  })
})

describe('the lines of the journal as the page shows them', () => {
  const at = (id: number, over: Partial<Omit<JournalEntry, 'id'>> = {}): JournalEntry => ({ id, ...entry({ at: id, ...over }) })

  it('says one message sent twelve times once, with its count, at the time of its last occurrence', () => {
    const noise = Array.from({ length: 12 }, (_, i) => at(i + 1, { message: 'Receiving end does not exist', where: 'background.js' }))
    const runs = journalRuns(noise)
    expect(runs).toHaveLength(1)
    expect(runs[0]!.count).toBe(12)
    expect(runs[0]!.entry.id).toBe(12)
  })

  it('keeps apart what is not the same message, level, place or extension, and puts the lines in the order of their last occurrence', () => {
    const runs = journalRuns([
      at(1, { message: 'a' }),
      at(2, { message: 'b' }),
      at(3, { message: 'a' }),
      at(4, { message: 'a', level: 'warning' }),
      at(5, { message: 'a', where: 'x.js:1' }),
      at(6, { message: 'a', extensionId: B })
    ])
    expect(runs.map((r) => [r.entry.id, r.count])).toEqual([[2, 1], [3, 2], [4, 1], [5, 1], [6, 1]])
  })

  it('gives nothing for an empty journal', () => {
    expect(journalRuns([])).toEqual([])
  })
})

describe('reading an error', () => {
  const at = (id: number, over: Partial<JournalEntry> = {}): JournalEntry => ({ ...entry(), id, ...over })

  it('copies the level, the source, the place, the time and the whole message, its lines kept', () => {
    setLanguage('fr')
    const trace = 'TypeError: x is undefined\n    at a (background.js:12:3)\n    at b (background.js:40:1)'
    expect(journalCopyText(at(1, { message: trace, where: 'background.js:12', at: Date.UTC(2026, 11, 23, 10) }))).toBe(
      frenchSpaces(`Niveau : Erreur\nSource : Service worker\nOù : background.js:12\nHorodatage : 2026-12-23T10:00:00.000Z\nMessage :\n${trace}`)
    )
  })

  it('finds what the same extension said just before, passing over the earlier times of the same error', () => {
    const entries = [at(1, { message: 'fetch sent' }), at(2), at(3, { extensionId: B, message: 'other extension' }), at(4, { profileId: 'work', message: 'other profile' }), at(5)]
    expect(previousEvent(entries, entries[4]!)?.message).toBe('fetch sent')
    expect(previousEvent(entries, entries[0]!)).toBeUndefined()
    expect(previousEvent(entries, at(9, { extensionId: undefined }))).toBeUndefined()
  })

  it('filters by level, brings back the known noise only when asked, with nothing for an empty journal or a view nothing matches', () => {
    const entries = [at(1), at(2, { level: 'warning' }), at(3, { level: 'info' }), at(4, { message: 'marked' })]
    const noise = new Set([noiseKey(entries[3]!)])
    const all = new Set(['error', 'warning', 'info'] as const)
    expect(filterJournal(entries, { levels: all, noisy: false }, noise).map((e) => e.id)).toEqual([1, 2, 3])
    expect(filterJournal(entries, { levels: new Set(['warning']), noisy: false }, noise).map((e) => e.id)).toEqual([2])
    expect(filterJournal(entries, { levels: new Set(), noisy: true }, noise).map((e) => e.id)).toEqual([4])
    expect(filterJournal(entries, { levels: new Set(), noisy: false }, noise)).toEqual([])
    expect(filterJournal([], { levels: all, noisy: true })).toEqual([])
  })

  it('does not count an error marked as known noise, in that extension and profile only, and stores no word of the message', () => {
    const entries = [at(1, { message: 'https://x.test/?token=abc' }), at(2, { profileId: 'work', message: 'https://x.test/?token=abc' }), at(3, { message: 'other' })]
    expect(noiseMark(entries[0]!)).toMatch(/^a{32}:[0-9a-f]{16}$/)
    expect(noiseMark(entries[0]!)).not.toBe(noiseMark(entries[2]!))
    expect(journalCounts(entries).errors).toBe(3)
    expect(journalCounts(entries, noiseOf({ default: { extensionNoise: [noiseMark(entries[0]!)] } })).errors).toBe(2)
    expect(entries).toHaveLength(3)
  })

  it('keeps the marks in the state: written by their own action, read back, never taken from a file of elsewhere', () => {
    const mark = noiseMark(at(1))
    let n = 0
    const ctx = { now: 1, newId: () => `id${n++}` }
    const state = createInitialState(ctx)
    const marked = reduce(state, { type: 'extension/set-noise', profileId: 'default', mark, known: true }, ctx)
    expect(marked.settings.profiles['default']?.extensionNoise).toEqual([mark])
    expect(cleanProfileOverrides(JSON.parse(JSON.stringify(marked.settings.profiles)))['default']?.extensionNoise).toEqual([mark])
    expect(cleanProfileOverrides({ default: { extensionNoise: ['boom', 3] } })).toEqual({})
    expect(reduce(state, { type: 'extension/set-noise', profileId: 'default', mark: 'boom', known: true }, ctx)).toBe(state)
    expect(reduce(marked, { type: 'extension/set-noise', profileId: 'default', mark, known: false }, ctx).settings.profiles['default']).toBeUndefined()
    expect(internalSnapshot({ extensions: [], platform: 'darwin', scrollBarsAlways: false, state: { settings: marked.settings } } as never, false).state.settings.profiles['default']?.extensionNoise).toEqual([mark])
    const restored = reduce(state, { type: 'state/restore', state: marked } as never, ctx)
    expect(restored.settings.profiles['default']?.extensionNoise).toBeUndefined()
  })

  it('says a line is Lucium’s only when the browser wrote it or it starts with the words of our code', () => {
    const ours = [
      '[lucium] chrome.tabs.move does not reorder tabs here',
      'Uncaught (in promise) Error: Lucium does not let an extension open this.',
      'Uncaught Error: Lucium: runtime.connect is not provided to a script injected after a click.',
      'NotSupportedError: Lucium: this page cannot play the samples'
    ]
    for (const message of ours) expect(fromLucium(at(1, { message })), message).toBe(true)
    expect(fromLucium(at(1, { source: 'browser', level: 'warning', message: 'asked for cookies: refused' }))).toBe(true)
    for (const message of ['boom', 'Error: could not reach Lucium: offline', "TypeError: Cannot read properties of undefined (reading 'onClicked')"]) expect(fromLucium(at(1, { message })), message).toBe(false)
    // A failed load is always a sentence Lucium writes (a refusal of the manifest, or what Chromium said put in words).
    const load = at(1, { source: 'load', message: 'manifest.json n’a pas de name', where: '/work/ext' })
    expect(fromLucium(load)).toBe(true)
    expect(journalCounts([load])).toEqual({ errors: 1, lucium: 1, warnings: 0 })
  })

  it('knows every message of Lucium that an extension can print, wherever the source writes it', () => {
    const src = fileURLToPath(new URL('..', import.meta.url))
    const swept = new Set<string>()
    for (const file of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
      const name = file.replaceAll('\\', '/')
      if (!/\.tsx?$/.test(name) || /\.test|test-support|smoke|i18n-/.test(name)) continue
      // A literal that opens with « Lucium » and goes on as a sentence (not a font or a product name: « Lucium Inter »), or with « [lucium] ».
      for (const [, words] of readFileSync(join(src, name), 'utf8').matchAll(/['"`]((?:Lucium(?: [a-z]|:)|\[lucium\] )[^'"`$\n]*)/g)) {
        swept.add(name)
        // What is printed on the console is read as it is; an error comes with what Chromium puts before it.
        const read = words!.startsWith('[') ? [words!] : [words!, `Uncaught (in promise) Error: ${words}`, `Unchecked runtime.lastError: ${words}`]
        for (const message of read) expect(fromLucium(at(1, { message })), `${name}: ${message}`).toBe(true)
      }
    }
    const writers = ['shared/extension-proxy.ts', 'shared/extension-site-apis.ts', 'shared/extension-data.ts', 'shared/declarative-content.ts', 'shared/tab-capture.ts', 'main/engine/user-scripts.ts', 'main/engine/proxy-pilot.ts', 'main/shell/extension-site-apis.ts', 'preload/extension-shims.ts', 'preload/lent-tab-runtime.ts']
    expect(writers.filter((name) => !swept.has(name))).toEqual([])
  })
})
