// The photo of a built-in video (builtin-poster.ts): the right file is asked for, a video of the user asks for none, and a failure is said.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { readBuiltinPoster } from './builtin-poster'

const asked: unknown[] = []
const answer = (reply: () => Promise<unknown>) => vi.stubGlobal('window', { lucium: { spaceBackgroundMedia: (request: unknown) => (asked.push(request), reply()) } })

afterEach(() => {
  asked.length = 0
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the photo of a video Lucium comes with', () => {
  it('is the .jpg of the video, as a blob URL', async () => {
    answer(() => Promise.resolve({ ok: true, data: new Uint8Array([1]), mimeType: 'image/jpeg' }))
    expect(await readBuiltinPoster('lucium-village.mp4')).toMatch(/^blob:/)
    expect(asked).toEqual([{ op: 'read', filename: 'lucium-village.jpg' }])
  })

  it('is not asked for a video of the user', async () => {
    answer(() => Promise.resolve({ ok: true }))
    expect(await readBuiltinPoster('1730000000000-0a1b2c3d.mp4')).toBeNull()
    expect(asked).toEqual([])
  })

  it('says in the console, with the name of the video, that it could not be read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    for (const reply of [() => Promise.resolve({ ok: false, message: 'gone' }), () => Promise.reject(new Error('no'))]) {
      answer(reply)
      expect(await readBuiltinPoster('lucium-village.mp4')).toBeNull()
    }
    expect(warn).toHaveBeenCalledTimes(2)
    for (const call of warn.mock.calls) expect(call[0]).toContain('lucium-village.mp4')
  })
})
