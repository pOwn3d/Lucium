import { describe, expect, it, vi } from 'vitest'
import { SHOW_SELECTORS_WORLD, watchSelectors, type WatchedContents } from './show-selectors'

function page(url = 'https://a.example/') {
  const listeners = new Map<string, () => void>()
  const asked: Array<{ world: number; code: string; answer: (value: unknown) => void; fail: (error: Error) => void }> = []
  const state = { url, destroyed: false }
  const contents: WatchedContents = {
    getURL: () => state.url,
    isDestroyed: () => state.destroyed,
    executeJavaScriptInIsolatedWorld: (world, scripts) => new Promise((answer, fail) => void asked.push({ world, code: scripts[0]!.code, answer, fail })),
    on: (event, listener) => void listeners.set(event, listener),
    removeListener: (event) => void listeners.delete(event)
  }
  const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
  return { contents, asked, listeners, state, tick }
}

describe('the watch of a tab', () => {
  it('runs in its own world and tells each change, asking again with what was found', async () => {
    const p = page()
    const told: string[][] = []
    watchSelectors(p.contents, ['video', 'img'], (found) => told.push(found))
    expect(p.asked[0]!.world).toBe(SHOW_SELECTORS_WORLD)
    expect(p.asked[0]!.code).toContain('(["video","img"], null)')
    p.asked[0]!.answer([])
    await p.tick()
    expect(told).toEqual([])
    // Only what was asked about is kept of an answer.
    p.asked[1]!.answer(['img', 'body'])
    await p.tick()
    expect(told).toEqual([['img']])
    expect(p.asked[2]!.code).toContain('["img"])')
  })

  it('forgets what a document showed when another takes its place, and ignores the late answer of the old one', async () => {
    const p = page()
    const told: string[][] = []
    watchSelectors(p.contents, ['video'], (found) => told.push(found))
    p.asked[0]!.answer(['video'])
    await p.tick()
    p.listeners.get('did-navigate')!()
    expect(told).toEqual([['video'], []])
    p.asked[1]!.answer(['video'])
    await p.tick()
    expect(told).toEqual([['video'], []])
  })

  it('asks nothing of a page that is not of the web', () => {
    const p = page('chrome-extension://abc/page.html')
    watchSelectors(p.contents, ['video'], () => {})
    expect(p.asked).toEqual([])
  })

  it('ends when told to', async () => {
    const p = page()
    const told: string[][] = []
    const stop = watchSelectors(p.contents, ['video'], (found) => told.push(found))
    stop()
    p.asked[0]!.answer(['video'])
    await p.tick()
    expect(told).toEqual([])
    expect(p.listeners.size).toBe(0)
  })

  it('says so when the page cannot be asked, and keeps nothing of it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const p = page()
    const told: string[][] = []
    watchSelectors(p.contents, ['video'], (found) => told.push(found))
    p.asked[0]!.answer(['video'])
    await p.tick()
    p.asked[1]!.fail(new Error('gone'))
    await p.tick()
    expect(told).toEqual([['video'], []])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be watched'), 'gone')
    warn.mockRestore()
  })
})
