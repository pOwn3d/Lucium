import { describe, expect, it } from 'vitest'
import { filterLibrary, libraryEntries, parseLibraryRequest, type LibrarySources } from './file-library'
import type { DownloadInfo } from './model'
import { fileLibraryActions } from './command-bar-sources'
import { canOpenInPrivate } from './private-window'

const download = (id: string, patch: Partial<DownloadInfo> = {}): DownloadInfo => ({ id, filename: `${id}.pdf`, url: `https://x.example/${id}`, path: `/u/Downloads/${id}.pdf`, state: 'completed', receivedBytes: 10, totalBytes: 10, startedAt: 1, ...patch })
const sources = (patch: Partial<LibrarySources> = {}): LibrarySources => ({ downloads: [], captures: [], exports: [], privatePaths: new Set(), ...patch })

describe('libraryEntries', () => {
  it('mixes the three kinds, newest first, with the name and the folder of each file', () => {
    const entries = libraryEntries(sources({ downloads: [download('a', { startedAt: 2 })], captures: [{ path: '/u/Pictures/Lucium/capture-1.png', at: 3, bytes: 5 }], exports: [{ path: 'C:\\u\\Documents\\signets.html', at: 1 }] }))
    expect(entries.map((e) => [e.kind, e.name, e.folder, e.bytes])).toEqual([
      ['capture', 'capture-1.png', 'Lucium', 5],
      ['download', 'a.pdf', 'Downloads', 10],
      ['export', 'signets.html', 'Documents', null]
    ])
  })

  it('lists a download only once it is complete, kept, and from an ordinary tab', () => {
    const downloads = [download('done'), download('running', { state: 'progressing' }), download('broken', { state: 'interrupted' }), download('passing', { temporary: true }), download('secret', { private: true })]
    expect(libraryEntries(sources({ downloads })).map((e) => e.name)).toEqual(['done.pdf'])
  })

  it('never lists a file that comes from a private window, whatever else names it', () => {
    const path = '/u/Pictures/Lucium/capture-p.png'
    expect(libraryEntries(sources({ captures: [{ path, at: 1, bytes: 1 }], privatePaths: new Set([path]) }))).toEqual([])
    // A private download saved over a file that was exported before.
    expect(libraryEntries(sources({ downloads: [download('s', { private: true })], exports: [{ path: '/u/Downloads/s.pdf', at: 1 }] }))).toEqual([])
  })

  it('keeps one row for a file, the latest of what wrote it', () => {
    const entries = libraryEntries(sources({ downloads: [download('a', { startedAt: 1 })], exports: [{ path: '/u/Downloads/a.pdf', at: 9 }] }))
    expect(entries.map((e) => [e.kind, e.at])).toEqual([['export', 9]])
  })
})

describe('filterLibrary', () => {
  const entries = libraryEntries(sources({ downloads: [download('Relevé été', { startedAt: 2 })], captures: [{ path: '/p/capture-1.png', at: 1, bytes: 1 }] }))
  it('keeps a kind, and every word whatever the case and the accents', () => {
    expect(filterLibrary(entries, 'capture', '').map((e) => e.name)).toEqual(['capture-1.png'])
    expect(filterLibrary(entries, 'all', 'ETE releve').map((e) => e.name)).toEqual(['Relevé été.pdf'])
    expect(filterLibrary(entries, 'capture', 'releve')).toEqual([])
  })
})

describe('parseLibraryRequest', () => {
  it('takes the known requests and nothing else', () => {
    expect(parseLibraryRequest({ action: 'list', extra: 1 })).toEqual({ action: 'list' })
    expect(parseLibraryRequest({ action: 'open', id: 'capture:/a' })).toEqual({ action: 'open', id: 'capture:/a' })
    for (const bad of [null, 'list', { action: 'delete', id: 'x' }, { action: 'open' }, { action: 'open', id: '' }, { action: 'reveal', id: 4 }, { action: 'open', id: 'x'.repeat(4201) }]) expect(parseLibraryRequest(bad)).toBeNull()
  })
})

describe('private windows', () => {
  it('are given neither the panel nor its command', () => {
    expect(canOpenInPrivate('filelibrary')).toBe(false)
    expect(fileLibraryActions(true)).toEqual([])
    expect(fileLibraryActions(false).map((c) => c.id)).toEqual(['action:file-library'])
  })
})
