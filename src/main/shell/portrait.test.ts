import { beforeEach, describe, expect, it, vi } from 'vitest'

const played = vi.hoisted(() => ({
  /** What the system gives a window on a 1920 x 1080 screen: Windows and Linux cut it to the screen. */
  screen: { width: 1920, height: 1032 },
  drawn: 'data:image/png;base64,' + Buffer.from('portrait').toString('base64'),
  open: 0
}))

vi.mock('electron', () => ({
  nativeImage: { createFromBuffer: () => ({ getSize: () => ({ width: 1600, height: 900 }) }) },
  BrowserWindow: class {
    private paint: ((event: unknown, dirty: unknown, image: unknown) => void) | undefined
    constructor() {
      played.open++
    }
    loadURL = async () => undefined
    loadFile = async () => undefined
    destroy = () => void played.open--
    webContents = {
      executeJavaScript: async (code: string) => (code.includes('toDataURL') ? played.drawn : true),
      on: (_name: string, listener: (event: unknown, dirty: unknown, image: unknown) => void) => void (this.paint = listener),
      // A frame painted off screen is never larger than the window the system gave.
      invalidate: () => this.paint?.({}, {}, { isEmpty: () => false, getSize: () => ({ width: 1080, height: played.screen.height }), toPNG: () => Buffer.from('cut') })
    }
  }
}))

import { renderPortrait } from './portrait'

describe('renderPortrait', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    played.open = 0
    return () => vi.useRealTimers()
  })

  it('makes the picture on a screen shorter than the portrait, and closes its window', async () => {
    const made = renderPortrait(Buffer.from('capture'), '#3366cc').then((png) => png?.toString(), (error: Error) => error.message)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(await made).toBe('portrait')
    expect(played.open).toBe(0)
  })

  it('fails, and closes its window, when the page answers no picture', async () => {
    const real = played.drawn
    played.drawn = 'data:,'
    await expect(renderPortrait(Buffer.from('capture'), null)).rejects.toThrow('not a PNG')
    played.drawn = real
    expect(played.open).toBe(0)
  })
})
