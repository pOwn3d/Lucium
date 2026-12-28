import { describe, expect, it, vi } from 'vitest'
import { onlyProgressMoved } from '@shared/downloads-view'
import { pressureReader, PRESSURE_READING_TTL_MS } from './shell/sleep-pressure'
import { MAX_ENTRIES } from './history'

describe('the memory pressure of a Mac whose level cannot be read', () => {
  it('keeps the last level read, never the free memory', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    let now = 0
    let answer: string | null = null
    const read = pressureReader({ platform: 'darwin', sysctl: async () => answer ?? Promise.reject(new Error('timeout')), freeMemory: () => 1, totalMemory: () => 100, now: () => now })
    const next = () => ((now += PRESSURE_READING_TTL_MS + 1), read())
    expect(await next()).toBe('normal')
    answer = '2'
    const warned = await next()
    expect(warned).not.toBe('normal')
    answer = null
    expect(await next()).toBe(warned)
  })
})

describe('the progress of a download', () => {
  const row = { id: '1', filename: 'a', state: 'progressing', receivedBytes: 1 } as never
  it('is told apart from any other change', () => {
    expect(onlyProgressMoved(row, { ...(row as object), receivedBytes: 2 } as never)).toBe(true)
    expect(onlyProgressMoved(row, { ...(row as object), filename: 'b' } as never)).toBe(false)
    expect(onlyProgressMoved(row, { ...(row as object), state: 'completed' } as never)).toBe(false)
  })
})

describe('an import that would push old pages out of the history', () => {
  it('has room for what is left only', async () => {
    const { importedHistoryRoom } = await import('./importers/history-target')
    const book = { of: () => ({ size: () => MAX_ENTRIES - 3 }) } as never
    expect(importedHistoryRoom(book)).toBe(3)
  })
})
