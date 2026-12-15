// The ground of a private window, drawn with the real window shell: its own colour (the one its native window opens on), not the tint a space gives.
// A guest window is private underneath and keeps the colour of its theme.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UiSnapshot } from '@shared/ipc'
import { PRIVATE_BACKGROUND, privateTheme } from '@shared/private-window'
import { createInitialState } from '@shared/sidebar'
import { spaceColorVars } from '@shared/theme-roles'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => holder.snapshot }))
vi.mock('./Sidebar', () => ({ FLOATING: false, Sidebar: () => null }))
vi.mock('./tooltip', () => ({ hideTooltip: () => undefined, tipProps: () => ({}) }))

import { App } from './App'

beforeEach(() => vi.stubGlobal('window', { lucium: {}, matchMedia: () => ({ matches: false }) }))
afterEach(() => vi.unstubAllGlobals())

/** The `--espace` the shell is drawn with, for a window of this kind wearing the theme of a private window. */
function ground(kind: { private?: boolean; guest?: boolean }): string | undefined {
  const base = createInitialState({ now: 1, newId: () => 'id' })
  const state = { ...base, spaces: base.spaces.map((space) => ({ ...space, theme: privateTheme() })) }
  holder.snapshot = { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, extensions: [], downloads: [], windows: [], platform: 'darwin', ...kind } as unknown as UiSnapshot
  return /--espace:([^;"]+)/.exec(renderToStaticMarkup(createElement(App)))?.[1]
}

describe('the ground of a private window', () => {
  const tinted = spaceColorVars(privateTheme(), 'dark')['--espace']

  it('is the private background, not the tint of its theme', () => {
    expect(tinted).not.toBe(PRIVATE_BACKGROUND)
    expect(ground({ private: true })).toBe(PRIVATE_BACKGROUND)
  })

  it('stays the tint of the theme in a normal window and in a guest window', () => {
    expect(ground({})).toBe(tinted)
    expect(ground({ private: true, guest: true })).toBe(tinted)
  })
})
