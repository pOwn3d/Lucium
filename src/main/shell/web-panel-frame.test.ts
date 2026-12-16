// The room the window keeps above the docked panel (board B13): a web panel has a second line, an extension's panel has not.

import { describe, expect, it, vi } from 'vitest'
import { SIDE_PANEL_HEADER_HEIGHT, WEB_PANEL_HEADER_HEIGHT } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({} as Record<string | symbol, unknown>, { get: (target, prop) => (prop in target ? target[prop] : {}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function headerHeight(webPanel: object | null): number {
  const state = createInitialState({ now: 0, newId: () => 'x' })
  const fake = fakeBrowser({ webPanel, win: { getContentBounds: () => ({ x: 0, y: 0, width: 1200, height: 800 }) }, store: { get: () => state }, placement: () => ({ right: false, docked: false }), k: () => 1, dockWidth: () => 380, cardLeft: () => 250, toolbarLine: () => false })
  return (shell['frame']!.call(fake.self) as { panelHeader: { height: number } }).panelHeader.height
}

describe('the strip above the docked panel', () => {
  it('is that of two lines for a web panel, of one otherwise', () => {
    expect(headerHeight({})).toBe(WEB_PANEL_HEADER_HEIGHT)
    expect(headerHeight(null)).toBe(SIDE_PANEL_HEADER_HEIGHT)
  })
})
