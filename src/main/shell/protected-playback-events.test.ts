// The real `pageEvents` of the shell: a refused protected playback of a tab is told to the message of protected-playback.ts, with the window and the tab.

import { describe, expect, it, vi } from 'vitest'
import type { PageEvents } from '../engine/types'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const tellProtectedPlayback = vi.hoisted(() => vi.fn((..._args: unknown[]) => undefined))
vi.mock('./protected-playback', () => ({ tellProtectedPlayback }))
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

describe('a protected playback refused to the page of a tab', () => {
  it('is said by the window that holds it, for that tab', () => {
    const tab = { id: 'tab-1', url: 'https://www.netflix.com/watch/1', title: 'Netflix' }
    const win = {}
    const owner = { win, store: { get: () => ({ tabs: [tab] }) } }
    const events = shell['pageEvents']!.call(fakeBrowser({ ownerOf: () => owner }).self, tab) as PageEvents
    events.protectedPlaybackRefused!()
    expect(tellProtectedPlayback).toHaveBeenCalledTimes(1)
    const [host, shownIn, shown] = tellProtectedPlayback.mock.calls[0]!
    expect(host).toBe(owner)
    expect(shownIn).toBe(win)
    expect((shown as () => unknown)()).toBe(tab)
  })
})
