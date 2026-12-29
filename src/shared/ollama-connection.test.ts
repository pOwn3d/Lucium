// The connection test of Ollama goes out by the fetcher it is given (Electron's net.fetch in the application), never by the global fetch of
// Node, and only to an address of this Mac.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { listOllamaModels, resolveOllamaModel, testOllamaConnection } from './ollama'

afterEach(() => vi.restoreAllMocks())

const tags = () => new Response(JSON.stringify({ models: [{ name: 'mistral:latest' }] }), { status: 200 })

describe('the connection test of Ollama', () => {
  it('asks the address it is given through the fetcher it is given, and lists the models', async () => {
    const globalFetch = vi.spyOn(globalThis, 'fetch')
    const fetcher = vi.fn(async () => tags())
    const result = await testOllamaConnection('http://127.0.0.1:11434/', fetcher)
    expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:11434/api/tags', expect.anything())
    expect(globalFetch).not.toHaveBeenCalled()
    expect(result).toEqual({ ok: true, models: ['mistral'] })
  })

  it('reports an error when the fetcher fails', async () => {
    const fetcher = vi.fn(async () => {
      throw new Error('refused')
    })
    expect(await testOllamaConnection('http://localhost:11434', fetcher)).toEqual({ ok: false, error: 'refused' })
  })
})

// Even called directly, with no check before it, no function of the file asks another computer anything.
describe('another computer, of the local network or not', () => {
  const REMOTE = ['http://8.8.8.8:11434', 'https://ollama.exemple.fr', 'http://localhost.evil.com:11434', 'http://box.lan:11434', 'http://192.168.1.50:11434', 'http://mon-mac.local:11434']

  it('is not asked for a connection test, a list of models or the model of a summary: the failure is said, and no request leaves', async () => {
    const globalFetch = vi.spyOn(globalThis, 'fetch')
    const fetcher = vi.fn(async () => tags())
    for (const url of REMOTE) {
      expect(await testOllamaConnection(url, fetcher), url).toMatchObject({ ok: false, error: expect.stringContaining('not one of this computer') })
      expect(await listOllamaModels(url, fetcher), url).toMatchObject({ ok: false, error: expect.stringContaining('not one of this computer') })
      expect(await resolveOllamaModel(url, 'mistral', fetcher), url).toEqual({ ok: false, reason: 'unreachable' })
    }
    expect(fetcher).not.toHaveBeenCalled()
    expect(globalFetch).not.toHaveBeenCalled()
  })
})

// A program answering on the port could answer with a redirect to another computer: it is an error, never followed.
describe('a redirect', () => {
  it('is refused by every request to Ollama', async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => tags())
    await testOllamaConnection('http://localhost:11434', fetcher)
    await listOllamaModels('http://localhost:11434', fetcher)
    await resolveOllamaModel('http://localhost:11434', 'mistral', fetcher)
    expect(fetcher).toHaveBeenCalledTimes(3)
    for (const [, init] of fetcher.mock.calls) expect(init?.redirect).toBe('error')
  })
})
