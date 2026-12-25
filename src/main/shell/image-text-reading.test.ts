// The wiring of « Copy Text from Image »: what a window gives to say that the text is being read reaches the copy.

import { describe, expect, it, vi } from 'vitest'

const copy = vi.hoisted(() => vi.fn((_deps: { say: unknown; reading?: unknown }) => Promise.resolve()))
vi.mock('electron', () => ({ app: { getAppPath: () => '/app' }, clipboard: {}, ClipboardItem: class {} }))
vi.mock('../ocr/copy-image-text', () => ({ copyImageText: copy }))
vi.mock('../ocr/engines', () => ({ macOcrEngine: () => async () => '', windowsOcrEngine: () => async () => '', linuxOcrEngine: () => async () => '', ocrHelperPath: () => '' }))
vi.mock('../runtime', () => ({ isBuiltApp: () => false }))

const { copyTextOfImage } = await import('./image-text')

describe('copyTextOfImage', () => {
  it('passes on what says the reading, and nothing where a window has no place for it', () => {
    const say = vi.fn()
    const reading = vi.fn()
    copyTextOfImage(vi.fn(), say, reading)
    expect(copy.mock.lastCall![0]).toMatchObject({ say, reading })
    copyTextOfImage(vi.fn(), say)
    expect(copy.mock.lastCall![0]).not.toHaveProperty('reading')
  })
})
