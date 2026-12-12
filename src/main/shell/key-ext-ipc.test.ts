import { describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import { defaultSettings } from '@shared/model'
import type { OmniboxRequest } from '@shared/omnibox'
import type { Browser } from './browser'
import type { ScopedIpc } from './ipc-scope'
import { registerKeyExtIpc } from './key-ext-ipc'

type Handler = (event: { sender: object }, ...args: unknown[]) => unknown

const ID = 'abcdefghijklmnopabcdefghijklmnop'

function setup(options: { on?: boolean; trusted?: boolean } = {}) {
  const handlers = new Map<string, Handler>()
  const ipc: ScopedIpc = {
    on: (channel, listener) => void handlers.set(channel, listener as Handler),
    handle: (channel, listener) => void handlers.set(channel, listener as Handler)
  }
  const sent: OmniboxRequest[] = []
  const browser = { omniboxEnter: (request: OmniboxRequest) => void sent.push(request) } as unknown as Browser
  const store = { get: () => ({ settings: { ...defaultSettings(), omniboxKeywords: options.on !== false } }) }
  const guard = vi.fn(() => options.trusted !== false)
  registerKeyExtIpc(ipc, guard, browser, store as never)
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  return { call: (raw: unknown) => handlers.get(Channel.omniboxEnter)!({ sender: {} }, raw), sent, warn, guard }
}

describe('the extension keyword IPC', () => {
  it('hands a well-formed request to the browser', () => {
    const t = setup()
    t.call({ extensionId: ID, text: 'react', disposition: 'currentTab' })
    expect(t.sent).toEqual([{ extensionId: ID, text: 'react', disposition: 'currentTab' }])
    expect(t.guard).toHaveBeenCalledWith(expect.anything(), Channel.omniboxEnter)
  })

  it('refuses a sender the window does not trust, and says nothing to the browser', () => {
    const t = setup({ trusted: false })
    t.call({ extensionId: ID, text: 'react', disposition: 'currentTab' })
    expect(t.sent).toEqual([])
  })

  it('refuses everything, and logs why, while the function is off', () => {
    const t = setup({ on: false })
    t.call({ extensionId: ID, text: 'react', disposition: 'currentTab' })
    expect(t.sent).toEqual([])
    expect(t.warn).toHaveBeenCalledWith(expect.stringContaining('off'))
  })

  it('ignores, and logs, a request that is not exactly an id, a text and a place', () => {
    const t = setup()
    for (const raw of [null, 'gh', { extensionId: 'nope', text: 'x', disposition: 'currentTab' }, { extensionId: ID, text: 'x', disposition: 'popup' }, { extensionId: ID, text: 'x', disposition: 'currentTab', extra: 1 }, { extensionId: ID, text: 7, disposition: 'currentTab' }]) t.call(raw)
    expect(t.sent).toEqual([])
    expect(t.warn).toHaveBeenCalledTimes(6)
  })
})

describe('the suggestions IPC', () => {
  function rig(options: { on?: boolean; trusted?: boolean } = {}) {
    const handlers = new Map<string, Handler>()
    const ipc: ScopedIpc = { on: (channel, listener) => void handlers.set(channel, listener as Handler), handle: (channel, listener) => void handlers.set(channel, listener as Handler) }
    const browser = { omniboxInput: vi.fn(async () => ({ suggestions: [{ content: 'a', description: 'a' }] })), omniboxCancel: vi.fn() }
    const store = { get: () => ({ settings: { ...defaultSettings(), omniboxKeywords: options.on !== false } }) }
    registerKeyExtIpc(ipc, () => options.trusted !== false, browser as unknown as Browser, store as never)
    const call = (channel: string, raw?: unknown) => handlers.get(channel)!({ sender: {} }, raw)
    return { browser, call }
  }

  it('hands a well-formed request to the browser, and the end of the typing', async () => {
    const r = rig()
    await expect(r.call(Channel.omniboxInput, { extensionId: ID, text: 'r' })).resolves.toEqual({ suggestions: [{ content: 'a', description: 'a' }] })
    r.call(Channel.omniboxCancel)
    expect(r.browser.omniboxCancel).toHaveBeenCalledTimes(1)
  })

  it('asks nothing for an untrusted sender, with the function off, or for a request that makes no sense', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    for (const r of [rig({ trusted: false }), rig({ on: false })]) {
      await expect(r.call(Channel.omniboxInput, { extensionId: ID, text: 'r' })).resolves.toEqual({ suggestions: [] })
      expect(r.browser.omniboxInput).not.toHaveBeenCalled()
    }
    const untrusted = rig({ trusted: false })
    untrusted.call(Channel.omniboxCancel)
    expect(untrusted.browser.omniboxCancel).not.toHaveBeenCalled()
    const r = rig()
    await expect(r.call(Channel.omniboxInput, { extensionId: ID, text: 1 })).resolves.toEqual({ suggestions: [] })
    expect(r.browser.omniboxInput).not.toHaveBeenCalled()
    warn.mockRestore()
  })
})
