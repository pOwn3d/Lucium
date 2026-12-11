import { describe, expect, it, vi } from 'vitest'
import { holdForLaunchFolders } from './launch-extensions'

describe('the folders loaded at the launch', () => {
  it('hold the first pages from before they are made until the loads are over, failed ones included', async () => {
    let held: Promise<unknown> | undefined
    const engine = { holdPagesForExtensions: vi.fn((loading: Promise<unknown>) => void (held = loading)) }
    const load = vi.fn(async () => {
      throw new Error('publish failed')
    })
    const run = holdForLaunchFolders(engine, ['/a'], load)
    // Told at once: the windows are made between this call and the load.
    expect(engine.holdPagesForExtensions).toHaveBeenCalledTimes(1)
    expect(load).not.toHaveBeenCalled()
    let over = false
    void held!.then(() => (over = true))
    await expect(run()).rejects.toThrow('publish failed')
    expect(load).toHaveBeenCalledWith(['/a'])
    expect(over).toBe(true)
  })

  it('hold nothing when there is no folder', async () => {
    const engine = { holdPagesForExtensions: vi.fn() }
    const load = vi.fn(async () => undefined)
    await holdForLaunchFolders(engine, [], load)()
    expect(engine.holdPagesForExtensions).not.toHaveBeenCalled()
    expect(load).toHaveBeenCalledWith([])
  })
})
