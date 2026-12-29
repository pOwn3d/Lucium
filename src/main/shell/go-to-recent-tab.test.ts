// Onglets › « Onglet suivant (utilisation récente) » and « précédent », chosen with the pointer: the tab is shown at once, in the order of last use.
import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { BrowserOverlay } from './browser-overlay'

const shell = methodsOf(BrowserOverlay.prototype)

/** Three tabs, the last one on screen, used in the order c, a, b (the latest first). */
function goTo(direction: 1 | -1, ids = ['a', 'b', 'c']): unknown[][] {
  const base = createInitialState({ now: 0, newId: () => 'home' })
  const spaceId = base.spaces[0]!.id
  const state: SidebarState = {
    ...base,
    tabs: ids.map((id) => ({ id, spaceId, url: `https://${id}.example/`, title: id, pinned: false, createdAt: 1, lastActiveAt: 1 })),
    activeTabBySpace: { [spaceId]: ids.at(-1)! }
  }
  const dispatch = vi.fn()
  const fake = fakeBrowser({ store: { get: () => state }, group: new Set(), usedAt: new Map([['c', 30], ['a', 20], ['b', 10]]), thumbnailSource: null, dispatch })
  fake.self['recentCards'] = () => shell['recentCards']!.call(fake.self)
  shell['goToRecentTab']!.call(fake.self, direction)
  return dispatch.mock.calls
}

describe('goToRecentTab', () => {
  it('shows the tab used just before, or the one used the longest ago', () => {
    expect(goTo(1)).toEqual([[{ type: 'tab/select', id: 'a' }]])
    expect(goTo(-1)).toEqual([[{ type: 'tab/select', id: 'b' }]])
  })

  it('does nothing with a single tab', () => {
    expect(goTo(1, ['c'])).toEqual([])
  })
})
