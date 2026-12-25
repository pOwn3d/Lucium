// Windows, where the videos Lucium comes with are in the package as on macOS and Linux (electron-builder.yml): they are offered, and a space set to one of
// them is drawn with its video. No window: drawn to markup.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { builtinBackground, drawnBackground, shipsBuiltinBackgrounds } from '@shared/builtin-backgrounds'
import { DISCOVER_EXTRAS, discoverEntriesFor } from '@shared/discover'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Space } from '@shared/model'
import type { PlatformId } from '@shared/platform'
import { createInitialState, reduce } from '@shared/sidebar'
import type { SpaceBackground } from '@shared/space-media'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({ dispatch: () => Promise.resolve() }), useSnapshot: () => holder.snapshot }))

import { Sidebar } from './Sidebar'
import { SpaceCustomize } from './SpaceCustomize'
import { ThemeEditor } from './ThemeEditor'

const builtin = builtinBackground('lucium-village.mp4')!
const own: SpaceBackground = { ...builtin, value: '1730000000000-0a1b2c3d.mp4' }

/** The snapshot of a system, its space on screen with this background. */
function show(platform: PlatformId, background: SpaceBackground): { snapshot: UiSnapshot; space: Space } {
  const initial = createInitialState({ now: 1, newId: () => 'sp' })
  const state = reduce(initial, { type: 'space/update', id: initial.spaces[0]!.id, patch: { background } }, { now: 1, newId: () => 'x' })
  const snapshot = { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform, private: false } as unknown as UiSnapshot
  holder.snapshot = snapshot
  return { snapshot, space: state.spaces[0]! }
}

const editors = (platform: PlatformId, background: SpaceBackground): string[] => {
  const { space } = show(platform, background)
  return [createElement(SpaceCustomize, { spaceId: space.id }), createElement(ThemeEditor, { spaceId: space.id })].map((node) => renderToStaticMarkup(node))
}

const sidebar = (platform: PlatformId, background: SpaceBackground): string => {
  const { snapshot, space } = show(platform, background)
  return renderToStaticMarkup(createElement(Sidebar, { snapshot, space }))
}

beforeEach(() => {
  // What the theme editor and the sidebar ask the window while they are drawn.
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }), innerWidth: 1200, lucium: {}, requestAnimationFrame: () => 0 })
  vi.stubGlobal('location', { hash: '' })
  setLanguage('fr')
})
afterEach(() => vi.unstubAllGlobals())

describe('the videos Lucium comes with, by system', () => {
  it('are on macOS, Windows and Linux', () => {
    expect(['darwin', 'linux', 'win32'].map(shipsBuiltinBackgrounds)).toEqual([true, true, true])
  })

  it('are drawn as they are on every system', () => {
    const colour: SpaceBackground = { type: 'color', value: '#112233' }
    for (const platform of ['darwin', 'linux', 'win32']) {
      expect(drawnBackground(builtin, platform), platform).toBe(builtin)
      expect(drawnBackground(own, platform), platform).toBe(own)
      expect(drawnBackground(colour, platform), platform).toBe(colour)
    }
    expect(drawnBackground(undefined, 'win32')).toBeUndefined()
  })
})

describe('a bar filled with a colour', () => {
  it('writes light letters over a dark colour and dark ones over a light one', () => {
    expect(sidebar('darwin', { type: 'color', value: '#2b2f4a' })).toMatch(/background color +text-light/)
    expect(sidebar('darwin', { type: 'color', value: '#f3c84a' })).toMatch(/background color +text-dark/)
  })
})

describe('the panels that choose the background', () => {
  it('offer the videos on macOS, Windows and Linux, in the customization of the space and the theme editor', () => {
    for (const platform of ['darwin', 'linux', 'win32'] as const) {
      const [customize, theme] = editors(platform, builtin)
      expect(customize, platform).toContain('media-builtins-title')
      expect(theme, platform).toContain('class="tp-videos"')
    }
  })

  it('keep the controls of a video of the user on Windows', () => {
    const [customize, theme] = editors('win32', own)
    for (const markup of [customize!, theme!]) expect(markup).toContain(t('space-customize.fond-video-pause'))
    expect(customize).toContain(`aria-label="${t('space-media.voile')}"`)
  })
})

describe('the sidebar of a space set to a video of Lucium', () => {
  it('draws it on macOS, with its veil, its text colour and its buttons', () => {
    const markup = sidebar('darwin', builtin)
    expect(markup).toContain('sidebar-background video')
    expect(markup).toContain('custom-text')
    expect(markup).toContain('bg-video-controls')
  })

  it('draws it on Windows too, with its veil, its text colour and its buttons', () => {
    const markup = sidebar('win32', builtin)
    expect(markup).toContain('sidebar-background video')
    expect(markup).toContain('custom-text')
    expect(markup).toContain('bg-video-controls')
  })

  it('still draws a video of the user on Windows', () => {
    const markup = sidebar('win32', own)
    expect(markup).toContain('sidebar-background video')
    expect(markup).toContain('bg-video-controls')
  })
})

describe('« Découvrir Lucium »', () => {
  const ids = (platform: string): string[] => discoverEntriesFor(platform, DISCOVER_EXTRAS).map((entry) => entry.id)

  it('keeps the card of the videos on every system', () => {
    for (const platform of ['darwin', 'linux', 'win32']) expect(ids(platform), platform).toContain('space-videos')
    expect(ids('win32')).toEqual(DISCOVER_EXTRAS.map((entry) => entry.id).filter((id) => !['app-icon', 'glass-effect'].includes(id)))
  })
})
