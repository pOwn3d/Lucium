import { mkdtempSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import type { DownloadInfo } from '@shared/model'
import { noteCapture } from './file-library'
import { forgetRecentFiles, recentFiles, rememberCapture, rememberDownload } from './recent-files'

const folder = mkdtempSync(join(tmpdir(), 'lucium-recent-'))
afterAll(() => rmSync(folder, { recursive: true, force: true }))
beforeEach(() => forgetRecentFiles())

let made = 0
function file(text = 'content'): string {
  const path = join(folder, `f${++made}.pdf`)
  writeFileSync(path, text)
  return path
}
const row = (path: string, over: Partial<DownloadInfo> = {}): DownloadInfo => ({ id: path, filename: 'x.pdf', url: 'https://a.example/x.pdf', path, state: 'completed', receivedBytes: 1, totalBytes: 1, startedAt: 10, ...over })
const paths = (rows: DownloadInfo[]): string[] => recentFiles(rows).map((one) => one.path)

describe('the recent files', () => {
  it('are the finished downloads and the captures, newest first', () => {
    const downloaded = file()
    const captured = file()
    rememberDownload(row(downloaded))
    rememberCapture(captured, 20)
    expect(paths([row(downloaded)])).toEqual([captured, downloaded])
  })

  it('leave out what is not finished, private, temporary, or removed from the list', () => {
    const rows = [row(file(), { state: 'progressing' }), row(file(), { private: true }), row(file(), { temporary: true })]
    rows.forEach(rememberDownload)
    expect(paths(rows)).toEqual([])
    const removed = row(file())
    rememberDownload(removed)
    expect(paths([])).toEqual([])
  })

  it('never note a link', () => {
    const link = join(folder, 'link.pdf')
    symlinkSync(file(), link)
    rememberDownload(row(link))
    rememberCapture(link)
    expect(paths([row(link)])).toEqual([])
  })

  it('leave out another file of the same size and date put at the same path', () => {
    const [path, other] = [file('aaaa'), file('bbbb')]
    const when = new Date(1_000_000)
    utimesSync(path, when, when)
    utimesSync(other, when, when)
    rememberCapture(path)
    renameSync(other, path)
    expect(paths([])).toEqual([])
  })

  it('leave out a file replaced, rewritten or turned into a link since it was finished, and mark one that is gone', () => {
    const [replaced, rewritten, gone, linked] = [file(), file(), file(), file()]
    for (const path of [replaced, rewritten, gone, linked]) rememberDownload(row(path))
    renameSync(file('content'), replaced)
    writeFileSync(rewritten, 'CONTENT')
    utimesSync(rewritten, new Date(), new Date(Date.now() + 5000))
    rmSync(gone)
    rmSync(linked)
    symlinkSync(file(), linked)
    const rows = [replaced, rewritten, gone, linked].map((path) => row(path))
    // A later word of the same download does not note the new file in its place.
    rows.forEach(rememberDownload)
    // The one that is gone stays, marked so: the sheet lists it greyed. The others are another file in its place, and are not offered.
    expect(recentFiles(rows).map(({ path, gone }) => ({ path, gone }))).toEqual([{ path: gone, gone: true }])
  })
})

describe('a capture Lucium has just saved', () => {
  it('is offered only when it was not taken in a private window or tab', () => {
    const [kept, secret] = [file(), file()]
    noteCapture(secret, { private: true })
    noteCapture(kept, { private: false })
    expect(paths([])).toEqual([kept])
  })
})
