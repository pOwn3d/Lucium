import { describe, expect, it, vi } from 'vitest'
import { DownloadBurst, PENDING_MAX } from './download-burst'

describe('downloads nobody clicked for', () => {
  it('lets the first one of a site through, then asks once for the whole site', async () => {
    const burst = new DownloadBurst()
    const ask = vi.fn(async () => true)
    expect(burst.judge('a', ask)).toBe('allow')
    const second = burst.judge('a', ask)
    const third = burst.judge('a', ask)
    await expect(second).resolves.toBe(true)
    await expect(third).resolves.toBe(true)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(burst.judge('b', ask)).toBe('allow')
  })

  it('refuses once too many wait', () => {
    const burst = new DownloadBurst()
    const never = () => new Promise<boolean>(() => undefined)
    void burst.judge('a', never)
    for (let i = 0; i < PENDING_MAX; i++) expect(burst.judge('a', never)).toBeInstanceOf(Promise)
    expect(burst.judge('a', never)).toBe('refuse')
  })

  it('asks again after a question that failed', async () => {
    const burst = new DownloadBurst()
    void burst.judge('a', async () => true)
    await expect(burst.judge('a', async () => Promise.reject(new Error('no window')))).rejects.toThrow('no window')
    await expect(burst.judge('a', async () => true)).resolves.toBe(true)
  })
})
