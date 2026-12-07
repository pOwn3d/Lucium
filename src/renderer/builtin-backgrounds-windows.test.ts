// Windows, where the videos Lucium comes with are not in the package (electron-builder.yml): they are not offered, and a space already set to one of them
// (a state carried from a Mac, or from an earlier Windows version) is drawn with its own colour, without an error. No window: drawn to markup.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { builtinBackground, drawnBackground, shipsBuiltinBackgrounds } from '@shared/builtin-backgrounds'
import { DISCOVER_ENTRIES, DISCOVER_EXTRAS, discoverEntriesFor, discoverName, discoverOff } from '@shared/discover'
import { dayKey, discoverTipEntry } from '@shared/discover-tips'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { defaultSettings, type Space } from '@shared/model'
import type { PlatformId } from '@shared/platform'
import { createInitialState, reduce } from '@shared/sidebar'
import type { SpaceBackground } from '@shared/space-media'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({ dispatch: () => Promise.resolve() }), useSnapshot: () => holder.snapshot }))

import { DiscoverTip } from './DiscoverTip'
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
  it('are on macOS and Linux, not on Windows', () => {
    expect(['darwin', 'linux', 'win32'].map(shipsBuiltinBackgrounds)).toEqual([true, true, false])
  })

  it('are the only background left undrawn on Windows', () => {
    const colour: SpaceBackground = { type: 'color', value: '#112233' }
    expect(drawnBackground(builtin, 'win32')).toBeUndefined()
    expect(drawnBackground(builtin, 'darwin')).toBe(builtin)
    expect(drawnBackground(own, 'win32')).toBe(own)
    expect(drawnBackground(colour, 'win32')).toBe(colour)
    expect(drawnBackground(undefined, 'win32')).toBeUndefined()
  })
})

describe('the panels that choose the background', () => {
  it('offer the videos on macOS and Linux, in the customization of the space and the theme editor', () => {
    for (const platform of ['darwin', 'linux'] as const) {
      for (const markup of editors(platform, builtin)) expect(markup, platform).toContain('media-builtins-title')
    }
  })

  it('do not offer them on Windows, nor a control of a video that is not there; the choice can still be removed', () => {
    for (const markup of editors('win32', builtin)) {
      expect(markup).not.toContain('media-builtin')
      expect(markup).not.toContain(t('space-media.videos-de-lucium'))
      expect(markup).not.toContain(t('space-customize.fond-video-pause'))
      expect(markup).not.toContain(`aria-label="${t('space-media.voile')}"`)
      expect(markup).toContain(t('space-media.delete'))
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
    expect(markup).toContain('text-halo')
    expect(markup).toContain('custom-text')
    expect(markup).toContain('bg-video-controls')
  })

  it('draws on Windows the space without it: no layer, no look made for it, no button', () => {
    const markup = sidebar('win32', builtin)
    expect(markup).not.toContain('sidebar-background')
    expect(markup).not.toContain('text-halo')
    expect(markup).not.toContain('custom-text')
    expect(markup).not.toContain('bg-video-controls')
  })

  it('still draws a video of the user on Windows', () => {
    const markup = sidebar('win32', own)
    expect(markup).toContain('sidebar-background video')
    expect(markup).toContain('bg-video-controls')
  })
})

describe('« Découvrir Lucium »', () => {
  const ids = (platform: string): string[] => discoverEntriesFor(platform, DISCOVER_EXTRAS).map((entry) => entry.id)

  it('does not make the videos the tip of the day on Windows', () => {
    const settings = defaultSettings()
    const pool = [...DISCOVER_ENTRIES, ...DISCOVER_EXTRAS]
    // The day whose tip is the card of the videos on macOS.
    const now = Array.from({ length: pool.length }, (_, i) => new Date(2026, 0, 1 + i)).find((day) => discoverTipEntry(pool, dayKey(day), (e) => discoverOff(e, settings))?.id === 'space-videos')!
    const videos = discoverName(pool.find((entry) => entry.id === 'space-videos')!)
    const tip = (platform: PlatformId): string => renderToStaticMarkup(createElement(DiscoverTip, { settings, platform, run: () => undefined, now }))
    expect(tip('darwin')).toContain(videos)
    expect(tip('win32')).not.toContain(videos)
  })

  it('leaves out the card of the videos on Windows, and only there', () => {
    expect(ids('darwin')).toContain('space-videos')
    expect(ids('linux')).toContain('space-videos')
    expect(ids('win32')).toEqual(DISCOVER_EXTRAS.map((entry) => entry.id).filter((id) => !['space-videos', 'app-icon', 'glass-effect'].includes(id)))
  })
})
