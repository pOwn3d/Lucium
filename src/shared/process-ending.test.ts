// « Arrêter le processus »: what is ended, and what asks first.

import { describe, expect, it, vi } from 'vitest'
import { endProcess } from './processes'

const deps = (unsent: boolean) => ({ ownPid: 1, pages: () => new Map([[11, 'Une page']]), holdsUnsentInput: vi.fn(() => Promise.resolve(unsent)), kill: vi.fn() })

describe('endProcess', () => {
  it('ends the process of a page without input, and nothing else', async () => {
    const d = deps(false)
    expect(await endProcess(12, false, d)).toBeUndefined()
    expect(await endProcess('11', false, d)).toBeUndefined()
    expect(d.kill).not.toHaveBeenCalled()
    await endProcess(11, false, d)
    expect(d.kill).toHaveBeenCalledWith(11)
  })

  it('keeps a page with input not sent unless confirmed is exactly true', async () => {
    const d = deps(true)
    for (const confirmed of [undefined, false, 'true', 1]) expect(await endProcess(11, confirmed, d)).toBe('unsaved')
    expect(d.kill).not.toHaveBeenCalled()
    await endProcess(11, true, d)
    expect(d.kill).toHaveBeenCalledWith(11)
  })
})
