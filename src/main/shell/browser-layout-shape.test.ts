// The corners of the native views in the sharp shape (shared/density.ts): the single page and the docked panel are told 5 px by `layout`, and nothing in
// the round shape, which leaves them the default of the view. The method runs on a stand-in (browser-fake.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import { defaultSettings, type Settings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({} as Record<string | symbol, unknown>, { get: (target, prop) => (prop in target ? target[prop] : {}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

/** The radius each native view is shown with, after one layout with this shape. */
function radii(shape: Settings['shape']): { page: unknown; panel: unknown } {
  const state = { ...createInitialState({ now: 0, newId: () => 'x' }), settings: { ...defaultSettings(), shape } }
  const shown: { page: unknown; panel: unknown } = { page: 'not shown', panel: 'not shown' }
  const stage = { x: 0, y: 0, width: 800, height: 600 }
  const fake = fakeBrowser({
    store: { get: () => state },
    k: () => 1,
    frame: () => ({ stage, panel: stage }),
    pageStage: () => stage,
    activePage: () => ({ show: (_bounds: unknown, radius: unknown) => void (shown.page = radius) }),
    sidePanel: { page: { show: (_bounds: unknown, radius: unknown) => void (shown.panel = radius) } },
    fullscreenTab: null,
    pages: new Map(),
    floatVisible: false,
    overlayRequest: null
  })
  shell['layout']!.call(fake.self)
  return shown
}

describe('the native views and the shape', () => {
  it('are given the sharp corners', () => {
    expect(radii('sharp')).toEqual({ page: 5, panel: 5 })
  })

  it('keep their own corners in the round shape', () => {
    expect(radii('round')).toEqual({ page: undefined, panel: undefined })
  })
})
