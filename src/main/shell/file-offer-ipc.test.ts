import { describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'

const createThumbnailFromPath = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({ nativeImage: { createThumbnailFromPath } }))
const { registerFileOfferIpc } = await import('./file-offer-ipc')

function world(allowed: boolean) {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const offers = { answer: vi.fn(() => ({ ok: true })), picturePath: vi.fn(() => '/p/shot.png') }
  registerFileOfferIpc({ on: vi.fn(), handle: (channel: string, listener: never) => void handlers.set(channel, listener) }, () => allowed, { fileOffers: () => offers } as never)
  const call = (channel: string, ...args: unknown[]) => handlers.get(channel)!({ sender: {} }, ...args)
  return { offers, call }
}

describe('the channels of the sheet of recent files', () => {
  it('answer nothing to a sender the guard refuses', async () => {
    const w = world(false)
    expect(w.call(Channel.fileOfferAnswer, {})).toEqual({ ok: false, reason: 'refused' })
    expect(await w.call(Channel.fileOfferThumbnail, 'id', 0)).toBeNull()
    expect(w.offers.answer).not.toHaveBeenCalled()
    expect(w.offers.picturePath).not.toHaveBeenCalled()
  })

  it('give a thumbnail, and say why when there is none', async () => {
    const w = world(true)
    createThumbnailFromPath.mockResolvedValueOnce({ toDataURL: () => 'data:image/png;base64,AA' })
    expect(await w.call(Channel.fileOfferThumbnail, 'id', 0)).toBe('data:image/png;base64,AA')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    createThumbnailFromPath.mockRejectedValueOnce(new Error('unsupported'))
    expect(await w.call(Channel.fileOfferThumbnail, 'id', 0)).toBeNull()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[file-offer]'), 'unsupported')
    warn.mockRestore()
  })
})
