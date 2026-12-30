import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { offlineCopyOf, OFFLINE_COPIES_MAX } from '@shared/offline-copy'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { OfflineCopies, followReadLater } from './offline-copies'

let root: string
let copies: OfflineCopies
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lucium-offline-'))
  copies = new OfflineCopies(join(root, 'read-later-copies'))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
  vi.restoreAllMocks()
})

const copy = (spaceId = 's1', text = 'words', profileId = 'default') => offlineCopyOf('https://example.org/a', { spaceId, profileId }, { title: 'T', content: `<p>${text}</p>`, textLength: 500 })!

describe('the files of the copies', () => {
  it('writes a copy for the owner alone and reads it back', () => {
    expect(copies.keep('one', copy())).toBeNull()
    // Windows has no POSIX mode: the file is protected by the rights of the user's profile folder.
    if (process.platform !== 'win32') expect(statSync(join(copies.dir, 'one.json')).mode & 0o777).toBe(0o600)
    expect(copies.read('one')?.article.content).toBe('<p>words</p>')
  })

  it('writes nothing under an id that walks out of the folder', () => {
    expect(copies.keep('../escape', copy())).toBe('failed')
    expect(existsSync(join(root, 'escape.json'))).toBe(false)
  })

  it('refuses a copy that is too large and keeps the room bounded in number, a replacement not counting twice', () => {
    expect(copies.keep('big', copy('s1', 'x'.repeat(600_000)))).toBe('too-big')
    expect(copies.ids()).toEqual([])
    for (let i = 0; i < OFFLINE_COPIES_MAX; i++) expect(copies.keep(`c${i}`, copy())).toBeNull()
    expect(copies.keep('one-too-many', copy())).toBe('full')
    expect(copies.keep('c0', copy())).toBeNull()
    expect(copies.ids()).toHaveLength(OFFLINE_COPIES_MAX)
  })

  it('erases a copy with the temporary file a crash would have left, and sweeps what no entry names', () => {
    copies.keep('gone', copy())
    copies.keep('kept', copy())
    writeFileSync(join(copies.dir, 'gone.json.tmp'), 'text of the page')
    copies.remove('gone')
    expect(readdirSync(copies.dir)).toEqual(['kept.json'])
    writeFileSync(join(copies.dir, 'never-finished.json.tmp'), 'text of the page')
    copies.sweep(new Set())
    expect(readdirSync(copies.dir)).toEqual([])
  })
})

/** A store over the real reducer, followed like the one of the application. */
function followed(settings: Partial<SidebarState['settings']> = {}) {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  const initial = createInitialState(ctx)
  let state: SidebarState = { ...initial, settings: { ...initial.settings, readLaterOfflineCopy: true, ...settings } }
  const listeners: Array<(s: SidebarState) => void> = []
  const store = { get: () => state, subscribe: (l: (s: SidebarState) => void) => (listeners.push(l), () => void 0) }
  followReadLater(store, copies)
  const dispatch = (action: Action) => {
    state = reduce(state, action, ctx)
    for (const listener of listeners) listener(state)
  }
  const save = (url: string): string => {
    dispatch({ type: 'tab/open', url })
    dispatch({ type: 'readlater/add', tabId: state.tabs.at(-1)!.id })
    const id = state.readLater[0]!.id
    copies.keep(id, copy(state.activeSpaceId))
    return id
  }
  return { dispatch, save, state: () => state }
}

describe('the copies follow the list', () => {
  it('erases the copy of an entry that is removed, and of no other', () => {
    const w = followed()
    const first = w.save('https://example.org/1')
    const second = w.save('https://example.org/2')
    w.dispatch({ type: 'readlater/remove', id: first })
    expect(copies.ids()).toEqual([second])
  })

  it('erases them all when the list is emptied', () => {
    const w = followed()
    w.save('https://example.org/1')
    w.save('https://example.org/2')
    w.dispatch({ type: 'readlater/clear' })
    expect(copies.ids()).toEqual([])
  })

  it('erases them all when the setting is switched off', () => {
    const w = followed()
    w.save('https://example.org/1')
    w.dispatch({ type: 'settings/update', patch: { readLaterOfflineCopy: false } })
    expect(existsSync(copies.dir)).toBe(false)
  })

  it('touches no file while the setting is off', () => {
    const w = followed()
    const remove = vi.spyOn(copies, 'remove')
    w.dispatch({ type: 'settings/update', patch: { readLaterOfflineCopy: false } })
    w.dispatch({ type: 'tab/open', url: 'https://example.org/1' })
    w.dispatch({ type: 'readlater/add', tabId: w.state().tabs.at(-1)!.id })
    w.dispatch({ type: 'readlater/clear' })
    expect(remove).not.toHaveBeenCalled()
  })

  it('erases the copies of a space that gets locked', () => {
    const w = followed()
    w.save('https://example.org/1')
    copies.keep('elsewhere', copy('another-space'))
    w.dispatch({ type: 'settings/update', patch: { lockEnabled: true, lockedSpaces: [w.state().activeSpaceId] } })
    expect(copies.ids()).toEqual(['elsewhere'])
  })
})

