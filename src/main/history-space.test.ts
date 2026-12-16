// The history narrowed to one space (« Tous les espaces » of the history panel).

import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/nonexistent' } }))

const { HistoryStore } = await import('./history')

describe('search within one space', () => {
  it('gives the pages that space visited only, with and without words', () => {
    const store = new HistoryStore(join(mkdtempSync(join(tmpdir(), 'lucium-history-space-')), 'history.json'))
    store.record('https://a.example/', 'alpha', 1, 's1')
    store.record('https://b.example/', 'alpha too', 2, 's2')
    expect(store.search('', 10, 's1').map((e) => e.url)).toEqual(['https://a.example/'])
    expect(store.search('alpha', 10, 's2').map((e) => e.url)).toEqual(['https://b.example/'])
    expect(store.search('alpha', 10)).toHaveLength(2)
  })
})
