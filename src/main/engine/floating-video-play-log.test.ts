// A play or pause of the floating video that fails is written to the error log: a real ElectronPage over fakes (electron-page.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import { makePage } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))

describe('the play button of the floating video', () => {
  it('writes why it did nothing, and stays quiet when it worked', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { page, wc } = await makePage({})
    wc.executeJavaScriptInIsolatedWorld.mockResolvedValueOnce(true)
    expect(await page.floatingVideoCommand({ kind: 'toggle' })).toBe(true)
    expect(error).not.toHaveBeenCalled()
    wc.executeJavaScriptInIsolatedWorld.mockResolvedValueOnce('the video did not resume (readyState 1)')
    expect(await page.floatingVideoCommand({ kind: 'toggle' })).toBe(false)
    expect(error).toHaveBeenLastCalledWith(expect.stringMatching(/^\[pip\] page .+: play or pause failed: the video did not resume \(readyState 1\)$/))
    wc.executeJavaScriptInIsolatedWorld.mockResolvedValueOnce(false)
    await page.floatingVideoCommand({ kind: 'toggle' })
    expect(error).toHaveBeenLastCalledWith(expect.stringContaining('play or pause failed: no video to drive'))
    error.mockRestore()
  })
})
