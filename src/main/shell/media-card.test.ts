// The clocks of the card of a tab that plays (planche A02), as a window of the browser runs them (browser-media.ts): a media that plays is looked at
// again every few seconds, a card paused for ten minutes goes, and comes back with the sound.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MEDIA_PLAYER } from '@shared/media-player'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function card(info: { playing: boolean; audible: boolean }) {
  const own: Record<string, unknown> = {
    pages: new Map(),
    runtime: { tabs: { tab: { awake: true, ...info } } },
    mediaPlayers: ['tab'],
    mediaDue: new Map(),
    mediaRefresh: new Map(),
    mediaExpiry: new Map(),
    mediaExpired: new Set<string>(),
    store: { get: () => ({ settings: { mediaPlayer: true } }) },
    visibleIds: () => [],
    ownerOf: () => undefined,
    publish: vi.fn(),
    refreshMedia: vi.fn(),
    openMediaPlayer: vi.fn(),
    releaseMedia: shell['releaseMedia'],
    stopMediaClocks: shell['stopMediaClocks']
  }
  const fake = fakeBrowser(own)
  const set = (next: { playing: boolean; audible: boolean }) => {
    ;(own['runtime'] as { tabs: { tab: object } }).tabs.tab = { awake: true, ...next }
    shell['watchPlayer']!.call(fake.self, 'tab')
  }
  set(info)
  return { own, set, changed: () => shell['mediaChanged']!.call(fake.self, 'tab') }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('the clocks of a player', () => {
  it('looks again at a media that plays', () => {
    const { own } = card({ playing: true, audible: true })
    vi.advanceTimersByTime(MEDIA_PLAYER.refreshMs)
    expect(own['refreshMedia']).toHaveBeenCalledWith('tab')
  })

  it('takes away a card paused for ten minutes, and brings it back with the sound', () => {
    const { own, changed } = card({ playing: false, audible: false })
    vi.advanceTimersByTime(MEDIA_PLAYER.pausedMs - 1)
    expect(own['mediaPlayers']).toEqual(['tab'])
    vi.advanceTimersByTime(1)
    expect(own['mediaPlayers']).toEqual([])
    changed()
    expect(own['openMediaPlayer']).not.toHaveBeenCalled()
    ;(own['runtime'] as { tabs: { tab: { audible?: boolean } } }).tabs.tab.audible = true
    changed()
    expect(own['openMediaPlayer']).toHaveBeenCalledWith('tab')
  })

  it('counts the ten minutes from the pause: a media that plays again is not taken away', () => {
    const { own, set } = card({ playing: false, audible: false })
    vi.advanceTimersByTime(MEDIA_PLAYER.pausedMs / 2)
    set({ playing: true, audible: true })
    vi.advanceTimersByTime(MEDIA_PLAYER.pausedMs)
    expect(own['mediaPlayers']).toEqual(['tab'])
  })
})

describe('the call that is off screen (planche A03)', () => {
  const find = (over: { visible?: string[]; private?: boolean; locked?: boolean; callOut?: object; call?: object | undefined }) => {
    const fake = fakeBrowser({
      store: { get: () => ({ tabs: [{ id: 'tab', spaceId: 's', private: over.private }] }) },
      runtime: { tabs: { tab: { call: 'call' in over ? over.call : { since: 1, commands: [] }, callOut: over.callOut } } },
      visibleIds: () => over.visible ?? [],
      isTabLocked: () => over.locked === true
    })
    return shell['callElsewhere']!.call(fake.self)
  }

  it('is said for a tab that is not on screen, never a private, locked or lent one', () => {
    expect(find({})).toBe('tab')
    for (const over of [{ call: undefined }, { visible: ['tab'] }, { private: true }, { locked: true }, { callOut: { onTop: true } }]) expect(find(over), JSON.stringify(over)).toBeUndefined()
  })
})
