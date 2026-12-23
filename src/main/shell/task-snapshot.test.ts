// « Enregistrer un relevé » of the task manager: written in Downloads in one click, never over a file, and a folder that cannot be written to is said.

import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resourceSnapshotName } from '@shared/resource-snapshot'

const system = vi.hoisted(() => ({ downloads: '', picked: { canceled: true, filePaths: [] as string[] }, shown: vi.fn() }))
vi.mock('electron', () => ({
  app: { getPath: () => system.downloads, getVersion: () => '1.1.27' },
  dialog: { showOpenDialog: () => Promise.resolve(system.picked) },
  shell: { showItemInFolder: system.shown }
}))
vi.mock('./file-library', () => ({ noteExport: () => {} }))

const { TaskSnapshot } = await import('./task-snapshot')

const facts = () => ({ processes: [], tabs: { open: 2, awake: 1 }, totalMemoryMb: 8192, memoryPressure: false, addresses: ['https://www.lemonde.fr/a?b=1'] })
let folder = ''

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'lucium-releve-'))
  system.downloads = folder
  system.picked = { canceled: true, filePaths: [] }
  system.shown.mockClear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 22, 17, 16))
})
afterEach(async () => {
  vi.useRealTimers()
  await rm(folder, { recursive: true, force: true })
})

describe('the statement of the task manager', () => {
  it('is written in Downloads with the domains, and a second one of the same minute takes no place', async () => {
    const snapshot = new TaskSnapshot()
    snapshot.reveal()
    expect(system.shown).not.toHaveBeenCalled()
    expect(await snapshot.save(null, facts, false)).toEqual({ status: 'saved', file: 'lucium-releve-2026-12-22-1716.json', inDownloads: true })
    expect(await snapshot.save(null, facts, false)).toMatchObject({ file: 'lucium-releve-2026-12-22-1716-2.json' })
    expect(JSON.parse(await readFile(join(folder, resourceSnapshotName(new Date())), 'utf8'))).toMatchObject({ lucium: '1.1.27', domains: ['lemonde.fr'] })
    snapshot.reveal()
    expect(system.shown).toHaveBeenLastCalledWith(join(folder, 'lucium-releve-2026-12-22-1716-2.json'))
  })

  it('writes one file only when it is asked twice before the answer', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const snapshot = new TaskSnapshot()
    const both = await Promise.all([snapshot.save(null, facts, false), snapshot.save(null, facts, false)])
    expect(both.map((answer) => answer.status)).toEqual(['saved', 'cancelled'])
    expect(await readdir(folder)).toEqual(['lucium-releve-2026-12-22-1716.json'])
    expect(warn).toHaveBeenCalled()
    // The next click writes again.
    expect(await snapshot.save(null, facts, false)).toMatchObject({ status: 'saved' })
    warn.mockRestore()
  })

  it('says that Downloads cannot be written to, and writes in the folder that is picked', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    system.downloads = join(folder, 'a-file')
    await writeFile(system.downloads, '')
    const snapshot = new TaskSnapshot()
    expect(await snapshot.save(null, facts, false)).toEqual({ status: 'failed', inDownloads: true })
    expect(error).toHaveBeenCalled()
    expect(await snapshot.save(null, facts, true)).toEqual({ status: 'cancelled' })
    system.picked = { canceled: false, filePaths: [folder] }
    expect(await snapshot.save(null, facts, true)).toMatchObject({ status: 'saved', folder: expect.stringContaining('lucium-releve-') })
    error.mockRestore()
  })
})
