// What `sync` (browser-layout.ts) does to a menu drawn by Lucium when the tab on screen changes: the menu was drawn for the tab that left, so it closes, in
// this window only; a sync that leaves the same tab on screen leaves the menu open. What `closeIn` does to the menu itself: drawn-menu.test.ts. The methods of
// the shell run on a stand-in (sync-host.test-support.ts).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { methodsOf } from './browser-fake.test-support'
import { syncHost } from './sync-host.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const { setDrawnMenus } = await import('./drawn-menu')
const shell = methodsOf(Browser.prototype)

/** The menus drawn by Lucium, as the wiring of the windows sets them: which windows were told to close theirs. */
function drawnMenus() {
  const closedIn: unknown[] = []
  setDrawnMenus({ closeIn: (win: unknown) => void closedIn.push(win) } as never)
  return closedIn
}

afterEach(() => setDrawnMenus(null))

describe('a menu drawn by Lucium when the tab on screen changes', () => {
  it('closes in the window whose tab changed', () => {
    const closedIn = drawnMenus()
    const win = { id: 'this window' }
    // The window showed no tab, or another one, before this sync.
    const host = syncHost(['https://journal.example/'], undefined, { shownTabId: 'another tab', win })
    shell['sync']!.call(host.fake.self)
    expect(closedIn).toEqual([win])
  })

  it('stays open while the same tab stays on screen', () => {
    const closedIn = drawnMenus()
    const host = syncHost(['https://journal.example/'], undefined, { win: { id: 'this window' } })
    shell['sync']!.call(host.fake.self)
    expect(closedIn).toEqual([])
  })
})
