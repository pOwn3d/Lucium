// A row that opens a menu on a right click opens it on the Menu key and on Shift+F10 too (RGAA 7.3, WCAG 2.1.1): Chromium does not turn those keys into a
// `contextmenu` event on every system. The wiring is read from the source, as the other source tests of the interface do: each `onContextMenu` of a surface
// has its `opensMenu(` in an `onKeyDown`, except the ones named here, which have no control to take the focus.

import { describe, expect, it } from 'vitest'

const sources = import.meta.glob('./*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

/** The `onContextMenu` of a surface that no key can reach, and why. Toolbar.tsx is left out: it keeps its own keys (toolbar-readable.test.ts). The cover of a drawn menu only closes it. */
const WITHOUT_KEY: Readonly<Record<string, { count: number; why: string }>> = {
  './Sidebar.tsx': { count: 1, why: 'the sidebar itself takes no focus; its menu is the one of the space button and of the space header' },
  './DockedSidebar.tsx': { count: 1, why: 'the docked column itself takes no focus; its menu is the one of the space button' },
  './DrawnMenuSurface.tsx': { count: 1, why: 'the cover of a drawn menu: a right click closes it' }
}

const occurrences = (source: string, word: string): number => source.split(word).length - 1

describe('the menus of the rows have a key', () => {
  const files = Object.entries(sources).filter(([, source]) => source.includes('onContextMenu='))

  it('finds the surfaces that have a context menu', () => {
    expect(files.map(([name]) => name).sort()).toContain('./SidebarRows.tsx')
    // Seven since the toolbar dropped the page actions that had a menu of their own (Toolbar.tsx keeps its own keys, toolbar-readable.test.ts).
    expect(files.length).toBeGreaterThanOrEqual(7)
  })

  it.each(files.filter(([name]) => name !== './Toolbar.tsx'))('%s: every context menu has its key', (name, source) => {
    const menus = occurrences(source, 'onContextMenu=')
    const keys = occurrences(source, 'opensMenu(')
    const without = WITHOUT_KEY[name]?.count ?? 0
    expect(keys, `${name} has ${menus} onContextMenu, ${without} without a key, and ${keys} opensMenu( calls`).toBe(menus - without)
  })
})
