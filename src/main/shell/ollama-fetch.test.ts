// The way out of a request of the page summary: Electron's net.fetch, for Ollama on this computer, and nothing at all for another computer.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({ net: vi.fn() }))
vi.mock('electron', () => ({ net: { fetch: electron.net } }))

const { ollamaFetch } = await import('./ollama-fetch')

beforeEach(() => void electron.net.mockReset().mockImplementation(async () => new Response('local')))

describe('a request of the page summary', () => {
  it('goes to Ollama on this computer through net.fetch, with neither the cookies nor the credentials of the session', async () => {
    for (const url of ['http://localhost:11434/api/tags', 'http://127.0.0.1:11434/api/tags', 'http://[::1]:11434/api/tags']) {
      electron.net.mockClear()
      expect(await (await ollamaFetch(url, { method: 'POST', body: 'x' })).text()).toBe('local')
      expect(electron.net.mock.calls).toEqual([[url, { method: 'POST', body: 'x', credentials: 'omit', redirect: 'error' }]])
    }
  })

  it('follows no redirect, even when the caller forgot to say so or said the contrary', async () => {
    await ollamaFetch('http://localhost:11434/api/tags')
    await ollamaFetch('http://localhost:11434/api/tags', { redirect: 'follow' })
    expect(electron.net.mock.calls.map(([, init]) => (init as RequestInit).redirect)).toEqual(['error', 'error'])
  })

  // Guard: the page text never leaves the computer, whoever calls this and whatever was checked before.
  it('is refused for another computer, on the local network or not: nothing is sent', async () => {
    for (const url of ['http://192.168.1.20:11434/api/tags', 'http://100.64.0.7:11434/api/tags', 'http://mon-mac.local:11434/api/generate', 'https://ollama.exemple.fr/api/tags']) {
      await expect(ollamaFetch(url), url).rejects.toThrow('not one of this computer')
    }
    expect(electron.net).not.toHaveBeenCalled()
  })
})
