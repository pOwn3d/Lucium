// Which pages the shell arms with copy, paste and right click: the real `toolsFor` of the shell, on a stand-in.

import { describe, expect, it, vi } from 'vitest'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

let counter = 0
const ctx = { now: 1, newId: () => `id${++counter}` }

function armed(isPrivate: boolean, tab: { private?: boolean }): boolean {
  let state: SidebarState = createInitialState(ctx)
  state = reduce(state, { type: 'copyunblock/site', site: 'shop.example', on: true }, ctx)
  state = reduce(state, { type: 'tab/open', url: 'https://shop.example/', ...tab }, ctx)
  const fake = fakeBrowser({ isPrivate: () => isPrivate, store: { get: () => state }, syncedSplits: new Set<string>() })
  return (shell.toolsFor!.call(fake.self, state.tabs.at(-1)!.id) as { copyUnblock: boolean }).copyUnblock
}

describe('the pages that carry copy, paste and right click', () => {
  it('are those of a listed site, in a normal tab and in a private window, never in a private tab', () => {
    expect([armed(false, {}), armed(true, {}), armed(false, { private: true })]).toEqual([true, true, false])
  })
})
