// Where the permission bubble and the sign-in go (browser-layout.ts): below the toolbar, so never over the row of the buttons of the window:
// under the shield of the address when the toolbar told where it is, else centred on the page card.

import { describe, expect, it, vi } from 'vitest'
import { AUTH_LAYER, PERMISSION_LAYER } from '@shared/permissions'
import { overlayHost, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const stage = { x: 240, y: 52, width: 1200, height: 900 }

function placed(panel: 'permission' | 'auth', shield: number | null = null, showToolbar = true, isProxy = false) {
  const fake = overlayHost({}, {
    shieldAt: shield,
    shieldShown: shell['shieldShown'],
    shieldUnderToolbar: shell['shieldUnderToolbar'],
    store: { get: () => ({ settings: { showToolbar }, splits: [], tabs: [], spaces: [], activeSpaceId: '', activeTabBySpace: {} }) },
    stageRect: () => stage,
    k: () => 1,
    win: { isDestroyed: () => false, getContentBounds: () => ({ x: 0, y: 0, width: 1450, height: 960 }) }
  })
  return shell['overlayBounds']!.call(fake.self, { panel, request: { isProxy } }) as { x: number; y: number; width: number; height: number }
}

describe('the place of the permission bubble and of the sign-in', () => {
  it.each([['permission', PERMISSION_LAYER], ['auth', AUTH_LAYER]] as const)('%s is centred on the page, at its top edge', (panel, layer) => {
    expect(placed(panel)).toEqual({ x: stage.x + (stage.width - layer.width) / 2, y: stage.y, width: layer.width, height: layer.height })
  })

  it('gives a proxy’s sign-in the whole window: it is veiled, unlike a site’s request', () => {
    expect(placed('auth', null, true, true)).toEqual({ x: 0, y: 0, width: 1450, height: 960 })
  })

  it('hangs under the shield the toolbar told of, and stays centred with the toolbar hidden', () => {
    expect(placed('permission', 438).x).toBe(404)
    expect(placed('permission', 438, false).x).toBe(stage.x + (stage.width - PERMISSION_LAYER.width) / 2)
  })
})
