import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import { confinePage } from './confine-page'

const event = (url: string, isMainFrame = true) => ({ url, isMainFrame, preventDefault: vi.fn() })

describe('a confined page', () => {
  it('stops a link or a redirect that leaves its addresses, and hands the address back', () => {
    const contents = new EventEmitter()
    const left = vi.fn()
    confinePage(contents as never, { allows: (url) => url.startsWith('https://ok.test/'), left })
    for (const name of ['will-navigate', 'will-redirect']) {
      const away = event('https://away.test/')
      contents.emit(name, away)
      expect(away.preventDefault).toHaveBeenCalledOnce()
    }
    const stays = event('https://ok.test/a')
    contents.emit('will-navigate', stays)
    const inFrame = event('https://away.test/', false)
    contents.emit('will-redirect', inFrame)
    expect([stays.preventDefault.mock.calls.length, inFrame.preventDefault.mock.calls.length, left.mock.calls.length]).toEqual([0, 0, 2])
  })
})
