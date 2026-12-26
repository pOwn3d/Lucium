// « Fenêtre à taille arrondie » in the layout (browser-layout.ts): which page is rounded, and what the interface is told to draw around it.

import { describe, expect, it, vi } from 'vitest'
import { overlayHost, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const room = { x: 0, y: 0, width: 1070, height: 802 }

function laid(o: { on?: boolean; inFullscreen?: boolean; fullscreen?: boolean; phone?: boolean }) {
  const fake = overlayHost({}, {
    store: { get: () => ({ settings: { roundedWindow: o.on ?? true, roundedWindowFullscreen: o.inFullscreen ?? true } }) },
    leader: { phoneTabs: new Set(o.phone ? ['t'] : []) },
    pageZoomOf: () => 1,
    toCss: (b: unknown) => b
  })
  const rooms: unknown[] = []
  const page = shell['roundedPage']!.call(fake.self, 't', room, rooms, o.fullscreen ?? false) as typeof room
  return { page, rooms }
}

describe('the rounded page in the layout', () => {
  it('rounds the page and notes the bands around it', () => {
    expect(laid({})).toEqual({ page: { x: 35, y: 1, width: 1000, height: 800 }, rooms: [{ room, page: { x: 35, y: 1, width: 1000, height: 800 } }] })
  })
  it('leaves it alone with the setting off, in « Aperçu mobile », and in full screen when that is not asked for', () => {
    for (const o of [{ on: false }, { phone: true }, { fullscreen: true, inFullscreen: false }]) expect(laid(o)).toEqual({ page: room, rooms: [] })
    expect(laid({ fullscreen: true }).rooms).toHaveLength(1)
  })
})
