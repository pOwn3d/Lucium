import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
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

const copy = (spaceId = 's1', text = 'words') => offlineCopyOf('https://example.org/a', spaceId, { title: 'T', content: `<p>${text}</p>`, textLength: 500 })!

describe('the files of the copies', () => {
  it('writes a copy for the owner alone and reads it back', () => {
    expect(copies.keep('one', copy())).toBeNull()
    expect(statSync(join(copies.dir, 'one.json')).mode & 0o777).toBe(0o600)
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
