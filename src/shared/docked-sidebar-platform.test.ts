// The tiles of the docked sidebar carry the shortcut of the system they are on. The nine item commands have the same default everywhere today:
// the table of defaults is played so that the call is seen to ask with the system.

import { describe, expect, it, vi } from 'vitest'
import { dockColumn } from './docked-sidebar'
import type { PlatformId } from './platform'
import { createInitialState, reduce, type Action } from './sidebar'
import type { SidebarState } from './model'

vi.mock('./platform', async (original) => {
  const real = await original<typeof import('./platform')>()
  return { ...real, defaultAcceleratorFor: (platform: PlatformId, id: string, standard: string) => (platform === 'darwin' ? real.defaultAcceleratorFor(platform, id, standard) : `${platform}:${id}`) }
})

let counter = 0
const ctx = { now: 1_000, newId: () => `id${++counter}` }
const run = (state: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((s, a) => reduce(s, a, ctx), state)

function pinnedTwice(keyBindings: Record<string, string> = {}) {
  let s = run(createInitialState(ctx), { type: 'settings/update', patch: { keyBindings } }, { type: 'tab/open', url: 'https://a.fr/', background: true }, { type: 'tab/open', url: 'https://b.fr/', background: true })
  for (const tab of s.tabs) s = run(s, { type: 'tab/pin', id: tab.id })
  return { s, space: s.spaces[0]!.id }
}

const keys = (platform: PlatformId, keyBindings?: Record<string, string>) => {
  const { s, space } = pinnedTwice(keyBindings)
  return dockColumn(s, space, { tabs: {} }, platform).pinned.map((tile) => tile.shortcut)
}

describe('the shortcuts of the docked sidebar', () => {
  it.each<PlatformId>(['win32', 'linux'])('on %s are the defaults of the system', (system) => {
    expect(keys(system)).toEqual([`${system}:item1`, `${system}:item2`])
  })

  it.each<PlatformId>(['win32', 'linux'])('on %s keep what the person chose, or none when they removed it', (system) => {
    expect(keys(system, { item1: 'Alt+Q', item2: '' })).toEqual(['Alt+Q', undefined])
  })

  it('on macOS are ⌘1 and ⌘2', () => {
    expect(keys('darwin')).toEqual(['CmdOrCtrl+1', 'CmdOrCtrl+2'])
  })
})
