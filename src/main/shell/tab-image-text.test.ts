// « Copy Text from Image » in a tab: the events the real `ensurePage` hands to the engine for a tab's page (browser-fake.test-support.ts
// stands in for the window). The other windows that show a page have this check beside their own tests.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce } from '@shared/sidebar'
import type { PageEvents } from '../engine/types'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

// The shell reaches Electron only when a method runs.
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const copyTextOfImage = vi.hoisted(() => vi.fn((_copyImage: () => void, _say: (message: string) => void) => undefined))
vi.mock('./image-text', () => ({ copyTextOfImage }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }

describe('the page of a tab', () => {
  it.each([{ private: false }, { private: true }])('offers « Copy Text from Image », and says what became of it in the notice of the window (private: $private)', (kind) => {
    const state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://a.test/', ...kind }, ctx)
    const tab = state.tabs.at(-1)!
    let events: PageEvents | null = null
    const page = { loadURL: () => {}, watchKeys: () => {}, restoreHistory: () => false }
    const engine = { createPage: (_options: unknown, handlers: PageEvents) => ((events = handlers), page) }
    const fake = fakeBrowser({
      pageEvents: shell['pageEvents'],
      pages: new Map(),
      opening: null,
      creating: new Set(),
      store: { get: () => state },
      options: {},
      engine,
      privateContext: () => engine,
      isPrivate: () => false,
      containerKeyOf: () => '',
      pageSession: new Map(),
      pageAutoplay: new Map(),
      pageContainer: new Map(),
      privatePages: new Set(),
      idleSince: new Map(),
      runtime: { tabs: {} },
      carriedHistory: new Map(),
      reopened: { take: () => undefined },
      leader: { slept: { take: () => undefined } }
    })
    shell['ensurePage']!.call(fake.self, tab)
    const copyImage = vi.fn()
    events!.copyImageText!(copyImage)
    expect(copyTextOfImage).toHaveBeenLastCalledWith(copyImage, expect.any(Function))
    copyTextOfImage.mock.lastCall![1]('Copied')
    expect(fake.calls.filter((call) => call.name === 'showToast').map((call) => call.args[0])).toEqual(['Copied'])
  })
})
