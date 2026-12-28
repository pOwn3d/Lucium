// The other windows of the browser open their mini windows through the window manager: the window Chromium made for a link goes with the request.

import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { createWindowManager } = await import('./windows-wiring')

describe('the mini window a link of another window of the browser opens', () => {
  it('is handed the window Chromium made for the link', () => {
    const openLink = vi.fn()
    const manager = createWindowManager({ little: { openLink } } as never)
    const { openLittle } = (manager as unknown as { deps: { openLittle: (...args: unknown[]) => void } }).deps
    const origin = { spaceId: 'space' }
    const window = { taken: false }
    openLittle('https://absent.example/', origin, window)
    expect(openLink).toHaveBeenCalledExactlyOnceWith('https://absent.example/', origin, window)
  })
})
