// What the pill over a video asks of the shell (browser-tools.ts), on a stand-in of the class Browser.

import { describe, expect, it, vi } from 'vitest'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

let counter = 0
const ctx = { now: 1, newId: () => `id${++counter}` }

function browser(options: { private?: boolean; hidden?: boolean; privateWindow?: boolean; off?: boolean } = {}) {
  let state: SidebarState = createInitialState(ctx)
  state = reduce(state, { type: 'tab/open', url: 'https://video.example/film', ...(options.private ? { private: true } : {}) }, ctx)
  const tabId = state.tabs.at(-1)!.id
  if (options.off) state = reduce(state, { type: 'settings/update', patch: { videoPill: false } }, ctx)
  const calls = { dispatch: vi.fn(), showToast: vi.fn(), floatTabVideo: vi.fn(async () => true) }
  const fake = fakeBrowser({ ...calls, isPrivate: () => options.privateWindow === true, store: { get: () => state }, visible: new Set(options.hidden ? [] : [tabId]), runVideoPill: shell.runVideoPill })
  const say = (action: string) => shell.onToolMessage!.call(fake.self, tabId, { tool: 'pill', action })
  return { calls, say, tabId }
}

describe('the pill over a video, heard by the shell', () => {
  it('floats the video of its tab', () => {
    const { calls, say, tabId } = browser()
    say('float')
    expect(calls.floatTabVideo).toHaveBeenCalledWith(tabId)
  })

  it('hides itself on this site, or everywhere', () => {
    const { calls, say } = browser()
    say('hide-site')
    expect(calls.dispatch).toHaveBeenLastCalledWith({ type: 'settings/update', patch: { videoPillHiddenSites: ['video.example'] } })
    say('hide')
    expect(calls.dispatch).toHaveBeenLastCalledWith({ type: 'settings/update', patch: { videoPill: false } })
    expect(calls.showToast).toHaveBeenCalledTimes(2)
  })

  it('is not heard from a private tab or window, from a page off the screen, or once switched off', () => {
    for (const options of [{ private: true }, { privateWindow: true }, { hidden: true }, { off: true }]) {
      const { calls, say } = browser(options)
      say('float')
      say('hide-site')
      say('hide')
      expect(calls.floatTabVideo).not.toHaveBeenCalled()
      expect(calls.dispatch).not.toHaveBeenCalled()
    }
  })
})

describe('the menu of a page, asked of the shell', () => {
  it('says that no video floats out of a private window, and only there', () => {
    const state = createInitialState(ctx)
    const ask = (privateWindow: boolean) => {
      const fake = fakeBrowser({ isPrivate: () => privateWindow, store: { get: () => state }, runtime: { tabs: {} } })
      return shell.menuOptionsFor!.call(fake.self, 'tab', 'https://video.example/film') as { noFloatingVideo?: boolean }
    }
    expect(ask(true).noFloatingVideo).toBe(true)
    expect(ask(false).noFloatingVideo).toBeUndefined()
  })
})
