// A theme looked at in the theme panel is held by the window alone: it goes with the panel and with a lock, with nothing to write back. The real
// methods of the shell run on a stand-in for the window (browser-fake.test-support.ts).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import { themeFromHue } from '@shared/theme'
import { fakeBrowser, methodsOf, overlayHost } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const { setLockService } = await import('../lock-service')
const shell = methodsOf(Browser.prototype)

const state = createInitialState({ now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() })
const spaceId = state.activeSpaceId
const theme = themeFromHue(20)

function windowWith(over: { panel?: string; locked?: string[]; preview?: unknown } = {}) {
  const locked = over.locked ?? []
  setLockService({ isAppLocked: () => false, isSpaceLocked: (id: string) => locked.includes(id), lockedSpaces: () => locked } as never)
  const overlayRequest = over.panel ? { panel: over.panel, spaceId } : null
  return fakeBrowser({
    store: { get: () => state },
    pages: new Map(),
    webPanel: null,
    find: null,
    overlayRequest,
    themePreview: over.preview ?? null,
    isTabLocked: shell['isTabLocked'],
    dropThemePreview: shell['dropThemePreview']
  })
}
const held = (fake: ReturnType<typeof windowWith>): unknown => (fake.self as unknown as { themePreview: unknown }).themePreview

afterEach(() => setLockService(null))

describe('a theme looked at in a window', () => {
  it('is held and published only under the theme panel of its space, never over a locked one', () => {
    const shown = windowWith({ panel: 'theme' })
    shell['previewTheme']!.call(shown.self, spaceId, theme)
    expect(held(shown)).toEqual({ spaceId, theme })
    expect(shown.names()).toContain('publish')
    for (const over of [{}, { panel: 'commandbar' }, { panel: 'theme', locked: [spaceId] }]) {
      const fake = windowWith(over)
      shell['previewTheme']!.call(fake.self, spaceId, theme)
      expect(held(fake), JSON.stringify(over)).toBeNull()
    }
  })

  it('goes when the lock changes', () => {
    const fake = windowWith({ panel: 'theme', locked: [spaceId], preview: { spaceId, theme } })
    shell['onLockChange']!.call(fake.self)
    expect(held(fake)).toBeNull()
  })

  it('goes, and the windows are told, when the panel closes', () => {
    const fake = windowWith({ panel: 'theme', preview: { spaceId, theme } })
    shell['closeOverlay']!.call(fake.self)
    expect(held(fake)).toBeNull()
    expect(fake.names()).toContain('publish')
  })

  it('goes when another panel takes the place of the theme panel', () => {
    setLockService(null)
    const fake = overlayHost({}, { themePreview: { spaceId, theme }, dropThemePreview: shell['dropThemePreview'], isPrivate: () => false, isWindowLocked: () => false, setAsideQuestion: () => undefined })
    shell['openOverlay']!.call(fake.self, { panel: 'space', spaceId })
    expect(fake.self['themePreview']).toBeNull()
  })
})
