import { describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'

// feature-ipc.ts pulls Electron in with its imports: nothing of it is used by this message.
vi.mock('electron', () => new Proxy({ app: { getPath: () => '', getAppPath: () => '' } } as Record<string, unknown>, { get: (target, name: string) => (name in target ? target[name] : {}) }))
const { registerFeatureIpc } = await import('./feature-ipc')

function ask(answer: unknown, trusted = true) {
  const handlers = new Map<string, (event: unknown) => Promise<unknown>>()
  const ipc = { on: () => undefined, handle: (channel: string, handler: never) => void handlers.set(channel, handler) }
  const evaluateInPage = vi.fn(async () => answer)
  const browser = { evaluateInPage, useTranslator: () => undefined, translator: () => undefined, isPrivate: () => false }
  registerFeatureIpc(ipc as never, () => trusted, browser as never, {} as never, {} as never)
  return { reply: handlers.get(Channel.findEditable)!({ sender: {} }), evaluateInPage }
}

describe('whether the page has a field to replace in', () => {
  it('says no only when the page says no; with no answer it says nothing false', async () => {
    expect(await ask(false).reply).toBe(false)
    expect(await ask(true).reply).toBe(true)
    expect(await ask(undefined).reply).toBe(true)
  })

  it('runs nothing in the page for a sender that is not trusted', async () => {
    const { reply, evaluateInPage } = ask(false, false)
    expect(await reply).toBe(true)
    expect(evaluateInPage).not.toHaveBeenCalled()
  })
})
