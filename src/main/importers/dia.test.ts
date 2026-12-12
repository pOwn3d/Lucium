import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import type { ImportRequest } from '@shared/import-sources'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce, type Ctx } from '@shared/sidebar'
import { HistoryStore } from '../history'
import { ImportService, type ImportDeps } from './service'
import { fakeApplications } from './app-bundles.test-support'

// The import from a browser of the Chromium family that keeps one more folder level than the others ("Dia/User Data", see
// docs/fonctions.md for the public sources), on a made-up home folder, with the real reducer and the real history store.

const root = mkdtempSync(join(tmpdir(), 'lucium-import-dia-'))
const home = join(root, 'home')
const data = join(home, 'Library/Application Support/Dia/User Data')
afterAll(() => rmSync(root, { recursive: true, force: true }))

const put = (relative: string, content: string) => {
  const path = join(data, relative)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}
const WHEN = Date.UTC(2026, 3, 2, 10, 0, 0)
const bookmarks = (url: string) => JSON.stringify({ roots: { bookmark_bar: { type: 'folder', name: 'Barre', children: [{ type: 'folder', name: 'Dossier', children: [{ type: 'url', name: 'Signet', url }] }] } } })

put('Local State', JSON.stringify({ profile: { info_cache: { Default: { name: 'Perso' }, 'Profile 1': { name: 'Travail' } } } }))
put('Default/Bookmarks', bookmarks('https://dia-signet.example/'))
put('Profile 1/Bookmarks', bookmarks('https://dia-travail.example/'))
const db = new DatabaseSync(join(data, 'Default/History'))
db.exec(`CREATE TABLE urls (id INTEGER PRIMARY KEY, url TEXT, title TEXT, visit_count INTEGER, typed_count INTEGER, last_visit_time INTEGER, hidden INTEGER);
  INSERT INTO urls VALUES (1, 'https://dia-page.example/', 'Page', 2, 0, ${(BigInt(WHEN) + 11_644_473_600_000n) * 1000n}, 0);`)
db.close()

const APPLICATIONS = fakeApplications(join(root, 'Applications'), [{ id: 'company.thebrowser.dia', name: 'Dia' }])

/** Every file and folder of the pretend home, with what a write would change. */
const snapshot = (dir: string = home): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    const info = statSync(path)
    return [`${path} ${info.size} ${info.mtimeMs}`, ...(entry.isDirectory() ? snapshot(path) : [])]
  })

let n = 0
let state: SidebarState
let history: HistoryStore
const ctx = (): Ctx => ({ now: WHEN, newId: () => `dia${++n}` })
const make = (extra: Partial<ImportDeps> = {}) =>
  new ImportService({
    home,
    ctx,
    dispatch: (action) => {
      state = reduce(state, action, ctx())
    },
    state: () => state,
    mergeHistory: (entries) => history.merge(entries),
    countHistory: (entries) => history.wouldChange(entries),
    mergeHistoryTracked: (entries) => history.mergeTracked(entries),
    chooseFile: async () => null,
    applications: [APPLICATIONS],
    ...extra
  })
let runs = 0
beforeEach(() => {
  state = createInitialState(ctx())
  history = new HistoryStore(join(root, `history-${++runs}.json`))
})

const request: ImportRequest = { source: 'dia', profile: 'Default', categories: ['bookmarks', 'history'] }

describe('importing from Dia', () => {
  it('is listed under the name of its application with its profiles, without writing anything in its folder', () => {
    const before = snapshot()
    const listed = make().listSources().find((source) => source.id === 'dia')
    expect(listed).toMatchObject({ name: 'Dia', categories: ['bookmarks', 'history'], profiles: [{ id: 'Default', name: 'Perso' }, { id: 'Profile 1', name: 'Travail' }] })
    expect(snapshot()).toEqual(before)
  })

  it('brings the bookmarks and the history in once: a second import adds nothing', async () => {
    const before = snapshot()
    const service = make()
    service.listSources()

    const first = await service.run(request)
    expect(first).toMatchObject({ ok: true, bookmarks: 1, folders: 1, history: 1 })
    expect(state.spaces.map((space) => space.name)).toContain('Dia (Perso)')
    expect(state.tabs.filter((tab) => tab.url === 'https://dia-signet.example/')).toHaveLength(1)
    expect(history.search('', 10).map((page) => page.url)).toEqual(['https://dia-page.example/'])

    const imported = structuredClone(state)
    const second = await service.run(request)
    expect(second).toMatchObject({ ok: true, bookmarks: 0, folders: 0, history: 0 })
    expect(second.undoToken).toBeUndefined()
    expect(state).toEqual(imported)
    expect(history.size()).toBe(1)
    expect(snapshot()).toEqual(before)
  })

  it('is not offered off macOS, where no folder of its data is known', () => {
    for (const platform of ['win32', 'linux'] as const) expect(make({ platform }).listSources().map((source) => source.id)).not.toContain('dia')
  })
})
