import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { PROFILE_COPY_MARKER } from '@shared/profile-copy'
import { DATA_FILE_MAX_BYTES } from './persist'
import { PageIndexBook, followIndexSettings, pageIndexFileName } from './page-index'

const body = (s: string): string => `${s} ${'lorem ipsum dolor sit amet '.repeat(3)}`
const dir = (): string => mkdtempSync(join(tmpdir(), 'lucium-page-index-'))

describe('pageIndexFileName', () => {
  it('follows the names of the histories', () => {
    expect(pageIndexFileName('default')).toBe('page-index.json')
    expect(pageIndexFileName('travail')).toBe('page-index-travail.json')
    expect(pageIndexFileName('Travail')).toBe('page-index-~travail.json')
  })
})

describe('PageIndexBook', () => {
  it('keeps a page, finds it by its text, and gives it back after a restart', () => {
    const d = dir()
    const book = new PageIndexBook(d)
    book.of('default').add({ url: 'https://a.org/', title: 'A', text: body('la tarte Tatin'), at: 1 })
    expect(book.of('default').search('tatin').map((m) => m.url)).toEqual(['https://a.org/'])
    expect(book.flush()).toBe(true)
    expect(new PageIndexBook(d).of('default').search('tatin')).toHaveLength(1)
  })
  it('erases at launch what earlier versions kept from private windows, and nothing else', () => {
    const d = dir()
    for (const name of ['page-index-private.json', 'page-index-private.json.corrupt-2026', 'page-index-private.json.tmp', 'page-index-private.json.tmp-async', 'page-index.json', 'page-index-travail.json', 'history.json']) writeFileSync(join(d, name), '[]')
    new PageIndexBook(d)
    expect(readdirSync(d).sort()).toEqual(['history.json', 'page-index-travail.json', 'page-index.json'])
  })
  // A fake appData: the data folder of Lucium and, beside it, the copies made before an update (profile-copy.ts). 1.1.21 copies the private index
  // just before it installs the version that erases it.
  it('erases at launch the private index from the copies of the profile Lucium made, and nothing else there', () => {
    const root = dir()
    const data = join(root, 'Lucium')
    const copies = join(root, 'lucium-profile-backups')
    const privates = ['page-index-private.json', 'page-index-private.json.corrupt-2026', 'page-index-private.json.tmp', 'page-index-private.json.tmp-async']
    const others = ['page-index.json', 'page-index-private-2.json', 'page-index-travail.json', 'state.json']
    const fill = (folder: string, marked: boolean): void => {
      mkdirSync(folder, { recursive: true })
      for (const name of [...privates, ...others]) writeFileSync(join(folder, name), '[]')
      if (marked) writeFileSync(join(folder, PROFILE_COPY_MARKER), '')
    }
    fill(data, false)
    fill(join(copies, '20261210-100000-1.1.21'), true)
    fill(join(copies, '20261201-100000-1.1.20'), true)
    fill(join(copies, '20261216-100000-1.1.21.partial'), false)
    fill(join(copies, 'notes.partial'), false)
    fill(join(copies, 'kept-by-hand'), false)
    new PageIndexBook(data)
    for (const name of ['20261210-100000-1.1.21', '20261201-100000-1.1.20']) expect(readdirSync(join(copies, name)).sort()).toEqual([PROFILE_COPY_MARKER, ...others].sort())
    expect(readdirSync(join(copies, '20261216-100000-1.1.21.partial')).sort()).toEqual([...others].sort())
    expect(readdirSync(data).sort()).toEqual([...others].sort())
    for (const name of ['kept-by-hand', 'notes.partial']) expect(readdirSync(join(copies, name)).sort()).toEqual([...privates, ...others].sort())
  })
  // A link may point anywhere: neither a copies folder nor a copy that is one is gone through.
  it.skipIf(process.platform === 'win32')('follows no link to erase', () => {
    const root = dir()
    const elsewhere = join(root, 'elsewhere')
    mkdirSync(elsewhere)
    writeFileSync(join(elsewhere, PROFILE_COPY_MARKER), '')
    writeFileSync(join(elsewhere, 'page-index-private.json'), '[]')
    mkdirSync(join(root, 'a', 'lucium-profile-backups'), { recursive: true })
    symlinkSync(elsewhere, join(root, 'a', 'lucium-profile-backups', '20261210-100000-1.1.21'))
    symlinkSync(elsewhere, join(root, 'a', 'lucium-profile-backups', '20261211-100000-1.1.21.partial'))
    const unfinished = join(root, 'a', 'lucium-profile-backups', '20261212-100000-1.1.21.partial')
    mkdirSync(unfinished)
    symlinkSync(join(elsewhere, 'page-index-private.json'), join(unfinished, 'page-index-private.json'))
    symlinkSync(elsewhere, join(unfinished, 'page-index-private.json.tmp'))
    mkdirSync(join(root, 'b'))
    symlinkSync(root, join(root, 'b', 'lucium-profile-backups'))
    new PageIndexBook(join(root, 'a', 'Lucium'))
    new PageIndexBook(join(root, 'b', 'Lucium'))
    expect(readdirSync(unfinished)).toEqual([])
    expect(existsSync(join(elsewhere, 'page-index-private.json'))).toBe(true)
  })
  it.skipIf(process.platform === 'win32')('takes for a marker a plain file only', () => {
    const root = dir()
    const copies = join(root, 'lucium-profile-backups')
    const asFolder = join(copies, '20261201-100000-1.1.20')
    const asLink = join(copies, '20261210-100000-1.1.21')
    mkdirSync(join(asFolder, PROFILE_COPY_MARKER), { recursive: true })
    mkdirSync(asLink)
    writeFileSync(join(root, 'marker'), '')
    symlinkSync(join(root, 'marker'), join(asLink, PROFILE_COPY_MARKER))
    for (const folder of [asFolder, asLink]) writeFileSync(join(folder, 'page-index-private.json'), '[]')
    new PageIndexBook(join(root, 'Lucium'))
    for (const folder of [asFolder, asLink]) expect(existsSync(join(folder, 'page-index-private.json'))).toBe(true)
  })
  it('says a copy it could not clean, and goes on with the others', () => {
    const root = dir()
    const copies = join(root, 'lucium-profile-backups')
    // A folder under the name of the index: it cannot be removed as a file.
    for (const copy of ['20261201-100000-1.1.20', '20261210-100000-1.1.21']) {
      mkdirSync(join(copies, copy), { recursive: true })
      writeFileSync(join(copies, copy, PROFILE_COPY_MARKER), '')
    }
    mkdirSync(join(copies, '20261201-100000-1.1.20', 'page-index-private.json'))
    writeFileSync(join(copies, '20261210-100000-1.1.21', 'page-index-private.json'), '[]')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    new PageIndexBook(join(root, 'Lucium'))
    expect(error).toHaveBeenCalledWith(expect.stringContaining('20261201-100000-1.1.20'), expect.anything())
    expect(existsSync(join(copies, '20261210-100000-1.1.21', 'page-index-private.json'))).toBe(false)
    error.mockRestore()
  })
  it('keeps the profiles apart', () => {
    const book = new PageIndexBook(dir())
    book.of('default').add({ url: 'https://a.org/', title: 'A', text: body('secret'), at: 1 })
    expect(book.of('travail').search('secret')).toEqual([])
  })
  it('forgets a page, and a whole profile with its file', () => {
    const d = dir()
    const book = new PageIndexBook(d)
    book.of('default').add({ url: 'https://a.org/', title: 'A', text: body('alpha'), at: 1 })
    book.of('default').add({ url: 'https://b.org/', title: 'B', text: body('beta'), at: 2 })
    expect(book.of('default').remove('https://a.org/')).toBe(true)
    expect(book.of('default').remove('https://a.org/')).toBe(false)
    book.flush()
    expect(existsSync(join(d, 'page-index.json'))).toBe(true)
    expect(book.erase('default')).toBe(true)
    expect(existsSync(join(d, 'page-index.json'))).toBe(false)
    expect(book.of('default').search('beta')).toEqual([])
  })
  it('eraseAll removes the files of every profile, those never opened in this run included', () => {
    const d = dir()
    const first = new PageIndexBook(d)
    first.of('default').add({ url: 'https://a.org/', title: 'A', text: body('alpha'), at: 1 })
    first.of('travail').add({ url: 'https://b.org/', title: 'B', text: body('beta'), at: 2 })
    first.flush()
    writeFileSync(join(d, 'history.json'), '[]')
    const second = new PageIndexBook(d)
    expect(second.eraseAll()).toBe(true)
    expect(existsSync(join(d, 'page-index.json'))).toBe(false)
    expect(existsSync(join(d, 'page-index-travail.json'))).toBe(false)
    expect(readFileSync(join(d, 'history.json'), 'utf8')).toBe('[]')
  })
  it('eraseAll and erase also remove the files set aside, left over or being written, and nothing else', () => {
    const d = dir()
    const leftovers = ['page-index.json.corrupt-1763000000000', 'page-index.json.corrupt-1763000000000-1', 'page-index.json.future-1763000000000', 'page-index.json.tmp', 'page-index-travail.json.tmp-async', 'page-index-travail.json.corrupt-1763000000001']
    const others = ['history.json', 'history.json.corrupt-1763000000000', 'page-index-notes.txt', 'page-index.json.bak']
    for (const name of [...leftovers, ...others]) writeFileSync(join(d, name), '"secret text of a page"')
    expect(new PageIndexBook(d).eraseAll()).toBe(true)
    expect(readdirSync(d).sort()).toEqual([...others].sort())
    for (const name of leftovers) writeFileSync(join(d, name), '"secret text of a page"')
    expect(new PageIndexBook(d).erase('travail')).toBe(true)
    expect(readdirSync(d).filter((name) => name.startsWith('page-index-travail'))).toEqual([])
    expect(readdirSync(d)).toContain('page-index.json.corrupt-1763000000000')
  })
  it('a file set aside because it could not be read is gone after eraseAll', () => {
    const d = dir()
    writeFileSync(join(d, 'page-index.json'), '{"secret text of a page"')
    const book = new PageIndexBook(d)
    expect(book.of('default').size()).toBe(0)
    expect(readdirSync(d).some((name) => name.startsWith('page-index.json.corrupt-'))).toBe(true)
    expect(book.eraseAll()).toBe(true)
    expect(readdirSync(d)).toEqual([])
  })
  it('does not read a file past the bound: it is set aside unread, and the index starts from none', () => {
    const d = dir()
    const path = join(d, 'page-index.json')
    // Valid JSON (an empty list and blanks): only the size can make it refused.
    writeFileSync(path, Buffer.concat([Buffer.from('[]'), Buffer.alloc(DATA_FILE_MAX_BYTES, 0x20)]))
    const book = new PageIndexBook(d)
    expect(book.of('default').size()).toBe(0)
    expect(existsSync(path)).toBe(false)
    expect(readdirSync(d).filter((name) => name.startsWith('page-index.json.corrupt-'))).toHaveLength(1)
    // Writes a file of the size of the bound, which is slow on a loaded Windows runner (it timed out at the default 5 s there).
  }, 30_000)
  it('sets aside a file it cannot read and starts again from none', () => {
    const d = dir()
    writeFileSync(join(d, 'page-index.json'), '{not json')
    const book = new PageIndexBook(d)
    expect(book.of('default').search('x')).toEqual([])
    expect(existsSync(join(d, 'page-index.json'))).toBe(false)
  })
})

