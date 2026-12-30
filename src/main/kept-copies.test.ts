// The copies Lucium keeps aside must not keep what an erasure took. Real files in a throw-away folder.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PROFILE_COPY_MARKER, PROFILE_COPY_PARTIAL, markerText } from '@shared/profile-copy'
import { KeptCopies, removeProfileCopies, type KeptCopiesPlace } from './kept-copies'
import { tempDir } from './temp-dir'

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

function setup(over: Partial<KeptCopiesPlace> = {}) {
  const root = tempDir('lucium-kept-')
  const place: KeptCopiesPlace = { dataDir: join(root, 'Lucium'), copiesDir: join(root, 'lucium-profile-backups'), statePath: join(root, 'Lucium', 'state.json'), ownsUnnamed: true, ...over }
  mkdirSync(place.dataDir, { recursive: true })
  return place
}

function makeCopy(place: KeptCopiesPlace, name: string, marker: string | null): string {
  const folder = join(place.copiesDir, name)
  mkdirSync(join(folder, 'Partitions'), { recursive: true })
  writeFileSync(join(folder, 'history.json'), '[]')
  if (marker !== null) writeFileSync(join(folder, PROFILE_COPY_MARKER), marker)
  return folder
}

describe('the copies of the profile made before an update', () => {
  it('are removed: those of this data folder, the older unnamed ones and an unfinished one', () => {
    const place = setup()
    makeCopy(place, '20261201-100000-1.1.29', markerText([], 'Lucium'))
    makeCopy(place, '20261101-100000-1.1.27', 'Lucium profile copy: made before an update; removed by Lucium when older.\n')
    makeCopy(place, `20261202-100000-1.1.29${PROFILE_COPY_PARTIAL}`, null)
    expect(removeProfileCopies(place)).toBe(true)
    expect(readdirSync(place.copiesDir)).toEqual([])
  })

  it('leaves what is not its own: another data folder, a folder without marker, a file', () => {
    const place = setup()
    const other = makeCopy(place, '20261201-100000-1.1.29', markerText([], 'Lucium Essai'))
    const byHand = makeCopy(place, '20261201-110000-1.1.29', null)
    writeFileSync(join(place.copiesDir, 'notes.txt'), 'mine')
    expect(removeProfileCopies(place)).toBe(true)
    expect([other, byHand, join(place.copiesDir, 'notes.txt')].map((path) => existsSync(path))).toEqual([true, true, true])
  })

  it('leaves the unnamed copies when the data folder was given on the command line', () => {
    const place = setup({ ownsUnnamed: false })
    const old = makeCopy(place, '20261101-100000-1.1.27', 'Lucium profile copy\n')
    removeProfileCopies(place)
    expect(existsSync(old)).toBe(true)
  })

  it('answers true when no copy was ever made', () => {
    expect(removeProfileCopies(setup())).toBe(true)
  })
})

const stateText = JSON.stringify({
  version: 1,
  spaces: [{ id: 'home', profileId: 'default' }, { id: 'job', profileId: 'work' }],
  tabs: [
    { id: 't1', spaceId: 'home', url: 'https://kept.example/' },
    { id: 't2', spaceId: 'job', url: 'https://gone.example/' },
    { id: 't3', spaceId: 'job', url: 'https://gone.example/deep', pinned: true, anchorUrl: 'https://anchor.example/', title: 'Deep page' }
  ],
  archive: [
    { id: 'a1', spaceId: 'job', url: 'https://gone.example/closed' },
    { id: 'a2', spaceId: 'home', url: 'https://kept.example/closed' }
  ],
  settings: { siteDataRecents: ['gone.example'], searchDiscoverySeen: ['gone.example'], miniWindowAsked: [], language: 'fr' }
})

