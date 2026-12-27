import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const executeInMainWorld = vi.fn()
vi.mock('electron', () => ({ contextBridge: { executeInMainWorld: (script: unknown) => executeInMainWorld(script) } }))

beforeEach(() => {
  vi.resetModules()
  executeInMainWorld.mockReset()
})
afterEach(() => vi.restoreAllMocks())

describe('preload of private windows: the media controls', () => {
  it('masks the main world with the name of the browser', async () => {
    await import('./private-media')
    // Imported after the reset of the modules, so it is the very function the preload holds.
    const { maskMediaMetadata } = await import('../shared/private-media')
    expect(executeInMainWorld).toHaveBeenCalledWith({ func: maskMediaMetadata, args: ['Lucium'] })
  })

  it('says so when the main world cannot be reached', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    executeInMainWorld.mockImplementation(() => {
      throw new Error('no main world')
    })
    await import('./private-media')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('media controls'), 'no main world')
  })
})