describe('followIndexSettings', () => {
  function store(on: boolean) {
    let state = { settings: { pageContentIndex: on, pageIndexExcludedHosts: [] as string[], pageIndexOffSpaces: [] as string[] } }
    const listeners = new Set<(s: typeof state) => void>()
    return {
      get: () => state,
      subscribe: (l: (s: typeof state) => void) => (listeners.add(l), () => listeners.delete(l)),
      set(next: boolean) {
        state = { settings: { ...state.settings, pageContentIndex: next } }
        for (const l of listeners) l(state)
      }
    }
  }
  it('erases when the setting goes off, not when it goes on, nor at the start, nor for a change of another setting', () => {
    const eraseAll = vi.fn(() => true)
    const s = store(false)
    followIndexSettings(s, { eraseAll, removeExcluded: () => undefined })
    expect(eraseAll).not.toHaveBeenCalled()
    s.set(false)
    s.set(true)
    expect(eraseAll).not.toHaveBeenCalled()
    s.set(true)
    expect(eraseAll).not.toHaveBeenCalled()
    s.set(false)
    expect(eraseAll).toHaveBeenCalledTimes(1)
    s.set(false)
    expect(eraseAll).toHaveBeenCalledTimes(1)
  })
})

describe('followIndexSettings: sites and spaces left out', () => {
  it('forgets them in the indexes when one is added, and reads nothing when one is taken off', () => {
    let state = { settings: { pageContentIndex: true, pageIndexExcludedHosts: [] as string[], pageIndexOffSpaces: [] as string[] } }
    let listener: (s: typeof state) => void = () => undefined
    const removeExcluded = vi.fn()
    followIndexSettings({ get: () => state, subscribe: (l) => ((listener = l), () => undefined) }, { eraseAll: () => true, removeExcluded })
    const set = (hosts: string[], spaces: string[]): void => {
      state = { settings: { ...state.settings, pageIndexExcludedHosts: hosts, pageIndexOffSpaces: spaces } }
      listener(state)
    }
    set(['a.example'], [])
    expect(removeExcluded).toHaveBeenLastCalledWith({ hosts: ['a.example'], spaces: [] })
    set(['a.example'], ['s1'])
    expect(removeExcluded).toHaveBeenLastCalledWith({ hosts: ['a.example'], spaces: ['s1'] })
    set([], [])
    expect(removeExcluded).toHaveBeenCalledTimes(2)
  })
})