describe('the copies of the state kept beside it', () => {
  it('lose the tabs and the archive of the erased profiles, a pinned tab going back to its anchor', () => {
    const place = setup()
    const copy = `${place.statePath}.version-change-2026-12-01T10-00-00-from-1.1.28`
    writeFileSync(copy, stateText)
    expect(new KeptCopies(place).forget({ kind: 'profiles', profileIds: new Set(['work']) }, new Set())).toBe(true)
    const text = readFileSync(copy, 'utf8')
    expect(text).not.toContain('gone.example/')
    expect(text).not.toContain('Deep page')
    expect(text).toContain('https://anchor.example/')
    expect(text).toContain('https://kept.example/closed')
  })

  it('lose the lists of visited sites when a history is erased, and keep the tabs', () => {
    const place = setup()
    const copy = `${place.statePath}.avant-restauration-2026-12-01T10-00-00`
    writeFileSync(copy, stateText)
    new KeptCopies(place).forget({ kind: 'history', profileId: 'work' }, new Set())
    const state = JSON.parse(readFileSync(copy, 'utf8')) as { settings: Record<string, unknown>; tabs: unknown[] }
    expect(state.settings).toMatchObject({ siteDataRecents: [], searchDiscoverySeen: [], language: 'fr' })
    expect(state.tabs).toHaveLength(3)
  })

  const traces = JSON.stringify({
    ...JSON.parse(stateText),
    commandBarUsage: { default: { 'page:https://kept.example/visited': 2 }, work: { 'page:https://secret.example/visited': 3 } },
    siteVisits: { 'https://secret.example': '2026-12-01' },
    sessions: [{ id: 's1', space: { space: { id: 'aside', profileId: 'work' }, archive: [{ id: 'a9', spaceId: 'aside', url: 'https://secret.example/aside', history: { entries: [{ url: 'https://secret.example/back', title: '' }], index: 0 } }] } }]
  })

  it.each([
    ['the history of a profile', { kind: 'history', profileId: 'work' }],
    ['whole profiles', { kind: 'profiles', profileIds: new Set(['work']) }]
  ] as const)('lose the addresses the command bar learnt and the days of the visits when %s is erased', (_name, erasure) => {
    const place = setup()
    const copy = `${place.statePath}.version-change-2026-12-01T10-00-00-from-1.1.28`
    writeFileSync(copy, traces)
    expect(new KeptCopies(place).forget(erasure, new Set())).toBe(true)
    const state = JSON.parse(readFileSync(copy, 'utf8')) as Record<string, unknown>
    expect(state['siteVisits']).toEqual({})
    expect(state['commandBarUsage']).toEqual({ default: { 'page:https://kept.example/visited': 2 } })
    expect(state['settings']).toMatchObject({ siteDataRecents: [], searchDiscoverySeen: [] })
    expect(JSON.stringify(state['sessions'])).not.toContain('secret.example/back')
  })

  it('keeps a copy it cannot read when a history is erased, and says it does', () => {
    const place = setup()
    const copy = `${place.statePath}.corrupt-1700000000000`
    writeFileSync(copy, '{"tabs": [')
    const kept = vi.fn()
    expect(new KeptCopies(place).forget({ kind: 'history', profileId: 'work' }, new Set(), kept)).toBe(true)
    expect(readFileSync(copy, 'utf8')).toBe('{"tabs": [')
    expect(kept).toHaveBeenCalledTimes(1)
  })

  it('removes a copy that cannot be read with whole profiles, and never the state file itself', () => {
    const place = setup()
    writeFileSync(place.statePath, stateText)
    writeFileSync(`${place.statePath}.corrupt-1700000000000`, '{"tabs": [')
    const kept = vi.fn()
    new KeptCopies(place).forget({ kind: 'profiles', profileIds: new Set(['work']) }, new Set(), kept)
    expect(readdirSync(place.dataDir)).toEqual(['state.json'])
    expect(readFileSync(place.statePath, 'utf8')).toBe(stateText)
    expect(kept).not.toHaveBeenCalled()
  })
})

describe('every kind of copy kept beside the state is reached by an erasure', () => {
  it.each(['corrupt-1700000000000', 'future-1700000000000', 'avant-restauration-1700000000000', 'version-change-2026-12-01T10-00-00-from-1.1.28', 'daily-2026-12-01'])('%s', (suffix) => {
    const place = setup()
    const copy = `${place.statePath}.${suffix}`
    writeFileSync(copy, stateText)
    expect(new KeptCopies(place).forget({ kind: 'profiles', profileIds: new Set(['work']) }, new Set())).toBe(true)
    expect(readFileSync(copy, 'utf8')).not.toContain('gone.example/')
  })
})