describe('the erasure of many copies at once', () => {
  it('takes the copies of one profile, those that cannot be read and what a crash left, and keeps the others', () => {
    copies.keep('mine', copy('s1', 'words', 'travail'))
    copies.keep('other', copy('s1', 'words', 'default'))
    writeFileSync(join(copies.dir, 'broken.json'), '{')
    writeFileSync(join(copies.dir, 'half.json.tmp'), 'text of the page')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const before = copies.generation
    expect(copies.removeProfile('travail')).toBe(true)
    expect(readdirSync(copies.dir)).toEqual(['other.json'])
    expect(copies.generation).toBeGreaterThan(before)
  })

  it('says so when a copy could not be erased', () => {
    copies.keep('mine', copy('s1', 'words', 'travail'))
    vi.spyOn(copies, 'remove').mockReturnValue(false)
    expect(copies.removeProfile('travail')).toBe(false)
  })

  it('does not follow a link put in the place of the folder', () => {
    const elsewhere = join(root, 'elsewhere')
    mkdirSync(elsewhere)
    writeFileSync(join(elsewhere, 'theirs.json'), JSON.stringify(copy()))
    writeFileSync(join(elsewhere, 'theirs.json.tmp'), 'not ours')
    symlinkSync(elsewhere, copies.dir)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(copies.ids()).toEqual([])
    expect(copies.read('theirs')).toBeNull()
    expect(copies.keep('one', copy())).toBe('failed')
    expect(copies.remove('theirs')).toBe(false)
    expect(copies.removeProfile('default')).toBe(false)
    copies.sweep(new Set())
    expect(readdirSync(elsewhere).sort()).toEqual(['theirs.json', 'theirs.json.tmp'])
    expect(copies.removeAll()).toBe(true)
    expect(existsSync(copies.dir)).toBe(false)
    expect(readdirSync(elsewhere)).toHaveLength(2)
  })
})

describe('at launch', () => {
  const listed = () => {
    copies.keep('listed', copy())
    copies.keep('orphan', copy())
  }
  const state = (readLaterOfflineCopy: boolean) => {
    const initial = createInitialState({ now: 1, newId: () => 'id' })
    return { ...initial, settings: { ...initial.settings, readLaterOfflineCopy }, readLater: [{ id: 'listed', url: 'https://example.org/a', title: 'T', savedAt: 1 }] }
  }

  it('keeps them when a state could not be read: it may be taken back', () => {
    listed()
    copies.settle({ readable: false, trusted: false, fresh: false }, state(false))
    expect(copies.ids()).toHaveLength(2)
  })

  it('erases them all on a new profile: no list would show them', () => {
    listed()
    copies.settle({ readable: false, trusted: false, fresh: true }, state(false))
    expect(copies.ids()).toEqual([])
  })

  it('keeps them all for a state that was read but cannot be trusted', () => {
    listed()
    copies.settle({ readable: true, trusted: false, fresh: false }, state(false))
    expect(copies.ids()).toHaveLength(2)
  })

  it('erases what no entry names, and all of them when the setting is off', () => {
    listed()
    copies.settle({ readable: true, trusted: true, fresh: false }, state(true))
    expect(copies.ids()).toEqual(['listed'])
    copies.settle({ readable: true, trusted: true, fresh: false }, state(false))
    expect(copies.ids()).toEqual([])
  })
})

describe('the copies of a space', () => {
  it('go when the space is deleted, its entries staying in the list', () => {
    const w = followed()
    w.dispatch({ type: 'space/create', name: 'Autre', emoji: '🧪', hue: 200 })
    const second = w.state().activeSpaceId
    w.save('https://example.org/1')
    copies.keep('elsewhere', copy('kept-space'))
    w.dispatch({ type: 'space/delete', id: second })
    expect(w.state().spaces.some((space) => space.id === second)).toBe(false)
    expect(w.state().readLater).toHaveLength(1)
    expect(copies.ids()).toEqual(['elsewhere'])
  })

  it('stay while the space is only put aside, and go when what was put aside is thrown away', () => {
    const w = followed()
    w.dispatch({ type: 'space/create', name: 'Autre', emoji: '🧪', hue: 200 })
    const second = w.state().activeSpaceId
    const id = w.save('https://example.org/1')
    w.dispatch({ type: 'tab/open', url: 'https://example.org/2' })
    w.dispatch({ type: 'space/aside', id: second })
    expect(w.state().spaces.some((space) => space.id === second)).toBe(false)
    expect(copies.ids()).toEqual([id])
    w.dispatch({ type: 'session/delete', id: w.state().sessions.at(-1)!.id })
    expect(copies.ids()).toEqual([])
  })
})
