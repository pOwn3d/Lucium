// The main side of the file library: what it reads, what it refuses to open, and that nothing of a private window is ever listed.

import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DownloadInfo } from '@shared/model'
import { tempDir } from '../temp-dir'

const system = vi.hoisted(() => ({ dir: '', save: '' }))
vi.mock('electron', () => ({
  app: { getPath: () => system.dir },
  clipboard: { write: vi.fn() },
  ClipboardItem: class {},
  Notification: class {
    on(): void {}
    show(): void {}
  },
  shell: { showItemInFolder: vi.fn() },
  dialog: { showSaveDialog: async () => ({ canceled: false, filePath: system.save }) }
}))
vi.mock('./portrait', () => ({ renderPortrait: vi.fn() }))

import { deliverCapture } from './capture'
import { forgetFileLibrary, handleFileLibrary, noteExport, readCaptures, type FileLibraryEnv } from './file-library'
import { exportHistory } from './history-export'

beforeEach(() => {
  system.dir = tempDir('lucium-library-')
  system.save = join(system.dir, 'history.csv')
  forgetFileLibrary()
})

const captures = () => join(system.dir, 'Lucium')
function file(name: string, folder = system.dir): string {
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, name), 'x')
  return join(folder, name)
}

function env(patch: Partial<FileLibraryEnv> = {}) {
  const calls: string[] = []
  const made: FileLibraryEnv = {
    isPrivate: false,
    platform: 'darwin',
    downloads: [],
    capturesFolder: captures(),
    exists: existsSync,
    openPath: async (path) => (calls.push(`open ${path}`), ''),
    reveal: (path) => void calls.push(`reveal ${path}`),
    openDownload: async (id) => void calls.push(`download ${id}`),
    openCapturesFolder: async () => (calls.push('folder'), ''),
    ...patch
  }
  return { env: made, calls }
}
const names = async (made: FileLibraryEnv) => (await handleFileLibrary({ action: 'list' }, made)).view.entries.map((e) => e.name)
const download = (path: string): DownloadInfo => ({ id: 'dl-1', filename: 'a.pdf', url: 'https://x.example/a', path, state: 'completed', receivedBytes: 1, totalBytes: 1, startedAt: 1 })

describe('the captures folder', () => {
  it('gives its captures only: no other file, no folder, no link', async () => {
    const outside = file('secret.png')
    file('capture-1.png', captures())
    file('holiday.png', captures())
    mkdirSync(join(captures(), 'capture-dir.png'))
    symlinkSync(outside, join(captures(), 'capture-link.png'))
    expect(await names(env().env)).toEqual(['capture-1.png'])
  })

  it('is empty when it was never made, and says when it cannot be read', async () => {
    expect(await readCaptures(captures())).toEqual({ files: [], unreadable: false })
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const reply = await handleFileLibrary({ action: 'list' }, env({ capturesFolder: file('not-a-folder') }).env)
    expect(reply.view.capturesUnreadable).toBe(true)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[library] cannot read the captures folder'), expect.anything())
    log.mockRestore()
  })
})

describe('what is listed', () => {
  it('holds an export once it is written, and leaves a removed one out', async () => {
    const outcome = await exportHistory({ win: {} as never, isPrivate: false, entries: () => [{ url: 'https://a.example', title: 'A', at: 1 } as never] })
    expect(outcome.path).toBe(system.save)
    expect(await names(env().env)).toEqual(['history.csv'])
    rmSync(system.save)
    expect(await names(env().env)).toEqual([])
  })

  it('leaves out an export of a private tab, even over a file listed before', async () => {
    const path = file('page.pdf')
    noteExport(path)
    expect(await names(env().env)).toEqual(['page.pdf'])
    noteExport(path, { private: true })
    expect(await names(env().env)).toEqual([])
  })

  it('gives a private export no place among the ones it remembers', async () => {
    const path = file('kept.pdf')
    noteExport(path)
    for (let n = 0; n < 200; n++) noteExport(join(system.dir, `secret-${n}.pdf`), { private: true })
    expect(await names(env().env)).toEqual(['kept.pdf'])
  })

  it('leaves out a capture made in private, which stays in its folder', async () => {
    const host = (hidden: boolean) => ({ capturingPrivately: () => hidden, holdCapture: () => null, openOverlay: () => undefined, currentOverlay: () => null, dropCapture: () => undefined })
    const secret = await deliverCapture(host(true), Buffer.from('a'), '-private')
    await deliverCapture(host(false), Buffer.from('b'), '-ordinary')
    expect(existsSync(secret!)).toBe(true)
    expect((await names(env().env)).filter((n) => n.includes('private'))).toEqual([])
    expect(await names(env().env)).toHaveLength(1)
  })
})

describe('opening and showing', () => {
  it('refuses everything to a private window', async () => {
    const path = file('capture-1.png', captures())
    const { env: made, calls } = env({ isPrivate: true })
    for (const request of [{ action: 'list' }, { action: 'open', id: `capture:${path}` }, { action: 'captures-folder' }] as const) {
      const reply = await handleFileLibrary(request, made)
      expect([reply.ok, reply.view.entries]).toEqual([false, []])
    }
    expect(calls).toEqual([])
  })

  it('acts only on an id of its own list, never on a path it is handed', async () => {
    const other = file('other.txt')
    const { env: made, calls } = env()
    for (const id of [`capture:${other}`, `export:${other}`, other]) expect((await handleFileLibrary({ action: 'open', id }, made)).ok).toBe(false)
    expect(calls).toEqual([])
  })

  it('opens and shows a capture, opens a download as its panel does, and opens the folder', async () => {
    const capture = file('capture-1.png', captures())
    const got = file('a.pdf')
    const { env: made, calls } = env({ downloads: [download(got)] })
    await handleFileLibrary({ action: 'open', id: `capture:${capture}` }, made)
    await handleFileLibrary({ action: 'reveal', id: `capture:${capture}` }, made)
    await handleFileLibrary({ action: 'open', id: `download:${got}` }, made)
    await handleFileLibrary({ action: 'captures-folder' }, made)
    expect(calls).toEqual([`open ${capture}`, `reveal ${capture}`, 'download dl-1', 'folder'])
  })

  it('never opens a file that can run, and still shows it', async () => {
    const path = file('tool.command')
    noteExport(path)
    const { env: made, calls } = env()
    const reply = await handleFileLibrary({ action: 'open', id: `export:${path}` }, made)
    expect(reply.message).toContain('ne s’ouvre pas d’ici')
    await handleFileLibrary({ action: 'reveal', id: `export:${path}` }, made)
    expect(calls).toEqual([`reveal ${path}`])
  })

  it('says why when the system cannot open', async () => {
    const path = file('capture-1.png', captures())
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { env: made } = env({ openPath: async () => 'no application', openCapturesFolder: async () => 'gone' })
    expect((await handleFileLibrary({ action: 'open', id: `capture:${path}` }, made)).message).toContain('capture-1.png')
    expect((await handleFileLibrary({ action: 'captures-folder' }, made)).ok).toBe(false)
    expect(log).toHaveBeenCalledTimes(2)
    log.mockRestore()
  })
})
