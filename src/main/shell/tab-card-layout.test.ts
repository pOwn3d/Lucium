// Where the view of the card of a hovered tab is put among the views of the window (browser-layout.ts).

import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub, construct: () => stub as object })
  return new Proxy({} as Record<string, unknown>, { has: (_t, prop) => !inert(prop), get: (_t, prop) => (inert(prop) ? undefined : stub) })
})

const { BrowserLayout } = await import('./browser-layout')

function lay(card: { open?: boolean; menu?: boolean; allowed?: boolean }) {
  const view = { setBounds: vi.fn() }
  const bounds = { x: 270, y: 78, width: 300, height: 280 }
  let open = card.open ?? true
  const window = { tabCardView: { want: vi.fn(), ensure: () => view, current: () => view }, tabCard: { drop: () => (open = false), isOpen: () => open, bounds: () => (open ? bounds : null), hasMenu: () => card.menu === true }, win: { contentView: { children: [view], removeChildView: vi.fn() } } }
  const onTop: unknown[] = []
  ;(BrowserLayout.prototype as unknown as { layoutTabCard(onTop: unknown[], allowed: boolean): void }).layoutTabCard.call(window, onTop, card.allowed ?? true)
  return { view, onTop, bounds, removed: window.win.contentView.removeChildView }
}

describe('the view of the card among the views of the window', () => {
  it('is laid at the bounds of the card, above the pages', () => {
    const { view, onTop, bounds } = lay({})
    expect(view.setBounds).toHaveBeenCalledWith(bounds)
    expect(onTop).toEqual([view])
  })

  it('is not raised again while its menu is open above it', () => {
    expect(lay({ menu: true }).onTop).toEqual([])
  })

  it('is taken off the window when something covers the window, or there is no card', () => {
    for (const off of [{ allowed: false }, { open: false }]) {
      const { view, onTop, removed } = lay(off)
      expect([onTop, removed.mock.calls]).toEqual([[], [[view]]])
    }
  })
})