describe('sites and spaces left out, and the size', () => {
  const body = 'a page with enough text to be kept in the index of pages'
  it('takes them out of every profile, the ones only on the disk included, and counts what stays', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lucium-page-index-left-out-'))
    const first = new PageIndexBook(dir)
    first.of('default').add({ url: 'https://keep.example/', title: 'K', text: body, at: 1, spaceId: 'home' })
    first.of('Work').add({ url: 'https://bank.example/', title: 'B', text: body, at: 2, spaceId: 'home' })
    first.of('Work').add({ url: 'https://other.example/', title: 'O', text: body, at: 3, spaceId: 'off' })
    first.flush()
    const book = new PageIndexBook(dir)
    expect(book.stats().pages).toBe(3)
    expect(book.stats().bytes).toBeGreaterThan(body.length * 3)
    book.removeExcluded({ hosts: ['bank.example'], spaces: ['off'] })
    expect(book.stats().pages).toBe(1)
    book.flush()
    expect(new PageIndexBook(dir).of('Work').size()).toBe(0)
  })

  it('rewrites a file that held a page no longer kept (sent in clear, by an earlier version)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lucium-page-index-old-'))
    writeFileSync(join(dir, 'page-index.json'), JSON.stringify([{ url: 'http://clear.example/', title: 'C', text: body, at: 1 }, { url: 'https://s.example/', title: 'S', text: body, at: 2 }]))
    const book = new PageIndexBook(dir)
    expect(book.of('default').size()).toBe(1)
    book.flush()
    expect(readFileSync(join(dir, 'page-index.json'), 'utf8')).not.toContain('clear.example')
  })
})

