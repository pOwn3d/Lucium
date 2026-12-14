// The speed button of the media player, as a window of the browser runs it (browser-media.ts), on a stand-in of the class Browser (browser-fake.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function media(players: string[] = ['tab']) {
  const page = { setPlaybackRate: vi.fn(), setVolume: vi.fn() }
  const own: Record<string, unknown> = {
    pages: new Map([['tab', page]]),
    runtime: { tabs: { tab: { awake: true } } },
    mediaPlayers: players,
    mediaDue: new Map(),
    ownerOf: () => undefined,
    publish: vi.fn(),
    setTabRate: shell['setTabRate'],
    setTabVolume: shell['setTabVolume']
  }
  const fake = fakeBrowser(own)
  const rate = () => (own['runtime'] as { tabs: { tab: { rate?: number } } }).tabs.tab.rate
  return { page, rate, request: (value: number) => shell['mediaRequest']!.call(fake.self, { tabId: 'tab', command: 'rate', rate: value }), release: () => shell['releaseMedia']!.call(fake.self, 'tab') }
}

describe('the speed asked from the media player', () => {
  it('reaches the page of the tab and is shown by its bar, until 1', () => {
    const { page, rate, request } = media()
    request(1.5)
    expect(page.setPlaybackRate).toHaveBeenLastCalledWith(1.5)
    expect(rate()).toBe(1.5)
    request(1)
    expect(page.setPlaybackRate).toHaveBeenLastCalledWith(1)
    expect(rate()).toBeUndefined()
  })

  it('drives only a tab that has a player', () => {
    const { page, request } = media([])
    request(2)
    expect(page.setPlaybackRate).not.toHaveBeenCalled()
  })

  it('is given back to the page when the player ends', () => {
    const { page, rate, request, release } = media()
    request(2)
    release()
    expect(page.setPlaybackRate).toHaveBeenLastCalledWith(1)
    expect(rate()).toBeUndefined()
  })
})
