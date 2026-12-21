// The channel of the GitLab token: one request at a time, read before anything is done, refused in a private window, while locked, and (but to forget) while the
// live folders are off. No reply holds a token, and no log line does.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import { LiveTokenError, type LiveTokenPort } from './live-tokens'

// A made-up string of the shape of a token.
const TOKEN = 'glpat-not-a-real-token-0000'

const kept = new Map<string, string>()
const port: LiveTokenPort = {
  has: vi.fn((host: string) => kept.has(host)),
  set: vi.fn((host: string, token: string) => void kept.set(host, token)),
  clear: vi.fn((host: string) => void kept.delete(host)),
  get: vi.fn((host: string) => kept.get(host) ?? null)
}
vi.mock('./live-tokens-electron', () => ({ liveTokenStore: () => port }))

const { answerLiveToken, registerLiveTokenIpc } = await import('./live-token-ipc')

const on = { tokens: port, enabled: () => true }
const off = { tokens: port, enabled: () => false }

beforeEach(() => {
  kept.clear()
  vi.clearAllMocks()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

describe('the answers of the token channel', () => {
  it('keeps a token for a host, says one is kept, and forgets it', () => {
    expect(answerLiveToken({ op: 'has', host: 'gitlab.example.fr' }, on)).toEqual({ ok: true, stored: false })
    expect(answerLiveToken({ op: 'set', host: 'gitlab.example.fr', token: TOKEN }, on)).toEqual({ ok: true, stored: true })
    expect(port.set).toHaveBeenCalledWith('gitlab.example.fr', TOKEN)
    expect(answerLiveToken({ op: 'has', host: 'gitlab.example.fr' }, on)).toEqual({ ok: true, stored: true })
    expect(answerLiveToken({ op: 'clear', host: 'gitlab.example.fr' }, on)).toEqual({ ok: true, stored: false })
    expect(kept.size).toBe(0)
  })

  it('never gives a token back: no reply of any request holds one', () => {
    const replies = [
      answerLiveToken({ op: 'set', host: 'gitlab.example.fr', token: TOKEN }, on),
      answerLiveToken({ op: 'has', host: 'gitlab.example.fr' }, on),
      answerLiveToken({ op: 'get', host: 'gitlab.example.fr' }, on),
      answerLiveToken({ op: 'has', host: 'gitlab.example.fr', token: TOKEN }, on)
    ]
    for (const reply of replies) expect(JSON.stringify(reply)).not.toContain(TOKEN)
    expect(port.get).not.toHaveBeenCalled()
  })

  it('refuses a request that is not exactly one of the three, before it touches the store', () => {
    for (const raw of [null, 'has', { op: 'get', host: 'gitlab.com' }, { op: 'set', host: 'gitlab.com', token: 'bad token' }, { op: 'has', host: 'localhost' }]) {
      expect(answerLiveToken(raw, on), JSON.stringify(raw)).toEqual({ ok: false, error: 'invalid' })
    }
    for (const call of [port.has, port.set, port.clear, port.get]) expect(call).not.toHaveBeenCalled()
  })

  it('does nothing with the store while the live folders are off, except forget a token', () => {
    kept.set('gitlab.example.fr', TOKEN)
    vi.clearAllMocks()
    expect(answerLiveToken({ op: 'has', host: 'gitlab.example.fr' }, off)).toEqual({ ok: false, error: 'off' })
    expect(answerLiveToken({ op: 'set', host: 'gitlab.example.fr', token: TOKEN }, off)).toEqual({ ok: false, error: 'off' })
    expect(port.has).not.toHaveBeenCalled()
    expect(port.set).not.toHaveBeenCalled()
    expect(answerLiveToken({ op: 'clear', host: 'gitlab.example.fr' }, off)).toEqual({ ok: true, stored: false })
    expect(kept.size).toBe(0)
  })

  it('says the keychain cannot keep it, or that the token was refused, with a kind and no token in the reply or the log', () => {
    const failing = (kind: 'unavailable' | 'full'): LiveTokenPort => ({
      ...port,
      set: () => {
        throw new LiveTokenError(kind)
      }
    })
    expect(answerLiveToken({ op: 'set', host: 'gitlab.example.fr', token: TOKEN }, { tokens: failing('unavailable'), enabled: () => true })).toEqual({ ok: false, error: 'unavailable' })
    expect(answerLiveToken({ op: 'set', host: 'gitlab.example.fr', token: TOKEN }, { tokens: failing('full'), enabled: () => true })).toEqual({ ok: false, error: 'invalid' })
    const odd: LiveTokenPort = {
      ...port,
      set: () => {
        throw new Error(`boom ${TOKEN}`)
      }
    }
    expect(answerLiveToken({ op: 'set', host: 'gitlab.example.fr', token: TOKEN }, { tokens: odd, enabled: () => true })).toEqual({ ok: false, error: 'invalid' })
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(TOKEN)
  })
})

describe('the registered handler', () => {
  type Handler = (event: { sender: object }, raw: unknown) => unknown
  const handlers = new Map<string, Handler>()
  const ipc = { on: () => undefined, handle: (channel: string, handler: Handler) => void handlers.set(channel, handler) }
  const sender = { id: 1 }
  const setup = (over: { trusted?: boolean; isPrivate?: boolean; liveFolders?: boolean } = {}) => {
    handlers.clear()
    const { trusted = true, isPrivate = false, liveFolders = true } = over
    registerLiveTokenIpc(ipc as never, () => trusted, { isPrivate: () => isPrivate } as never, { get: () => ({ settings: { liveFolders } }) } as never)
    return handlers.get(Channel.liveToken)!
  }

  it('answers the interface of a window that is trusted, and reads the setting at each request', () => {
    expect(setup()({ sender }, { op: 'set', host: 'gitlab.example.fr', token: TOKEN })).toEqual({ ok: true, stored: true })
    expect(setup({ liveFolders: false })({ sender }, { op: 'has', host: 'gitlab.example.fr' })).toEqual({ ok: false, error: 'off' })
  })

  it('answers nothing to a sender the guard refuses (untrusted, or the application locked), and nothing in a private window', () => {
    expect(setup({ trusted: false })({ sender }, { op: 'set', host: 'gitlab.example.fr', token: TOKEN })).toEqual({ ok: false, error: 'off' })
    expect(setup({ isPrivate: true })({ sender }, { op: 'set', host: 'gitlab.example.fr', token: TOKEN })).toEqual({ ok: false, error: 'off' })
    expect(port.set).not.toHaveBeenCalled()
  })
})
