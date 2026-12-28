import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { followLiveTokens, LiveTokens } from '../shell/live-tokens'
import { tempDir } from '../temp-dir'
import type { Folder } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { SYNC_CATEGORIES } from '@shared/sync-ipc'
import { MAC_SYNC_FORMAT, MAC_SYNC_VERSION, openMacSyncText } from '../mac-sync-file'
import { cleanSnapshot } from './inbound-filter'
import { MarkBook } from './marks'
import { snapshotOf, trackedViewOf } from './state-view'

describe('a pinned tab that shows a local page', () => {
  const written = (fields: Record<string, unknown>) => {
    const state = createInitialState({ now: 1, newId: () => 'space' })
    const tab = { id: 't1', spaceId: state.activeSpaceId, pinned: true, title: 'T', ...fields }
    const book = new MarkBook('mac')
    const withTab = { ...state, tabs: [tab as never] }
    book.update(trackedViewOf(withTab), 1000)
    const snapshot = snapshotOf(withTab, book, { categories: new Set(SYNC_CATEGORIES), withheld: new Set(), base: null })
    return cleanSnapshot(snapshot, 2000, null).snapshot.entities['tab']?.['t1']
  }

  it('stays in the file, with its pinned address', () => {
    expect(written({ url: 'file:///tmp/a.pdf', anchorUrl: 'https://example.org/' })?.fields['url']).toBe('https://example.org/')
  })

  it('stays in the file without an address when it has no pinned one', () => {
    const entity = written({ url: 'about:blank' })
    expect(entity).toBeDefined()
    expect(entity?.fields['url']).toBeUndefined()
  })
})

describe('the token of a live folder', () => {
  const box = { available: () => true, seal: (text: string) => Buffer.from(text), open: (data: Buffer) => data.toString() }
  const folder = (host: string): Folder => ({ id: host, live: { source: { kind: 'gitlab', host, mode: 'mine' } } }) as unknown as Folder

  it('goes with the last folder of its host, and not at launch', () => {
    const tokens = { clear: vi.fn() }
    let listener: (state: { folders: Folder[] }) => void = () => undefined
    followLiveTokens({ get: () => ({ folders: [folder('gitlab.example.fr'), folder('git.example.org')] }), subscribe: (l) => ((listener = l), () => undefined) }, () => tokens)
    expect(tokens.clear).not.toHaveBeenCalled()
    listener({ folders: [folder('git.example.org')] })
    expect(tokens.clear).toHaveBeenCalledWith('gitlab.example.fr')
    expect(tokens.clear).toHaveBeenCalledTimes(1)
  })

  it('« Tout effacer » removes the file of the tokens', () => {
    const path = join(tempDir('lucium-tokens-'), 'tokens.json')
    const tokens = new LiveTokens(path, () => box as never)
    tokens.set('gitlab.example.fr', 'glpat-abcdefghijklmnopqrst')
    tokens.keepOnly(new Set(['gitlab.example.fr']))
    expect(existsSync(path)).toBe(true)
    tokens.keepOnly(new Set())
    expect(existsSync(path)).toBe(false)
  })
})

describe('a file written by a later version', () => {
  it('is told apart from a damaged one', async () => {
    const written = JSON.stringify({ format: MAC_SYNC_FORMAT, version: MAC_SYNC_VERSION + 1 })
    await expect(openMacSyncText(written, 'une phrase de passe assez longue pour passer', {} as never)).rejects.toMatchObject({ kind: 'unsupported', newer: true })
  })
})
